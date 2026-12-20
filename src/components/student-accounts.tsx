"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  createStudentAction,
  enrollStudentAction,
  resetStudentPasswordAction,
  unenrollStudentAction,
  updateStudentAction,
} from "@/app/actions/admin";
import { AdminForm } from "@/components/admin-form";
import { StudentMultiPicker } from "@/components/student-multi-picker";

export type StudentEnrollmentRow = {
  id: string;
  courseId: string;
  courseTitle: string;
};

export type StudentAccountRow = {
  id: string;
  login: string;
  displayName: string;
  age: number | null;
  schoolClass: string | null;
  enrollments: StudentEnrollmentRow[];
};

export type CourseOption = {
  id: string;
  title: string;
};

type StudentAccountsProps = {
  students: StudentAccountRow[];
  courses: CourseOption[];
  /** When false, hide the create form (used if parent already rendered it). */
  showCreateForm?: boolean;
};

function BulkCourseEnroll({
  students,
  courses,
}: {
  students: StudentAccountRow[];
  courses: CourseOption[];
}) {
  const [courseId, setCourseId] = useState("");
  const courseRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const form = courseRef.current?.closest("form");
    if (!form) return;
    const onReset = () => setCourseId("");
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const unenrolled = useMemo(() => {
    if (!courseId) return [];
    return students
      .filter((s) => !s.enrollments.some((e) => e.courseId === courseId))
      .map((s) => ({
        id: s.id,
        login: s.login,
        displayName: s.displayName,
        schoolClass: s.schoolClass,
      }));
  }, [students, courseId]);

  if (courses.length === 0 || students.length === 0) {
    return null;
  }

  return (
    <div className="student-bulk-enroll">
      <h3 className="admin-section-title student-bulk-enroll-title">
        Записать на курс
      </h3>
      <p className="admin-note">
        Можно записать одного ученика или сразу нескольких. Поштучная запись в
        таблице ниже тоже работает.
      </p>
      <AdminForm action={enrollStudentAction} submitLabel="Записать">
        <div className="field">
          <label htmlFor="bulk-enroll-course">Курс</label>
          <select
            ref={courseRef}
            id="bulk-enroll-course"
            name="courseId"
            required
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
          >
            <option value="" disabled>
              Выберите курс
            </option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        {courseId ? (
          <StudentMultiPicker
            key={courseId}
            idPrefix="bulk-enroll"
            students={unenrolled}
            legend="Кого записать"
            emptyLabel="Все ученики уже записаны на этот курс."
          />
        ) : (
          <p className="admin-note">Сначала выберите курс.</p>
        )}
      </AdminForm>
    </div>
  );
}

