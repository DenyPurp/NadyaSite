"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useAdminStudentFilter } from "@/components/admin-student-filter";

type AdminTabId =
  | "home"
  | "students"
  | "courses"
  | "lessons"
  | "homework"
  | "goals";
import {
  StudentMultiPicker,
  type StudentPickOption,
} from "@/components/student-multi-picker";

export type AdminHomeworkStatus = "all" | "open" | "done";

export type AdminFocusId =
  | "courses"
  | "materials"
  | "lessons"
  | "chest"
  | "homework"
  | "goals";

export type AdminReportJump = {
  tab: AdminTabId;
  /** Empty string shows every student; omit to keep the current PR #43 filter. */
  studentId?: string;
  homeworkStatus?: AdminHomeworkStatus;
  focus?: AdminFocusId | null;
  /** Tick this student on the chest upload form. */
  chestStudentId?: string | null;
};

type AdminReportNavValue = {
  homeworkStatus: AdminHomeworkStatus;
  setHomeworkStatus: (status: AdminHomeworkStatus) => void;
  focus: AdminFocusId | null;
  chestStudentId: string | null;
  jump: (target: AdminReportJump) => void;
  clearJumpChrome: () => void;
};

const AdminReportNavContext = createContext<AdminReportNavValue | null>(null);

export function useAdminReportNav(): AdminReportNavValue {
  const value = useContext(AdminReportNavContext);
  if (!value) {
    throw new Error("AdminReportNavProvider is missing.");
  }
  return value;
}

function applyTabHash(tab: AdminTabId) {
  if (typeof window === "undefined") return;
  if (window.location.hash === `#${tab}`) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    return;
  }
  window.location.hash = tab;
}

