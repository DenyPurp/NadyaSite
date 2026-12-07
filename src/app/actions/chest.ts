"use server";

import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";
import { auth } from "@/auth";
import { lessonDateKey, moscowTodayKey } from "@/lib/moscow-time";
import { prisma } from "@/lib/prisma";

export type ChestActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
};

export async function completeChestAssignmentAction(
  _prev: ChestActionState,
  formData: FormData,
): Promise<ChestActionState> {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.STUDENT) {
    return { error: "Нет доступа." };
  }

  const issueId = String(formData.get("issueId") ?? "").trim();
  if (!issueId) {
    return { error: "Нет задания." };
  }

  const issue = await prisma.assignmentIssue.findFirst({
    where: { id: issueId, studentId: session.user.id },
    select: {
      id: true,
      issueDate: true,
      photoUrl: true,
      completedAt: true,
    },
  });

  if (!issue || !issue.photoUrl) {
    return { error: "Задание не найдено." };
  }

  const todayKey = moscowTodayKey();
  if (lessonDateKey(issue.issueDate) > todayKey) {
    return { error: "Задание ещё не открыто." };
  }

  if (issue.completedAt) {
    return { ok: true, message: "Уже отмечено." };
  }

  await prisma.assignmentIssue.update({
    where: { id: issue.id },
    data: {
      completedAt: new Date(),
      viewedAt: new Date(),
    },
  });

  revalidatePath("/");
  return { ok: true, message: "Отлично — сундук закрыт до следующей даты." };
}
