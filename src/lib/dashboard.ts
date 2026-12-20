import { prisma } from "@/lib/prisma";
import {
  clampGoalProgress,
  goalStatusFromProgress,
  type GoalStatusId,
} from "@/lib/goals";
import { lessonDateKey } from "@/lib/moscow-time";
import {
  getStudentMaterials,
  type StudentMaterialDTO,
} from "@/lib/materials";
import { resolveHomeworkAttachment } from "@/lib/uploads";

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
  fileUrl: string | null;
  submissions: HomeworkSubmissionDTO[];
};

export type GoalDTO = {
  id: string;
  title: string;
  progress: number;
  statusId: GoalStatusId;
  statusLabel: string;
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
      fileUrl: true,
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

  return rows.map((row) => {
    const attachment = resolveHomeworkAttachment(row.description, row.fileUrl);
    return {
      id: row.id,
      dateKey: lessonDateKey(row.date),
      title: row.title,
      description: attachment.description,
      fileUrl: attachment.fileUrl,
      submissions: row.submissions.map((s) => ({
        id: s.id,
        fileUrl: s.fileUrl,
        fileName: s.fileName,
        submittedAt: s.submittedAt.toISOString(),
      })),
    };
  });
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

  return rows.map((row) => {
    const progress = clampGoalProgress(row.progress);
    const status = goalStatusFromProgress(progress);
    return {
      id: row.id,
      title: row.title,
      progress,
      statusId: status.id,
      statusLabel: status.label,
    };
  });
}

export type StudentCourseDTO = {
  enrollmentId: string;
  courseId: string;
  title: string;
  description: string | null;
  materialCount: number;
  materials: StudentMaterialDTO[];
};

/** Courses the student is enrolled in — never other students' courses. */
export async function getStudentCourses(
  studentId: string,
): Promise<StudentCourseDTO[]> {
  // Enrollments first — materials must not blank the course list if they fail.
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
        },
      },
    },
  });

  if (rows.length === 0) {
    return [];
  }

  let materials: StudentMaterialDTO[] = [];
  try {
    materials = await getStudentMaterials(studentId);
  } catch (error) {
    console.error("[dashboard] getStudentMaterials failed", error);
  }

  const byCourse = new Map<string, StudentMaterialDTO[]>();
  for (const material of materials) {
    if (!material.courseId) continue;
    const list = byCourse.get(material.courseId) ?? [];
    list.push(material);
    byCourse.set(material.courseId, list);
  }

  return rows.map((row) => {
    const courseMaterials = byCourse.get(row.course.id) ?? [];
    // Plain JSON clone — count and list are always the same array snapshot.
    // Avoids any Prisma/proxy leftovers that could serialize as a count-only shell.
    const materialsPlain = JSON.parse(
      JSON.stringify(courseMaterials),
    ) as StudentMaterialDTO[];
    return {
      enrollmentId: row.id,
      courseId: row.course.id,
      title: row.course.title,
      description: row.course.description,
      materialCount: materialsPlain.length,
      materials: materialsPlain,
    };
  });
}
