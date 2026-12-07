import { prisma } from "@/lib/prisma";
import { lessonDateKey } from "@/lib/moscow-time";

export type HomeworkSubmissionDTO = {
  id: string;
  fileUrl: string;
  fileName: string;
  submittedAt: string;
};

export type HomeworkDTO = {
  id: string;
  dateKey: string;
  title: string;
  description: string | null;
  submissions: HomeworkSubmissionDTO[];
};

export type GoalDTO = {
  id: string;
  title: string;
  progress: number;
};

export async function getStudentHomework(
  studentId: string,
): Promise<HomeworkDTO[]> {
  const rows = await prisma.homework.findMany({
    where: { studentId },
    orderBy: { date: "asc" },
    select: {
      id: true,
      date: true,
      title: true,
      description: true,
      submissions: {
        where: { studentId },
        orderBy: { submittedAt: "asc" },
        select: {
          id: true,
          fileUrl: true,
          fileName: true,
          submittedAt: true,
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    dateKey: lessonDateKey(row.date),
    title: row.title,
    description: row.description,
    submissions: row.submissions.map((s) => ({
      id: s.id,
      fileUrl: s.fileUrl,
      fileName: s.fileName,
      submittedAt: s.submittedAt.toISOString(),
    })),
  }));
}

export async function getStudentGoals(studentId: string): Promise<GoalDTO[]> {
  const rows = await prisma.goal.findMany({
    where: { studentId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      title: true,
      progress: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    progress: Math.min(100, Math.max(0, row.progress)),
  }));
}

export type StudentCourseDTO = {
  enrollmentId: string;
  courseId: string;
  title: string;
  description: string | null;
  materialCount: number;
};

/** Courses the student is enrolled in — never other students' courses. */
export async function getStudentCourses(
  studentId: string,
): Promise<StudentCourseDTO[]> {
  const rows = await prisma.enrollment.findMany({
    where: { studentId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      course: {
        select: {
          id: true,
          title: true,
          description: true,
          _count: { select: { materials: true } },
        },
      },
    },
  });

  return rows.map((row) => ({
    enrollmentId: row.id,
    courseId: row.course.id,
    title: row.course.title,
    description: row.course.description,
    materialCount: row.course._count.materials,
  }));
}
