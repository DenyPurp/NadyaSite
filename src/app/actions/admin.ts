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
import { prisma } from "@/lib/prisma";
import {
  TEACHER_UPLOAD_SCOPE,
  isSafeUploadApiUrl,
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

  const studentId = String(formData.get("studentId") ?? "").trim();
  const dateKey = String(formData.get("date") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const fileUrl = String(formData.get("fileUrl") ?? "").trim();

  if (!studentId || !dateKey || !title) {
    return { error: "Укажите ученика, дату и задание." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return { error: "Дата в формате YYYY-MM-DD." };
  }

  const student = await prisma.user.findFirst({
    where: { id: studentId, role: Role.STUDENT },
    select: { id: true },
  });
  if (!student) {
    return { error: "Ученик не найден." };
  }

  if (fileUrl && !isSafeTeacherUploadUrl(fileUrl)) {
    return { error: "Некорректный путь к загруженному файлу." };
  }

  await prisma.homework.create({
    data: {
      studentId: student.id,
      date: utcDateFromDayKey(dateKey),
      title,
      description: description || null,
      fileUrl: fileUrl || null,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: "Домашнее задание добавлено." };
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

  const studentId = String(formData.get("studentId") ?? "").trim();
  const openDayKey = String(formData.get("openDayKey") ?? "").trim();
  const photoUrl = String(formData.get("fileUrl") ?? "").trim();

  if (!studentId || !openDayKey) {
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

  const student = await prisma.user.findFirst({
    where: { id: studentId, role: Role.STUDENT },
    select: { id: true },
  });
  if (!student) {
    return { error: "Ученик не найден." };
  }

  await prisma.assignmentIssue.upsert({
    where: {
      studentId_issueDate: {
        studentId,
        issueDate: utcDateFromDayKey(openDayKey),
      },
    },
    create: {
      studentId,
      issueDate: utcDateFromDayKey(openDayKey),
      photoUrl,
      completedAt: null,
      viewedAt: null,
    },
    update: {
      photoUrl,
      completedAt: null,
      viewedAt: null,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: "Выдача 10/20 сохранена." };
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

  const studentId = String(formData.get("studentId") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const progress = clampProgress(Number(formData.get("progress") ?? 0));

  if (!studentId || !title) {
    return { error: "Укажите ученика и цель." };
  }

  const student = await prisma.user.findFirst({
    where: { id: studentId, role: Role.STUDENT },
    select: { id: true },
  });
  if (!student) {
    return { error: "Ученик не найден." };
  }

  await prisma.goal.create({
    data: {
      studentId: student.id,
      title,
      progress,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: "Цель создана." };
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

  const existing = await prisma.user.findUnique({ where: { login } });
  if (existing) {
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

  const studentId = String(formData.get("studentId") ?? "").trim();
  const courseId = String(formData.get("courseId") ?? "").trim();

  if (!studentId || !courseId) {
    return { error: "Укажите ученика и курс." };
  }

  const [student, course] = await Promise.all([
    prisma.user.findFirst({
      where: { id: studentId, role: Role.STUDENT },
      select: { id: true, displayName: true },
    }),
    prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, title: true },
    }),
  ]);

  if (!student) {
    return { error: "Ученик не найден." };
  }
  if (!course) {
    return { error: "Курс не найден." };
  }

  try {
    await prisma.enrollment.create({
      data: { studentId, courseId },
    });
  } catch {
    return { error: "Этот ученик уже записан на курс." };
  }

  revalidatePath("/admin");
  revalidatePath("/", "layout");
  revalidatePath("/materials");
  revalidatePath("/student/materials");
  return {
    ok: true,
    message: `«${student.displayName}» записан на «${course.title}».`,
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

function parseLessonFields(formData: FormData): LessonFields | { error: string } {
  const studentId = String(formData.get("studentId") ?? "").trim();
  const courseId = String(formData.get("courseId") ?? "").trim();
  const dateKey = String(formData.get("date") ?? "").trim();
  const topic = String(formData.get("topic") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!studentId || !courseId || !dateKey || !topic) {
    return { error: "Укажите ученика, курс, дату и тему урока." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return { error: "Дата в формате YYYY-MM-DD." };
  }
  if (topic.length > 200) {
    return { error: "Тема — не длиннее 200 символов." };
  }

  return { studentId, courseId, dateKey, topic, notes };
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

  const parsed = parseLessonFields(formData);
  if ("error" in parsed) {
    return { error: parsed.error };
  }

  const targets = await assertLessonTargets(parsed.studentId, parsed.courseId);
  if ("error" in targets) {
    return { error: targets.error };
  }

  await prisma.lesson.create({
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
  return {
    ok: true,
    message: `Урок «${parsed.topic}» добавлен в календарь ${targets.student.displayName}.`,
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
