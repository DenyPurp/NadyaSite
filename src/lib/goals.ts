/** v1 goal status derived from progress % — no separate DB enum. */

export type GoalStatusId = "not_started" | "in_progress" | "done";

export type GoalStatus = {
  id: GoalStatusId;
  label: string;
};

export function clampGoalProgress(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function goalStatusFromProgress(progress: number): GoalStatus {
  const pct = clampGoalProgress(progress);
  if (pct <= 0) {
    return { id: "not_started", label: "Не начата" };
  }
  if (pct >= 100) {
    return { id: "done", label: "Достигнута" };
  }
  return { id: "in_progress", label: "В процессе" };
}
