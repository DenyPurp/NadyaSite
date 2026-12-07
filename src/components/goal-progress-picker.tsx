"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  updateGoalProgressAction,
  type AdminActionState,
} from "@/app/actions/admin";

export type GoalProgressOption = {
  id: string;
  title: string;
  progress: number;
  studentLabel: string;
};

type GoalProgressPickerProps = {
  goals: GoalProgressOption[];
};

/** One shared slider for goal progress (HW tab) — select a goal, then adjust. */
export function GoalProgressPicker({ goals }: GoalProgressPickerProps) {
  const [selectedId, setSelectedId] = useState(goals[0]?.id ?? "");
  const selected = useMemo(
    () => goals.find((g) => g.id === selectedId) ?? null,
    [goals, selectedId],
  );
  const [progress, setProgress] = useState(selected?.progress ?? 0);
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<AdminActionState>({});

  useEffect(() => {
    if (!selectedId && goals[0]) {
      setSelectedId(goals[0].id);
    } else if (selectedId && !goals.some((g) => g.id === selectedId)) {
      setSelectedId(goals[0]?.id ?? "");
    }
  }, [goals, selectedId]);

  useEffect(() => {
    setProgress(selected?.progress ?? 0);
    setFeedback({});
  }, [selected?.id, selected?.progress]);

  function save() {
    if (!selected) return;
    setFeedback({});
    const formData = new FormData();
    formData.set("id", selected.id);
    formData.set("progress", String(progress));
    startTransition(async () => {
      try {
        const result = await updateGoalProgressAction({}, formData);
        setFeedback(result);
      } catch {
        setFeedback({ error: "Не удалось сохранить прогресс." });
      }
    });
  }

  if (goals.length === 0) {
    return (
      <p className="admin-note">
        Целей пока нет — добавьте ниже, затем двигайте один ползунок прогресса.
      </p>
    );
  }

  return (
    <div className="goal-progress-picker">
      <div className="field">
        <label htmlFor="goal-pick">Цель</label>
        <select
          id="goal-pick"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
        >
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.studentLabel}: {g.title} ({g.progress}%)
            </option>
          ))}
        </select>
      </div>

      <div className="goal-progress-control">
        <div className="goal-head">
          <span className="goal-pct">{progress}%</span>
        </div>
        <div
          className="goal-bar"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Прогресс по материалу"
        >
          <span className="goal-bar-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="goal-slider-row">
          <input
            className="goal-slider"
            type="range"
            min={0}
            max={100}
            step={1}
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            aria-label="Установить прогресс"
            disabled={pending || !selected}
          />
          <button
            type="button"
            className="admin-submit"
            disabled={pending || !selected}
            onClick={save}
          >
            {pending ? "…" : "Сохранить"}
          </button>
        </div>
      </div>

      {feedback.error ? (
        <p className="form-error" role="alert">
          {feedback.error}
        </p>
      ) : null}
      {feedback.message ? (
        <p className="admin-ok" role="status">
          {feedback.message}
        </p>
      ) : null}
    </div>
  );
}
