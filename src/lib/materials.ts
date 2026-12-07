import type { MaterialType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { lessonDateKey } from "@/lib/moscow-time";

export type StudentMaterialDTO = {
  id: string;
  title: string;
  type: MaterialType;
  content: string | null;
  fileUrl: string | null;
  courseId: string | null;
  courseTitle: string | null;
  lessonId: string | null;
  lessonTopic: string | null;
  lessonDateKey: string | null;
};

/**
 * Materials the student may open:
 * - course-level (no lesson) for enrolled courses
 * - lesson-level only when the lesson belongs to this student
 * Never other students' lesson materials, even on a shared course.
 */
export async function getStudentMaterials(
  studentId: string,
): Promise<StudentMaterialDTO[]> {
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId },
    select: { courseId: true },
  });
  const courseIds = enrollments.map((row) => row.courseId);

  const rows = await prisma.material.findMany({
    where: {
      OR: [
        ...(courseIds.length > 0
          ? [{ courseId: { in: courseIds }, lessonId: null }]
          : []),
        { lesson: { is: { studentId } } },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      type: true,
      content: true,
      fileUrl: true,
      courseId: true,
      lessonId: true,
      course: { select: { title: true } },
      lesson: {
        select: {
          topic: true,
          date: true,
          courseId: true,
          course: { select: { title: true } },
        },
      },
    },
  });

  return rows.map((row) => {
    const courseId = row.courseId ?? row.lesson?.courseId ?? null;
    const courseTitle =
      row.course?.title ?? row.lesson?.course.title ?? null;

    return {
      id: row.id,
      title: row.title,
      type: row.type,
      content: row.content,
      fileUrl: row.fileUrl,
      courseId,
      courseTitle,
      lessonId: row.lessonId,
      lessonTopic: row.lesson?.topic ?? null,
      lessonDateKey: row.lesson ? lessonDateKey(row.lesson.date) : null,
    };
  });
}

/** Materials for one enrolled course (empty if not enrolled). */
export async function getStudentCourseMaterials(
  studentId: string,
  courseId: string,
): Promise<StudentMaterialDTO[]> {
  const enrollment = await prisma.enrollment.findUnique({
    where: {
      studentId_courseId: { studentId, courseId },
    },
    select: { id: true },
  });
  if (!enrollment) {
    return [];
  }

  const all = await getStudentMaterials(studentId);
  return all.filter((m) => m.courseId === courseId);
}
