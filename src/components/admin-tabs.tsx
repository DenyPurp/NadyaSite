"use client";

import {
  useCallback,
  useEffect,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useAdminReportNav } from "@/components/admin-report-nav";

export type AdminTabId =
  | "home"
  | "students"
  | "courses"
  | "lessons"
  | "homework"
  | "goals";

const TABS: { id: AdminTabId; label: string }[] = [
  { id: "home", label: "Отчёт" },
  { id: "students", label: "Ученики" },
  // Short label so six tabs fit a phone strip; panel title still says materials.
  { id: "courses", label: "Курсы" },
  { id: "lessons", label: "Уроки" },
  { id: "homework", label: "ДЗ" },
  { id: "goals", label: "Цели" },
];

const TAB_IDS = new Set<AdminTabId>(TABS.map((t) => t.id));

type AdminTabsProps = {
  panels: Record<AdminTabId, ReactNode>;
  defaultTab?: AdminTabId;
};

function readTabFromHash(): AdminTabId | null {
  if (typeof window === "undefined") return null;
  const raw = window.location.hash.replace(/^#/, "");
  if (TAB_IDS.has(raw as AdminTabId)) {
    return raw as AdminTabId;
  }
  return null;
}

export function AdminTabs({ panels, defaultTab = "home" }: AdminTabsProps) {
  const [tab, setTab] = useState<AdminTabId>(defaultTab);
  const { clearJumpChrome } = useAdminReportNav();

  useEffect(() => {
    const syncFromHash = () => {
      const fromHash = readTabFromHash();
      if (fromHash) setTab(fromHash);
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  const select = useCallback(
    (id: AdminTabId, fromTabClick = false) => {
      setTab(id);
      if (fromTabClick) clearJumpChrome();
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `#${id}`);
      }
    },
    [clearJumpChrome],
  );

  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const idx = TABS.findIndex((t) => t.id === tab);
    if (idx < 0) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 1 : -1;
      const next = TABS[(idx + delta + TABS.length) % TABS.length]!;
      select(next.id, true);
      const btn = event.currentTarget.querySelector<HTMLButtonElement>(
        `[data-tab="${next.id}"]`,
      );
      btn?.focus();
    }
  }

  return (
    <div className="admin-tabs">
      <div
        className="admin-tablist"
        role="tablist"
        aria-label="Разделы кабинета"
        onKeyDown={onTabKeyDown}
      >
        {TABS.map((item) => {
          const selected = item.id === tab;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`admin-tab-${item.id}`}
              data-tab={item.id}
              aria-selected={selected}
              aria-controls={`admin-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              className={
                selected ? "admin-tab admin-tab--active" : "admin-tab"
              }
              onClick={() => select(item.id, true)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {TABS.map((item) => {
        const selected = item.id === tab;
        return (
          <div
            key={item.id}
            role="tabpanel"
            id={`admin-panel-${item.id}`}
            aria-labelledby={`admin-tab-${item.id}`}
            hidden={!selected}
            className="admin-tabpanel"
          >
            {selected ? panels[item.id] : null}
          </div>
        );
      })}
    </div>
  );
}
