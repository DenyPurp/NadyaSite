"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { MaterialType, Role } from "@prisma/client";
import { hash } from "bcryptjs";
import { auth } from "@/auth";
import {
  isChestOpenDay,
  partsFromDayKey,
  utcDateFromDayKey,
} from "@/lib/moscow-time";
import { lookupUsersByLoginIgnoreCase } from "@/lib/login-lookup";
import { prisma } from "@/lib/prisma";
import {
  TEACHER_UPLOAD_SCOPE,
  homeworkFileUrlAfterEdit,
  isSafeUploadApiUrl,
  materialFileUrlAfterEdit,
  resolveHomeworkAttachment,
} from "@/lib/uploads";

export type AdminActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
  /** Временный пароль после создания или сброса — показать учителю один раз */
  tempPassword?: string;
};

const BCRYPT_ROUNDS = 10;
const LOGIN_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const STUDENT_PASSWORD_MIN = 4;
const TEMP_PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** Teacher-uploaded assets live under /api/uploads/teacher/… */
function isSafeTeacherUploadUrl(url: string): boolean {
  if (!isSafeUploadApiUrl(url)) return false;
  return url.startsWith(`/api/uploads/${TEACHER_UPLOAD_SCOPE}/`);
}

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.TEACHER) {
    return null;
  }
  return session;
}

function clampProgress(value: number): number {
  // Keep local alias — shared rule lives in lib/goals for DTO/status.
  if (Number.isNaN(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function generateTempPassword(length = 10): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += TEMP_PASSWORD_ALPHABET[bytes[i]! % TEMP_PASSWORD_ALPHABET.length];
  }
  return out;
}

function parseOptionalAge(raw: FormDataEntryValue | null): {
  age: number | null;
  error?: string;
} {
  const text = String(raw ?? "").trim();
  if (!text) {
    return { age: null };
  }
  const age = Number(text);
  if (!Number.isInteger(age) || age < 5 || age > 25) {
    return { age: null, error: "Возраст — целое число от 5 до 25." };
  }
  return { age };
}

function parseSchoolClass(raw: FormDataEntryValue | null): string | null {
  const text = String(raw ?? "").trim();
  return text ? text.slice(0, 16) : null;
}

/** One or many `studentId` values from a select or checkbox group. */
function parseStudentIds(formData: FormData): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const raw of formData.getAll("studentId")) {
    const id = String(raw ?? "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

async function loadSelectedStudents(ids: string[]) {
  if (ids.length === 0) {
    return { error: "Выберите хотя бы одного ученика." } as const;
  }

  const rows = await prisma.user.findMany({
    where: { id: { in: ids }, role: Role.STUDENT },
    select: { id: true, displayName: true },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  const students: { id: string; displayName: string }[] = [];
  for (const id of ids) {
    const row = byId.get(id);
    if (!row) {
      return { error: "Один из выбранных учеников не найден." } as const;
    }
    students.push(row);
  }
  return { students } as const;
}

function pupilsPhrase(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} ученик`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} ученика`;
  }
  return `${count} учеников`;
}

function pupilsGenitive(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} ученика`;
  return `${count} учеников`;
}

function pupilsDative(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} ученику`;
  return `${count} ученикам`;
}

export async function createCourseAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!title) {
    return { error: "Укажите название курса." };
  }

  await prisma.course.create({
    data: {
      title,
      description: description || null,
    },
  });

  revalidatePath("/admin");
  return { ok: true, message: "Курс создан." };
}

export async function updateCourseAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!id || !title) {
    return { error: "Нужны id и название курса." };
  }

  await prisma.course.update({
    where: { id },
    data: {
      title,
      description: description || null,
    },
  });

  revalidatePath("/admin");
  return { ok: true, message: "Курс обновлён." };
}

export async function deleteCourseAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { error: "Нет id курса." };
  }

  await prisma.course.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: "Курс удалён." };
}

