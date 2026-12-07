import { prisma } from "@/lib/prisma";
import {
  followingChestOpenDayKey,
  formatChestOpenLabel,
  lessonDateKey,
  moscowTodayKey,
  nextChestOpenDayKey,
  utcDateFromDayKey,
} from "@/lib/moscow-time";

export type ChestMode = "locked" | "open";

export type StudentChestDTO = {
  mode: ChestMode;
  /** Calendar day when the chest unlocks / unlocked */
  unlockDayKey: string;
  unlockLabel: string;
  /** Photo only when mode === "open" (never before open date) */
  photoUrl: string | null;
  issueId: string | null;
  completed: boolean;
  /** After complete / while locked — next date copy */
  nextUnlockDayKey: string;
  nextUnlockLabel: string;
  waitingForUpload: boolean;
};

export type AdminChestIssueDTO = {
  id: string;
  studentId: string;
  studentName: string;
  studentLogin: string;
  issueDayKey: string;
  photoUrl: string;
  completedAt: string | null;
  createdAt: string;
};

export type ChestMissingReminder = {
  studentId: string;
  studentName: string;
  studentLogin: string;
  openDayKey: string;
  openLabel: string;
};

function emptyChest(todayKey: string): StudentChestDTO {
  const unlockDayKey = nextChestOpenDayKey(todayKey);
  const nextUnlockDayKey = followingChestOpenDayKey(unlockDayKey);
  return {
    mode: "locked",
    unlockDayKey,
    unlockLabel: formatChestOpenLabel(unlockDayKey, todayKey),
    photoUrl: null,
    issueId: null,
    completed: false,
    nextUnlockDayKey,
    nextUnlockLabel: formatChestOpenLabel(nextUnlockDayKey, todayKey),
    waitingForUpload: true,
  };
}

/**
 * One chest slot for the student dashboard.
 * Photo is withheld until the Moscow calendar open day.
 */
export async function getStudentChest(
  studentId: string,
  todayKey: string = moscowTodayKey(),
): Promise<StudentChestDTO> {
  const rows = await prisma.assignmentIssue.findMany({
    where: { studentId },
    orderBy: { issueDate: "asc" },
    select: {
      id: true,
      issueDate: true,
      photoUrl: true,
      completedAt: true,
    },
  });

  const openIncomplete = rows.find((row) => {
    const key = lessonDateKey(row.issueDate);
    return !row.completedAt && key <= todayKey && Boolean(row.photoUrl);
  });

  if (openIncomplete) {
    const unlockDayKey = lessonDateKey(openIncomplete.issueDate);
    const nextUnlockDayKey = followingChestOpenDayKey(unlockDayKey);
    return {
      mode: "open",
      unlockDayKey,
      unlockLabel: formatChestOpenLabel(unlockDayKey, todayKey),
      photoUrl: openIncomplete.photoUrl,
      issueId: openIncomplete.id,
      completed: false,
      nextUnlockDayKey,
      nextUnlockLabel: formatChestOpenLabel(nextUnlockDayKey, todayKey),
      waitingForUpload: false,
    };
  }

  const futureWithPhoto = rows.find((row) => {
    const key = lessonDateKey(row.issueDate);
    return !row.completedAt && key > todayKey && Boolean(row.photoUrl);
  });

  if (futureWithPhoto) {
    const unlockDayKey = lessonDateKey(futureWithPhoto.issueDate);
    const nextUnlockDayKey = followingChestOpenDayKey(unlockDayKey);
    return {
      mode: "locked",
      unlockDayKey,
      unlockLabel: formatChestOpenLabel(unlockDayKey, todayKey),
      photoUrl: null,
      issueId: futureWithPhoto.id,
      completed: false,
      nextUnlockDayKey,
      nextUnlockLabel: formatChestOpenLabel(nextUnlockDayKey, todayKey),
      waitingForUpload: false,
    };
  }

  // Most recent completed → point to the following slot
  const completed = [...rows].reverse().find((row) => row.completedAt);
  if (completed) {
    const doneKey = lessonDateKey(completed.issueDate);
    const unlockDayKey = followingChestOpenDayKey(doneKey);
    // If that following slot is already past and empty, advance to next calendar open
    const effectiveUnlock =
      unlockDayKey < todayKey ? nextChestOpenDayKey(todayKey) : unlockDayKey;
    const nextUnlockDayKey = followingChestOpenDayKey(effectiveUnlock);
    const uploaded = rows.some(
      (row) =>
        lessonDateKey(row.issueDate) === effectiveUnlock && Boolean(row.photoUrl),
    );
    return {
      mode: "locked",
      unlockDayKey: effectiveUnlock,
      unlockLabel: formatChestOpenLabel(effectiveUnlock, todayKey),
      photoUrl: null,
      issueId: null,
      completed: true,
      nextUnlockDayKey,
      nextUnlockLabel: formatChestOpenLabel(nextUnlockDayKey, todayKey),
      waitingForUpload: !uploaded,
    };
  }

  return emptyChest(todayKey);
}

export async function listChestIssuesForAdmin(
  take = 60,
): Promise<AdminChestIssueDTO[]> {
  const rows = await prisma.assignmentIssue.findMany({
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
    take,
    include: {
      student: { select: { id: true, displayName: true, login: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    studentId: row.student.id,
    studentName: row.student.displayName,
    studentLogin: row.student.login,
    issueDayKey: lessonDateKey(row.issueDate),
    photoUrl: row.photoUrl,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Students without a photo for the next 10/20 open day. */
export async function getChestMissingReminders(
  todayKey: string = moscowTodayKey(),
): Promise<ChestMissingReminder[]> {
  const openDayKey = nextChestOpenDayKey(todayKey);
  const students = await prisma.user.findMany({
    where: { role: "STUDENT" },
    orderBy: { displayName: "asc" },
    select: { id: true, displayName: true, login: true },
  });

  if (students.length === 0) return [];

  const existing = await prisma.assignmentIssue.findMany({
    where: {
      issueDate: utcDateFromDayKey(openDayKey),
      photoUrl: { not: "" },
    },
    select: { studentId: true },
  });
  const have = new Set(existing.map((row) => row.studentId));
  const openLabel = formatChestOpenLabel(openDayKey, todayKey);

  return students
    .filter((s) => !have.has(s.id))
    .map((s) => ({
      studentId: s.id,
      studentName: s.displayName,
      studentLogin: s.login,
      openDayKey,
      openLabel,
    }));
}
