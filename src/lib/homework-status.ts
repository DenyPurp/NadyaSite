/** Student homework glance: existing date + whether any file is attached. */
export type HomeworkStudentStatus = "today" | "overdue" | "submitted" | "later";

export function homeworkStudentStatus(
  dateKey: string,
  todayKey: string,
  submitted: boolean,
): HomeworkStudentStatus {
  if (submitted) return "submitted";
  if (dateKey === todayKey) return "today";
  if (dateKey < todayKey) return "overdue";
  return "later";
}

export function homeworkStudentStatusLabel(
  status: HomeworkStudentStatus,
): string {
  switch (status) {
    case "today":
      return "Сдать сегодня";
    case "overdue":
      return "Просрочено";
    case "submitted":
      return "Сдано";
    case "later":
      return "Позже";
  }
}

export const HOMEWORK_STATUS_GROUP_ORDER: HomeworkStudentStatus[] = [
  "today",
  "overdue",
  "later",
  "submitted",
];