export async function createMaterialAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const title = String(formData.get("title") ?? "").trim();
  const typeRaw = String(formData.get("type") ?? "TEXT").trim();
  const content = String(formData.get("content") ?? "").trim();
  const uploadedUrl = String(formData.get("fileUrl") ?? "").trim();
  const linkUrl = String(formData.get("linkUrl") ?? "").trim();
  const fileUrl = uploadedUrl || linkUrl;
  const courseId = String(formData.get("courseId") ?? "").trim();
  const lessonId = String(formData.get("lessonId") ?? "").trim();

  if (!title || !courseId) {
    return { error: "Укажите название и курс." };
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { id: true },
  });
  if (!course) {
    return { error: "Курс не найден." };
  }

  let resolvedLessonId: string | null = null;
  if (lessonId) {
    const lesson = await prisma.lesson.findFirst({
      where: { id: lessonId, courseId },
      select: { id: true },
    });
    if (!lesson) {
      return { error: "Урок не найден или не принадлежит этому курсу." };
    }
    resolvedLessonId = lesson.id;
  }

  let type =
    typeRaw === "FILE" || typeRaw === "LINK" || typeRaw === "TEXT"
      ? (typeRaw as MaterialType)
      : MaterialType.TEXT;

  if (uploadedUrl) {
    if (!isSafeTeacherUploadUrl(uploadedUrl)) {
      return { error: "Некорректный путь к загруженному файлу." };
    }
    type = MaterialType.FILE;
  } else if (linkUrl && type === MaterialType.TEXT) {
    type = MaterialType.LINK;
  }

  await prisma.material.create({
    data: {
      title,
      type,
      content: content || null,
      fileUrl: fileUrl || null,
      courseId,
      lessonId: resolvedLessonId,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/materials");
  revalidatePath("/student/materials");
  return { ok: true, message: "Материал добавлен." };
}

export async function updateMaterialAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const typeRaw = String(formData.get("type") ?? "TEXT").trim();
  const content = String(formData.get("content") ?? "").trim();
  const uploadedUrl = String(formData.get("fileUrl") ?? "").trim();
  const linkUrl = String(formData.get("linkUrl") ?? "").trim();
  const courseId = String(formData.get("courseId") ?? "").trim();
  const lessonId = String(formData.get("lessonId") ?? "").trim();

  if (!id || !title || !courseId) {
    return { error: "Укажите название и курс." };
  }

  const existing = await prisma.material.findUnique({
    where: { id },
    select: { id: true, fileUrl: true },
  });
  if (!existing) {
    return { error: "Материал не найден." };
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { id: true },
  });
  if (!course) {
    return { error: "Курс не найден." };
  }

  let resolvedLessonId: string | null = null;
  if (lessonId) {
    const lesson = await prisma.lesson.findFirst({
      where: { id: lessonId, courseId },
      select: { id: true },
    });
    if (!lesson) {
      return { error: "Урок не найден или не принадлежит этому курсу." };
    }
    resolvedLessonId = lesson.id;
  }

  let type =
    typeRaw === "FILE" || typeRaw === "LINK" || typeRaw === "TEXT"
      ? (typeRaw as MaterialType)
      : MaterialType.TEXT;

  if (uploadedUrl) {
    if (!isSafeTeacherUploadUrl(uploadedUrl)) {
      return { error: "Некорректный путь к загруженному файлу." };
    }
    type = MaterialType.FILE;
  } else if (linkUrl && type === MaterialType.TEXT) {
    type = MaterialType.LINK;
  }

  await prisma.material.update({
    where: { id: existing.id },
    data: {
      title,
      type,
      content: content || null,
      fileUrl: materialFileUrlAfterEdit(
        uploadedUrl,
        linkUrl,
        existing.fileUrl,
      ),
      courseId,
      lessonId: resolvedLessonId,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/materials");
  revalidatePath("/student/materials");
  return { ok: true, message: "Материал обновлён." };
}

export async function deleteMaterialAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { error: "Нет id материала." };
  }

  await prisma.material.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/materials");
  revalidatePath("/student/materials");
  return { ok: true, message: "Материал удалён." };
}

export async function createHomeworkAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const studentIds = parseStudentIds(formData);
  const dateKey = String(formData.get("date") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const fileUrl = String(formData.get("fileUrl") ?? "").trim();

  if (studentIds.length === 0 || !dateKey || !title) {
    return { error: "Укажите ученика, дату и задание." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return { error: "Дата в формате YYYY-MM-DD." };
  }

  const loaded = await loadSelectedStudents(studentIds);
  if ("error" in loaded) {
    return { error: loaded.error };
  }

  if (fileUrl && !isSafeTeacherUploadUrl(fileUrl)) {
    return { error: "Некорректный путь к загруженному файлу." };
  }

  const date = utcDateFromDayKey(dateKey);
  await prisma.homework.createMany({
    data: loaded.students.map((student) => ({
      studentId: student.id,
      date,
      title,
      description: description || null,
      fileUrl: fileUrl || null,
    })),
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return {
    ok: true,
    message:
      loaded.students.length === 1
        ? "Домашнее задание добавлено."
        : `Домашнее задание назначено ${pupilsDative(loaded.students.length)}.`,
  };
}

/**
 * Updates one assigned homework row in place. Submissions stay on that id.
 * The teacher file stays unless the form sends a new upload.
 */
export async function updateHomeworkAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  const studentId = String(formData.get("studentId") ?? "").trim();
  const dateKey = String(formData.get("date") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const uploadedUrl = String(formData.get("fileUrl") ?? "").trim();

  if (!id || !studentId || !dateKey || !title) {
    return { error: "Укажите ученика, дату и задание." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return { error: "Дата в формате YYYY-MM-DD." };
  }

  const existing = await prisma.homework.findUnique({
    where: { id },
    select: { id: true, description: true, fileUrl: true },
  });
  if (!existing) {
    return { error: "Задание не найдено." };
  }

  const loaded = await loadSelectedStudents([studentId]);
  if ("error" in loaded) {
    return { error: loaded.error };
  }

  if (uploadedUrl && !isSafeTeacherUploadUrl(uploadedUrl)) {
    return { error: "Некорректный путь к загруженному файлу." };
  }

  const nextFileUrl = homeworkFileUrlAfterEdit(
    uploadedUrl,
    existing.description,
    existing.fileUrl,
  );
  const cleanedDescription =
    resolveHomeworkAttachment(description || null, null).description;

  await prisma.homework.update({
    where: { id: existing.id },
    data: {
      studentId: loaded.students[0]!.id,
      date: utcDateFromDayKey(dateKey),
      title,
      description: cleanedDescription,
      fileUrl: nextFileUrl,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: "Домашнее задание обновлено." };
}

export async function deleteHomeworkAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { error: "Нет id задания." };
  }

  await prisma.homework.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: "Задание удалено." };
}

export async function createChestAssignmentAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const studentIds = parseStudentIds(formData);
  const openDayKey = String(formData.get("openDayKey") ?? "").trim();
  const photoUrl = String(formData.get("fileUrl") ?? "").trim();

  if (studentIds.length === 0 || !openDayKey) {
    return { error: "Укажите ученика и дату открытия 10/20." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(openDayKey)) {
    return { error: "Дата в формате YYYY-MM-DD." };
  }

  const { day } = partsFromDayKey(openDayKey);
  if (!isChestOpenDay(day)) {
    return { error: "Дата открытия — только 10 или 20 число." };
  }

  if (!photoUrl || !isSafeTeacherUploadUrl(photoUrl)) {
    return { error: "Загрузите фото задания." };
  }

  const loaded = await loadSelectedStudents(studentIds);
  if ("error" in loaded) {
    return { error: loaded.error };
  }

  const issueDate = utcDateFromDayKey(openDayKey);
  await prisma.$transaction(
    loaded.students.map((student) =>
      prisma.assignmentIssue.upsert({
        where: {
          studentId_issueDate: {
            studentId: student.id,
            issueDate,
          },
        },
        create: {
          studentId: student.id,
          issueDate,
          photoUrl,
          completedAt: null,
          viewedAt: null,
        },
        update: {
          photoUrl,
          completedAt: null,
          viewedAt: null,
        },
      }),
    ),
  );

  revalidatePath("/admin");
  revalidatePath("/");
  return {
    ok: true,
    message:
      loaded.students.length === 1
        ? "Выдача 10/20 сохранена."
        : `Выдача 10/20 сохранена для ${pupilsGenitive(loaded.students.length)}.`,
  };
}

export async function deleteChestAssignmentAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { error: "Нет id выдачи." };
  }

  await prisma.assignmentIssue.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: "Выдача удалена." };
}

/** Only the teacher marks 10/20 completion — student has no checkbox. */
export async function completeChestAssignmentAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { error: "Нет id выдачи." };
  }

  const issue = await prisma.assignmentIssue.findUnique({
    where: { id },
    select: { id: true, photoUrl: true, completedAt: true },
  });
  if (!issue || !issue.photoUrl) {
    return { error: "Выдача не найдена." };
  }
  if (issue.completedAt) {
    return { ok: true, message: "Уже отмечено выполненным." };
  }

  await prisma.assignmentIssue.update({
    where: { id: issue.id },
    data: {
      completedAt: new Date(),
      viewedAt: new Date(),
    },
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return {
    ok: true,
    message: "Отмечено выполненным — у ученика откроется следующая дата.",
  };
}

export async function reopenChestAssignmentAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { error: "Нет id выдачи." };
  }

  const issue = await prisma.assignmentIssue.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!issue) {
    return { error: "Выдача не найдена." };
  }

  await prisma.assignmentIssue.update({
    where: { id: issue.id },
    data: { completedAt: null },
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: "Отметка снята — сундук снова открыт у ученика." };
}