export function StudentAccounts({
  students,
  courses,
  showCreateForm = true,
}: StudentAccountsProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.displayName.toLowerCase().includes(q) ||
        s.login.toLowerCase().includes(q) ||
        (s.schoolClass?.toLowerCase().includes(q) ?? false) ||
        s.enrollments.some((e) => e.courseTitle.toLowerCase().includes(q)),
    );
  }, [students, query]);

  return (
    <section className="admin-section admin-section--wide" aria-labelledby="students-h">
      <h2 id="students-h" className="admin-section-title">
        {showCreateForm ? "Ученики" : "Список учеников"}
      </h2>
      {showCreateForm ? (
        <>
          <p className="admin-note">
            Аккаунты создаёт только учитель. Передайте ученику логин и временный
            пароль — самостоятельной регистрации нет. Пароль — не короче 4
            символов.
          </p>
          <AdminForm action={createStudentAction} submitLabel="Создать ученика">
            <div className="admin-form-grid">
              <div className="field">
                <label htmlFor="stu-login">Логин</label>
                <input
                  id="stu-login"
                  name="login"
                  autoComplete="off"
                  required
                  placeholder="anna.ivanova"
                />
              </div>
              <div className="field">
                <label htmlFor="stu-password">Временный пароль</label>
                <input
                  id="stu-password"
                  name="tempPassword"
                  type="text"
                  autoComplete="new-password"
                  minLength={4}
                  placeholder="не короче 4 символов; пусто — сгенерируем"
                />
              </div>
              <div className="field">
                <label htmlFor="stu-name">ФИО / имя</label>
                <input id="stu-name" name="displayName" required />
              </div>
              <div className="field">
                <label htmlFor="stu-age">Возраст</label>
                <input
                  id="stu-age"
                  name="age"
                  type="number"
                  min={5}
                  max={25}
                  inputMode="numeric"
                />
              </div>
              <div className="field">
                <label htmlFor="stu-class">Класс</label>
                <input
                  id="stu-class"
                  name="schoolClass"
                  placeholder="7А"
                  maxLength={16}
                />
              </div>
            </div>
          </AdminForm>
        </>
      ) : (
        <p className="admin-note">
          Запись на курс можно снять здесь или во вкладке «Курсы» — домашние
          задания и сдачи при этом сохраняются.
        </p>
      )}

      <BulkCourseEnroll students={students} courses={courses} />

      <div className="field student-search">
        <label htmlFor="stu-search">Поиск по имени, логину или курсу</label>
        <input
          id="stu-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Начните вводить…"
        />
      </div>

      {filtered.length === 0 ? (
        <p className="admin-note">
          {students.length === 0
            ? "Пока нет учеников — создайте первого выше."
            : "Никого не нашли по этому запросу."}
        </p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Ученик</th>
                <th scope="col">Логин</th>
                <th scope="col">Возраст</th>
                <th scope="col">Класс</th>
                <th scope="col">Курсы</th>
                <th scope="col">Действия</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((student) => {
                const enrolledIds = new Set(
                  student.enrollments.map((e) => e.courseId),
                );
                const availableCourses = courses.filter(
                  (c) => !enrolledIds.has(c.id),
                );
                return (
                  <tr key={student.id}>
                    <td>
                      <span className="admin-table-strong">
                        {student.displayName}
                      </span>
                    </td>
                    <td>
                      <code className="admin-mono">{student.login}</code>
                    </td>
                    <td>{student.age != null ? student.age : "—"}</td>
                    <td>{student.schoolClass ?? "—"}</td>
                    <td>
                      {student.enrollments.length === 0 ? (
                        <span className="admin-meta">нет курсов</span>
                      ) : (
                        <ul className="admin-enroll-chips">
                          {student.enrollments.map((en) => (
                            <li key={en.id} className="admin-enroll-chip">
                              <span>{en.courseTitle}</span>
                              <AdminForm
                                action={unenrollStudentAction}
                                submitLabel="×"
                                danger
                                confirmMessage={`Снять «${student.displayName}» с «${en.courseTitle}»? ДЗ и сдачи сохранятся.`}
                                className="admin-form admin-form--chip"
                              >
                                <input
                                  type="hidden"
                                  name="enrollmentId"
                                  value={en.id}
                                />
                              </AdminForm>
                            </li>
                          ))}
                        </ul>
                      )}
                      {availableCourses.length > 0 ? (
                        <AdminForm
                          action={enrollStudentAction}
                          submitLabel="Записать"
                          className="admin-form admin-form--enroll"
                        >
                          <input
                            type="hidden"
                            name="studentId"
                            value={student.id}
                          />
                          <select
                            name="courseId"
                            required
                            defaultValue=""
                            aria-label={`Курс для ${student.displayName}`}
                          >
                            <option value="" disabled>
                              Курс…
                            </option>
                            {availableCourses.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.title}
                              </option>
                            ))}
                          </select>
                        </AdminForm>
                      ) : null}
                    </td>
                    <td>
                      <details className="admin-row-details">
                        <summary>Изменить</summary>
                        <AdminForm
                          action={updateStudentAction}
                          submitLabel="Сохранить"
                          className="admin-form admin-form--inline"
                        >
                          <input type="hidden" name="id" value={student.id} />
                          <div className="admin-form-grid">
                            <div className="field">
                              <label htmlFor={`sn-${student.id}`}>
                                ФИО / имя
                              </label>
                              <input
                                id={`sn-${student.id}`}
                                name="displayName"
                                defaultValue={student.displayName}
                                required
                              />
                            </div>
                            <div className="field">
                              <label htmlFor={`sa-${student.id}`}>
                                Возраст
                              </label>
                              <input
                                id={`sa-${student.id}`}
                                name="age"
                                type="number"
                                min={5}
                                max={25}
                                defaultValue={student.age ?? ""}
                              />
                            </div>
                            <div className="field">
                              <label htmlFor={`sc-${student.id}`}>Класс</label>
                              <input
                                id={`sc-${student.id}`}
                                name="schoolClass"
                                defaultValue={student.schoolClass ?? ""}
                                maxLength={16}
                                placeholder="7А"
                              />
                            </div>
                          </div>
                        </AdminForm>
                        <AdminForm
                          action={resetStudentPasswordAction}
                          submitLabel="Сбросить пароль"
                          danger
                          confirmMessage={`Сбросить пароль для «${student.displayName}»?`}
                          className="admin-form admin-form--inline"
                        >
                          <input type="hidden" name="id" value={student.id} />
                          <div className="field">
                            <label htmlFor={`sp-${student.id}`}>
                              Новый временный пароль
                            </label>
                            <input
                              id={`sp-${student.id}`}
                              name="tempPassword"
                              type="text"
                              autoComplete="new-password"
                              minLength={4}
                              placeholder="не короче 4 символов; пусто — сгенерируем"
                            />
                            <p className="admin-note">
                              Не короче 4 символов. Пустое поле — сгенерируем.
                            </p>
                          </div>
                        </AdminForm>
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
