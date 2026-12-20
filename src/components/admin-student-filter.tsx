"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type AdminFilterStudent = {
  id: string;
  login: string;
  displayName: string;
};

type AdminStudentFilterValue = {
  students: AdminFilterStudent[];
  studentId: string;
  setStudentId: (id: string) => void;
  selected: AdminFilterStudent | null;
};

const AdminStudentFilterContext =
  createContext<AdminStudentFilterValue | null>(null);

export function useAdminStudentFilter(): AdminStudentFilterValue {
  const value = useContext(AdminStudentFilterContext);
  if (!value) {
    throw new Error("AdminStudentFilterProvider is missing.");
  }
  return value;
}

export function studentFilterLabel(student: AdminFilterStudent): string {
  return `${student.displayName} (${student.login})`;
}

export function AdminStudentFilterProvider({
  students,
  children,
}: {
  students: AdminFilterStudent[];
  children: ReactNode;
}) {
  const [studentId, setStudentIdState] = useState("");
  const activeStudentId = students.some((s) => s.id === studentId)
    ? studentId
    : "";

  const setStudentId = useCallback((id: string) => {
    setStudentIdState(id);
  }, []);

  const selected = useMemo(
    () => students.find((s) => s.id === activeStudentId) ?? null,
    [students, activeStudentId],
  );

  const value = useMemo(
    () => ({
      students,
      studentId: activeStudentId,
      setStudentId,
      selected,
    }),
    [students, activeStudentId, setStudentId, selected],
  );

  return (
    <AdminStudentFilterContext.Provider value={value}>
      {children}
    </AdminStudentFilterContext.Provider>
  );
}

export function AdminStudentFilterBar({
  id,
  hint,
}: {
  id: string;
  hint?: string;
}) {
  const { students, studentId, setStudentId } = useAdminStudentFilter();

  return (
    <div className="admin-student-filter">
      <div className="field student-search">
        <label htmlFor={id}>Фильтр по ученику</label>
        <select
          id={id}
          value={studentId}
          onChange={(e) => setStudentId(e.target.value)}
        >
          <option value="">Все ученики</option>
          {students.map((student) => (
            <option key={student.id} value={student.id}>
              {studentFilterLabel(student)}
            </option>
          ))}
        </select>
      </div>
      {hint ? <p className="admin-note">{hint}</p> : null}
    </div>
  );
}

export function AdminStudentFilterStatus({
  total,
  rowStudentIds,
}: {
  total: number;
  rowStudentIds: string[][];
}) {
  const { studentId, selected } = useAdminStudentFilter();
  if (total === 0) return null;

  if (!studentId) {
    return (
      <p className="admin-note">
        Всего: {total}. В списке все записи, без скрытого лимита.
      </p>
    );
  }

  const shown = rowStudentIds.filter((ids) => ids.includes(studentId)).length;
  return (
    <p className="admin-note">
      Показано {shown} из {total}
      {selected ? ` · ${studentFilterLabel(selected)}` : ""}.
    </p>
  );
}

export function AdminFilteredListLabel({
  prefix,
  total,
  rowStudentIds,
}: {
  prefix: string;
  total: number;
  rowStudentIds: string[][];
}) {
  const { studentId } = useAdminStudentFilter();
  const shown = studentId
    ? rowStudentIds.filter((ids) => ids.includes(studentId)).length
    : total;
  return (
    <>
      {prefix} ({shown}
      {studentId ? ` из ${total}` : ""})
    </>
  );
}

export function AdminStudentScopedList({
  items,
  emptyAll,
  emptyFiltered,
  className,
}: {
  items: { id: string; studentIds: string[]; node: ReactNode }[];
  emptyAll: ReactNode;
  emptyFiltered: string;
  className: string;
}) {
  const { studentId } = useAdminStudentFilter();
  const visible = studentId
    ? items.filter((item) => item.studentIds.includes(studentId))
    : items;

  if (items.length === 0) {
    return <>{emptyAll}</>;
  }

  if (visible.length === 0) {
    return <p className="admin-note">{emptyFiltered}</p>;
  }

  return <ul className={className}>{visible.map((item) => item.node)}</ul>;
}