export async function createGoalAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const studentIds = parseStudentIds(formData);
  const title = String(formData.get("title") ?? "").trim();
  const progress = clampProgress(Number(formData.get("progress") ?? 0));

  if (studentIds.length === 0 || !title) {
    return { error: "Укажите ученика и цель." };
  }

  const loaded = await loadSelectedStudents(studentIds);
  if ("error" in loaded) {
    return { error: loaded.error };
  }

  await prisma.goal.createMany({
    data: loaded.students.map((student) => ({
      studentId: student.id,
      title,
      progress,
    })),
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return {
    ok: true,
    message:
      loaded.students.length === 1
        ? "Цель создана."
        : `Цель создана для ${pupilsGenitive(loaded.students.length)}.`,
  };
}

export async function updateGoalProgressAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  const progress = clampProgress(Number(formData.get("progress") ?? 0));

  if (!id) {
    return { error: "Нет id цели." };
  }

  await prisma.goal.update({
    where: { id },
    data: { progress },
  });

  // Revalidate student home for progress bars; admin list refreshes on next visit/navigation.
  revalidatePath("/");
  revalidatePath("/admin");
  return { ok: true, message: "Прогресс обновлён." };
}

export async function deleteGoalAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { error: "Нет id цели." };
  }

  await prisma.goal.delete({ where: { id } });
  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: "Цель удалена." };
}