export function AdminReportNavProvider({ children }: { children: ReactNode }) {
  const { setStudentId } = useAdminStudentFilter();
  const [homeworkStatus, setHomeworkStatus] =
    useState<AdminHomeworkStatus>("all");
  const [focus, setFocus] = useState<AdminFocusId | null>(null);
  const [chestStudentId, setChestStudentId] = useState<string | null>(null);

  const jump = useCallback(
    (target: AdminReportJump) => {
      if (target.studentId !== undefined) {
        setStudentId(target.studentId);
      }
      if (target.homeworkStatus) {
        setHomeworkStatus(target.homeworkStatus);
      } else if (target.tab === "homework" && target.focus !== "chest") {
        setHomeworkStatus("all");
      }
      setFocus(target.focus ?? null);
      setChestStudentId(target.chestStudentId ?? null);
      applyTabHash(target.tab);
    },
    [setStudentId],
  );

  const clearJumpChrome = useCallback(() => {
    setHomeworkStatus("all");
    setFocus(null);
    setChestStudentId(null);
  }, []);

  useEffect(() => {
    if (!focus) return;
    const frame = window.requestAnimationFrame(() => {
      const node = document.getElementById(`admin-focus-${focus}`);
      node?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focus]);

  const value = useMemo(
    () => ({
      homeworkStatus,
      setHomeworkStatus,
      focus,
      chestStudentId,
      jump,
      clearJumpChrome,
    }),
    [homeworkStatus, focus, chestStudentId, jump, clearJumpChrome],
  );

  return (
    <AdminReportNavContext.Provider value={value}>
      {children}
    </AdminReportNavContext.Provider>
  );
}

export function AdminReportJumpLink({
  jump,
  className,
  children,
  "aria-label": ariaLabel,
}: {
  jump: AdminReportJump;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}) {
  const { jump: runJump } = useAdminReportNav();

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    runJump(jump);
  }

  return (
    <a
      href={`#${jump.tab}`}
      className={className}
      aria-label={ariaLabel}
      onClick={onClick}
    >
      {children}
    </a>
  );
}

export function AdminHomeworkStatusBar() {
  const { homeworkStatus, setHomeworkStatus } = useAdminReportNav();

  return (
    <div
      className="admin-hw-status"
      role="group"
      aria-label="Статус домашних заданий"
    >
      {(
        [
          ["all", "Все"],
          ["open", "Открыто"],
          ["done", "Сдано"],
        ] as const
      ).map(([id, label]) => {
        const selected = homeworkStatus === id;
        return (
          <button
            key={id}
            type="button"
            className={
              selected
                ? "admin-hw-status-btn admin-hw-status-btn--active"
                : "admin-hw-status-btn"
            }
            aria-pressed={selected}
            onClick={() => setHomeworkStatus(id)}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

type HomeworkMeta = {
  studentIds: string[];
  submitted: boolean;
};

function matchesHomeworkStatus(
  item: HomeworkMeta,
  homeworkStatus: AdminHomeworkStatus,
) {
  if (homeworkStatus === "open") return !item.submitted;
  if (homeworkStatus === "done") return item.submitted;
  return true;
}

export function AdminHomeworkListLabel({
  prefix,
  items,
}: {
  prefix: string;
  items: HomeworkMeta[];
}) {
  const { studentId } = useAdminStudentFilter();
  const { homeworkStatus } = useAdminReportNav();
  const statusItems = items.filter((item) =>
    matchesHomeworkStatus(item, homeworkStatus),
  );
  const shown = studentId
    ? statusItems.filter((item) => item.studentIds.includes(studentId)).length
    : statusItems.length;
  const filtered = Boolean(studentId) || homeworkStatus !== "all";
  const denom = studentId ? statusItems.length : items.length;

  return (
    <>
      {prefix} ({shown}
      {filtered ? ` из ${denom}` : ""})
    </>
  );
}

export function AdminHomeworkFilterStatus({ items }: { items: HomeworkMeta[] }) {
  const { studentId, selected } = useAdminStudentFilter();
  const { homeworkStatus } = useAdminReportNav();
  if (items.length === 0) return null;

  const statusItems = items.filter((item) =>
    matchesHomeworkStatus(item, homeworkStatus),
  );
  const shown = studentId
    ? statusItems.filter((item) => item.studentIds.includes(studentId)).length
    : statusItems.length;

  if (!studentId && homeworkStatus === "all") {
    return (
      <p className="admin-note">
        Всего: {items.length}. В списке все записи, без скрытого лимита.
      </p>
    );
  }

  const bits = [
    `Показано ${shown} из ${statusItems.length}`,
    selected ? `${selected.displayName} (${selected.login})` : null,
    homeworkStatus === "open" ? "только открытые" : null,
    homeworkStatus === "done" ? "только сданные" : null,
  ].filter(Boolean);

  return <p className="admin-note">{bits.join(" · ")}.</p>;
}

export function AdminHomeworkScopedList({
  items,
  emptyAll,
  emptyFiltered,
  emptyStatus,
  className,
}: {
  items: (HomeworkMeta & { id: string; node: ReactNode })[];
  emptyAll: ReactNode;
  emptyFiltered: string;
  emptyStatus: string;
  className: string;
}) {
  const { studentId } = useAdminStudentFilter();
  const { homeworkStatus } = useAdminReportNav();
  const statusItems = items.filter((item) =>
    matchesHomeworkStatus(item, homeworkStatus),
  );
  const visible = studentId
    ? statusItems.filter((item) => item.studentIds.includes(studentId))
    : statusItems;

  if (items.length === 0) {
    return <>{emptyAll}</>;
  }

  if (statusItems.length === 0) {
    return <p className="admin-note">{emptyStatus}</p>;
  }

  if (visible.length === 0) {
    return <p className="admin-note">{emptyFiltered}</p>;
  }

  return <ul className={className}>{visible.map((item) => item.node)}</ul>;
}

export function AdminFocusDetails({
  focusId,
  className,
  summary,
  summaryId,
  children,
}: {
  focusId: AdminFocusId;
  className?: string;
  summary: ReactNode;
  summaryId?: string;
  children: ReactNode;
}) {
  const { focus } = useAdminReportNav();
  const forcedOpen = focus === focusId;

  return (
    <details
      key={forcedOpen ? `${focusId}-open` : `${focusId}-idle`}
      className={className}
      open={forcedOpen || undefined}
    >
      <summary className="admin-accordion-summary" id={summaryId}>
        {summary}
      </summary>
      {children}
    </details>
  );
}

export function AdminChestAssignCollapse({
  children,
}: {
  children: ReactNode;
}) {
  const { focus } = useAdminReportNav();
  const forcedOpen = focus === "chest";

  return (
    <details
      key={forcedOpen ? "chest-open" : "chest-idle"}
      className="admin-collapse"
      open={forcedOpen || undefined}
    >
      <summary className="admin-collapse-summary">Добавить выдачу</summary>
      <div className="admin-collapse-body">{children}</div>
    </details>
  );
}

export function AdminChestStudentPicker({
  students,
}: {
  students: StudentPickOption[];
}) {
  const { chestStudentId } = useAdminReportNav();

  return (
    <StudentMultiPicker
      key={chestStudentId ?? "chest-all"}
      idPrefix="chest"
      students={students}
      legend="Ученики"
      defaultSelectedIds={chestStudentId ? [chestStudentId] : []}
    />
  );
}
