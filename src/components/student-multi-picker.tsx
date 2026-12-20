"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export type StudentPickOption = {
  id: string;
  login: string;
  displayName: string;
  schoolClass: string | null;
};

type StudentMultiPickerProps = {
  students: StudentPickOption[];
  /** Unique prefix so several pickers can live on one page. */
  idPrefix: string;
  legend?: string;
  emptyLabel?: string;
  /** Pre-tick these students when the picker first mounts. */
  defaultSelectedIds?: string[];
};

const UNCLASSED = "__none__";

function classKey(schoolClass: string | null): string {
  const text = schoolClass?.trim() ?? "";
  return text ? text : UNCLASSED;
}

function classLabel(key: string): string {
  return key === UNCLASSED ? "Без класса" : key;
}

export function StudentMultiPicker({
  students,
  idPrefix,
  legend = "Ученики",
  emptyLabel = "Нет учеников для выбора.",
  defaultSelectedIds,
}: StudentMultiPickerProps) {
  const reactId = useId();
  const prefix = `${idPrefix}-${reactId}`;
  const rootRef = useRef<HTMLFieldSetElement>(null);
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(defaultSelectedIds ?? []),
  );
  const [classFilter, setClassFilter] = useState("");

  // React 19 form actions reset native fields after success, but controlled
  // checkbox state would otherwise keep «Выбрано: N» after the boxes clear.
  useEffect(() => {
    const form = rootRef.current?.closest("form");
    if (!form) return;
    const onReset = () => {
      setSelected(new Set());
      setClassFilter("");
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const classOptions = useMemo(() => {
    const keys = new Set(students.map((s) => classKey(s.schoolClass)));
    return [...keys].sort((a, b) => {
      if (a === UNCLASSED) return 1;
      if (b === UNCLASSED) return -1;
      return a.localeCompare(b, "ru");
    });
  }, [students]);

  const visible = useMemo(() => {
    if (!classFilter) return students;
    return students.filter((s) => classKey(s.schoolClass) === classFilter);
  }, [students, classFilter]);

  const selectedCount = students.filter((s) => selected.has(s.id)).length;
  const visibleSelected = visible.filter((s) => selected.has(s.id)).length;

  function toggle(id: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function selectVisible() {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const student of visible) next.add(student.id);
      return next;
    });
  }

  function clearVisible() {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const student of visible) next.delete(student.id);
      return next;
    });
  }

  if (students.length === 0) {
    return (
      <div className="student-picker student-picker--empty">
        <p className="admin-note">{emptyLabel}</p>
        <input
          className="student-picker-required"
          tabIndex={-1}
          required
          value=""
          onChange={() => {}}
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <fieldset className="student-picker" ref={rootRef}>
      <legend className="student-picker-legend">{legend}</legend>
      <p className="admin-note student-picker-hint">
        Можно отметить одного ученика или сразу нескольких. Класс только помогает
        отобрать список — набор можно собрать вручную.
      </p>

      <div className="student-picker-toolbar">
        <div className="field student-picker-class">
          <label htmlFor={`${prefix}-class`}>Класс</label>
          <select
            id={`${prefix}-class`}
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            <option value="">Все классы</option>
            {classOptions.map((key) => (
              <option key={key} value={key}>
                {classLabel(key)}
              </option>
            ))}
          </select>
        </div>
        <div className="student-picker-actions">
          <button
            type="button"
            className="student-picker-btn"
            onClick={selectVisible}
            disabled={visible.length === 0 || visibleSelected === visible.length}
          >
            {classFilter ? "Отметить класс" : "Отметить всех"}
          </button>
          <button
            type="button"
            className="student-picker-btn"
            onClick={clearVisible}
            disabled={visibleSelected === 0}
          >
            Снять отметки
          </button>
        </div>
      </div>

      <p className="student-picker-count" aria-live="polite">
        Выбрано: {selectedCount}
      </p>

      <ul className="student-picker-list">
        {visible.map((student) => {
          const inputId = `${prefix}-${student.id}`;
          const checked = selected.has(student.id);
          return (
            <li key={student.id}>
              <label htmlFor={inputId} className="student-picker-row">
                <input
                  id={inputId}
                  type="checkbox"
                  name="studentId"
                  value={student.id}
                  checked={checked}
                  onChange={(e) => toggle(student.id, e.target.checked)}
                />
                <span className="student-picker-name">
                  {student.displayName}
                  <span className="admin-meta"> ({student.login})</span>
                </span>
                <span className="student-picker-class-tag">
                  {student.schoolClass?.trim() || "без класса"}
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {visible.length === 0 ? (
        <p className="admin-note">В этом классе никого нет в списке.</p>
      ) : null}

      {/* Keep hidden selections submitted when the class filter hides them. */}
      {students
        .filter((s) => selected.has(s.id) && !visible.some((v) => v.id === s.id))
        .map((student) => (
          <input
            key={`keep-${student.id}`}
            type="hidden"
            name="studentId"
            value={student.id}
          />
        ))}

      <input
        className="student-picker-required"
        tabIndex={-1}
        required
        value={selectedCount > 0 ? "1" : ""}
        onChange={() => {}}
        aria-hidden="true"
      />
    </fieldset>
  );
}