export async function createStudentAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const login = String(formData.get("login") ?? "").trim();
  const displayName = String(formData.get("displayName") ?? "").trim();
  let tempPassword = String(formData.get("tempPassword") ?? "").trim();
  const { age, error: ageError } = parseOptionalAge(formData.get("age"));
  const schoolClass = parseSchoolClass(formData.get("schoolClass"));

  if (!LOGIN_RE.test(login)) {
    return {
      error:
        "Логин: 3–32 символа (латиница, цифры, точка, _ или -).",
    };
  }
  if (!displayName) {
    return { error: "Укажите ФИО / отображаемое имя." };
  }
  if (ageError) {
    return { error: ageError };
  }
  if (!tempPassword) {
    tempPassword = generateTempPassword();
  }
  if (tempPassword.length < STUDENT_PASSWORD_MIN) {
    return { error: "Временный пароль — не короче 4 символов." };
  }

  const existing = await lookupUsersByLoginIgnoreCase(login);
  if (existing.kind !== "none") {
    return { error: "Такой логин уже занят." };
  }

  const passwordHash = await hash(tempPassword, BCRYPT_ROUNDS);

  await prisma.user.create({
    data: {
      login,
      passwordHash,
      displayName,
      role: Role.STUDENT,
      age,
      schoolClass,
    },
  });

  revalidatePath("/admin");
  return {
    ok: true,
    message: `Ученик «${displayName}» создан. Передайте логин и временный пароль.`,
    tempPassword,
  };
}

export async function updateStudentAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const { age, error: ageError } = parseOptionalAge(formData.get("age"));
  const schoolClass = parseSchoolClass(formData.get("schoolClass"));

  if (!id) {
    return { error: "Нет id ученика." };
  }
  if (!displayName) {
    return { error: "Укажите ФИО / отображаемое имя." };
  }
  if (ageError) {
    return { error: ageError };
  }

  const student = await prisma.user.findFirst({
    where: { id, role: Role.STUDENT },
    select: { id: true },
  });
  if (!student) {
    return { error: "Ученик не найден." };
  }

  await prisma.user.update({
    where: { id },
    data: {
      displayName,
      age,
      schoolClass,
    },
  });

  revalidatePath("/admin");
  return { ok: true, message: "Данные ученика обновлены." };
}

