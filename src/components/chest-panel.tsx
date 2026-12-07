"use client";

import { useEffect, useState } from "react";
import type { StudentChestDTO } from "@/lib/chest";

type ChestPanelProps = {
  chest: StudentChestDTO;
};

/** Student view only — completion is marked by the teacher in admin. */
export function ChestPanel({ chest }: ChestPanelProps) {
  const [opened, setOpened] = useState(chest.mode === "open");

  useEffect(() => {
    if (chest.mode !== "open") {
      setOpened(false);
      return;
    }
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setOpened(true);
      return;
    }
    const id = window.setTimeout(() => setOpened(true), 40);
    return () => window.clearTimeout(id);
  }, [chest.mode, chest.issueId]);

  const lockedCopy = `Задание появится ${chest.unlockLabel}`;

  return (
    <section
      className="dash-panel dash-chest"
      aria-labelledby="chest-heading"
    >
      <h2 id="chest-heading" className="dash-panel-title">
        Выдача 10 / 20
      </h2>

      <div
        className={`chest-stage${opened ? " chest-stage--open" : " chest-stage--locked"}`}
        data-mode={chest.mode}
      >
        <div className="chest-box" aria-hidden="true">
          <div className="chest-lid">
            <span className="chest-lid-face" />
            <span className="chest-lid-top" />
          </div>
          <div className="chest-body">
            <span className="chest-latch" />
            <span className="chest-glow" />
          </div>
        </div>

        {chest.mode === "locked" ? (
          <div className="chest-copy">
            <p className="chest-status">{lockedCopy}</p>
            {chest.completed ? (
              <p className="chest-hint">
                Учитель отметил предыдущее выполнение.
              </p>
            ) : chest.waitingForUpload ? (
              <p className="chest-hint">Сундук ждёт фото от учителя.</p>
            ) : (
              <p className="chest-hint">Сундук закрыт до дня открытия.</p>
            )}
          </div>
        ) : (
          <div className="chest-copy">
            <p className="chest-status">Сундук открыт — вот задание</p>
            {chest.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- local /uploads photo
              <img
                src={chest.photoUrl}
                alt="Фото задания 10/20"
                className="chest-photo"
              />
            ) : null}
            <p className="chest-hint">
              Когда учитель отметит выполнение, откроется {chest.nextUnlockLabel}.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