export async function resetStudentPasswordAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  let tempPassword = String(formData.get("tempPassword") ?? "").trim();

  if (!id) {
    return { error: "Нет id ученика." };
  }

  const student = await prisma.user.findFirst({
    where: { id, role: Role.STUDENT },
    select: { id: true, displayName: true },
  });
  if (!student) {
    return { error: "Ученик не найден." };
  }

  if (!tempPassword) {
    tempPassword = generateTempPassword();
  }
  if (tempPassword.length < STUDENT_PASSWORD_MIN) {
    return { error: "Временный пароль — не короче 4 символов." };
  }

  const passwordHash = await hash(tempPassword, BCRYPT_ROUNDS);
  await prisma.user.update({
    where: { id },
    data: { passwordHash },
  });

  revalidatePath("/admin");
  return {
    ok: true,
    message: `Пароль для «${student.displayName}» сброшен. Передайте новый временный пароль.`,
    tempPassword,
  };
}

/**
 * Enrollment rule: Homework / submissions are keyed by studentId only.
 * Assigning or removing Enrollment never deletes HW history — the student
 * simply loses (or gains) access to that course’s materials/lessons lists.
 */
export async function enrollStudentAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const studentIds = parseStudentIds(formData);
  const courseId = String(formData.get("courseId") ?? "").trim();

  if (studentIds.length === 0 || !courseId) {
    return { error: "Укажите ученика и курс." };
  }

  const [loaded, course] = await Promise.all([
    loadSelectedStudents(studentIds),
    prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, title: true },
    }),
  ]);

  if ("error" in loaded) {
    return { error: loaded.error };
  }
  if (!course) {
    return { error: "Курс не найден." };
  }

  const existing = await prisma.enrollment.findMany({
    where: {
      courseId,
      studentId: { in: loaded.students.map((s) => s.id) },
    },
    select: { studentId: true },
  });
  const already = new Set(existing.map((row) => row.studentId));
  const toEnroll = loaded.students.filter((s) => !already.has(s.id));

  if (toEnroll.length === 0) {
    return {
      error:
        loaded.students.length === 1
          ? "Этот ученик уже записан на курс."
          : "Выбранные ученики уже записаны на курс.",
    };
  }

  await prisma.enrollment.createMany({
    data: toEnroll.map((student) => ({
      studentId: student.id,
      courseId,
    })),
    skipDuplicates: true,
  });

  revalidatePath("/admin");
  revalidatePath("/", "layout");
  revalidatePath("/materials");
  revalidatePath("/student/materials");

  if (toEnroll.length === 1 && already.size === 0) {
    return {
      ok: true,
      message: `«${toEnroll[0]!.displayName}» записан на «${course.title}».`,
    };
  }

  const skipped =
    already.size > 0
      ? ` Уже были на курсе: ${already.size}.`
      : "";
  return {
    ok: true,
    message: `На «${course.title}» записаны ${pupilsPhrase(toEnroll.length)}.${skipped}`,
  };
}

export async function unenrollStudentAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const enrollmentId = String(formData.get("enrollmentId") ?? "").trim();
  const studentId = String(formData.get("studentId") ?? "").trim();
  const courseId = String(formData.get("courseId") ?? "").trim();

  if (!enrollmentId && (!studentId || !courseId)) {
    return { error: "Нет записи enrollment." };
  }

  const enrollment = enrollmentId
    ? await prisma.enrollment.findUnique({
        where: { id: enrollmentId },
        include: {
          student: { select: { displayName: true } },
          course: { select: { title: true } },
        },
      })
    : await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: { studentId, courseId },
        },
        include: {
          student: { select: { displayName: true } },
          course: { select: { title: true } },
        },
      });

  if (!enrollment) {
    return { error: "Запись на курс не найдена." };
  }

  await prisma.enrollment.delete({ where: { id: enrollment.id } });

  revalidatePath("/admin");
  revalidatePath("/", "layout");
  revalidatePath("/materials");
  revalidatePath("/student/materials");
  return {
    ok: true,
    message: `«${enrollment.student.displayName}» снят с «${enrollment.course.title}». ДЗ и сдачи сохранены.`,
  };
}

type LessonFields = {
  studentId: string;
  courseId: string;
  dateKey: string;
  topic: string;
  notes: string;
};

type LessonSchedule = {
  courseId: string;
  dateKey: string;
  topic: string;
  notes: string;
};

function parseLessonSchedule(
  formData: FormData,
): LessonSchedule | { error: string } {
  const courseId = String(formData.get("courseId") ?? "").trim();
  const dateKey = String(formData.get("date") ?? "").trim();
  const topic = String(formData.get("topic") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!courseId || !dateKey || !topic) {
    return { error: "Укажите курс, дату и тему урока." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return { error: "Дата в формате YYYY-MM-DD." };
  }
  if (topic.length > 200) {
    return { error: "Тема — не длиннее 200 символов." };
  }

  return { courseId, dateKey, topic, notes };
}

function parseLessonFields(formData: FormData): LessonFields | { error: string } {
  const studentId = String(formData.get("studentId") ?? "").trim();
  const schedule = parseLessonSchedule(formData);
  if ("error" in schedule) {
    if (!studentId) {
      return { error: "Укажите ученика, курс, дату и тему урока." };
    }
    return schedule;
  }
  if (!studentId) {
    return { error: "Укажите ученика, курс, дату и тему урока." };
  }

  return { studentId, ...schedule };
}

async function assertLessonTargets(studentId: string, courseId: string) {
  const [student, course, enrollment] = await Promise.all([
    prisma.user.findFirst({
      where: { id: studentId, role: Role.STUDENT },
      select: { id: true, displayName: true },
    }),
    prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, title: true },
    }),
    prisma.enrollment.findUnique({
      where: { studentId_courseId: { studentId, courseId } },
      select: { id: true },
    }),
  ]);

  if (!student) {
    return { error: "Ученик не найден." } as const;
  }
  if (!course) {
    return { error: "Курс не найден." } as const;
  }
  if (!enrollment) {
    return {
      error: "Сначала запишите ученика на этот курс (вкладка «Курсы и материалы»).",
    } as const;
  }

  return { student, course } as const;
}

/** Personal lesson archive → student calendar (Europe/Moscow day key). */
export async function createLessonAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const studentIds = parseStudentIds(formData);
  if (studentIds.length === 0) {
    return { error: "Выберите хотя бы одного ученика." };
  }

  const schedule = parseLessonSchedule(formData);
  if ("error" in schedule) {
    return { error: schedule.error };
  }

  const loaded = await loadSelectedStudents(studentIds);
  if ("error" in loaded) {
    return { error: loaded.error };
  }

  const course = await prisma.course.findUnique({
    where: { id: schedule.courseId },
    select: { id: true, title: true },
  });
  if (!course) {
    return { error: "Курс не найден." };
  }

  const enrollments = await prisma.enrollment.findMany({
    where: {
      courseId: course.id,
      studentId: { in: loaded.students.map((s) => s.id) },
    },
    select: { studentId: true },
  });
  const enrolledIds = new Set(enrollments.map((row) => row.studentId));
  const missing = loaded.students.filter((s) => !enrolledIds.has(s.id));
  if (missing.length > 0) {
    const names = missing.map((s) => s.displayName).join(", ");
    return {
      error:
        missing.length === 1
          ? `Сначала запишите ${names} на этот курс (вкладка «Курсы» или «Ученики»).`
          : `Сначала запишите на этот курс: ${names}.`,
    };
  }

  const date = utcDateFromDayKey(schedule.dateKey);
  await prisma.lesson.createMany({
    data: loaded.students.map((student) => ({
      studentId: student.id,
      courseId: course.id,
      date,
      topic: schedule.topic,
      notes: schedule.notes || null,
    })),
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return {
    ok: true,
    message:
      loaded.students.length === 1
        ? `Урок «${schedule.topic}» добавлен в календарь ${loaded.students[0]!.displayName}.`
        : `Урок «${schedule.topic}» добавлен в календари ${pupilsGenitive(loaded.students.length)}.`,
  };
}

export async function updateLessonAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { error: "Нет id урока." };
  }

  const parsed = parseLessonFields(formData);
  if ("error" in parsed) {
    return { error: parsed.error };
  }

  const existing = await prisma.lesson.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    return { error: "Урок не найден." };
  }

  const targets = await assertLessonTargets(parsed.studentId, parsed.courseId);
  if ("error" in targets) {
    return { error: targets.error };
  }

  await prisma.lesson.update({
    where: { id },
    data: {
      studentId: parsed.studentId,
      courseId: parsed.courseId,
      date: utcDateFromDayKey(parsed.dateKey),
      topic: parsed.topic,
      notes: parsed.notes || null,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: "Урок обновлён." };
}

export async function deleteLessonAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  if (!(await requireTeacher())) {
    return { error: "Нет доступа." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { error: "Нет id урока." };
  }

  const existing = await prisma.lesson.findUnique({
    where: { id },
    select: { id: true, topic: true },
  });
  if (!existing) {
    return { error: "Урок не найден." };
  }

  await prisma.lesson.delete({ where: { id } });

  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: `Урок «${existing.topic}» удалён.` };
}
