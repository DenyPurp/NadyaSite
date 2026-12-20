import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import {
  completeChestAssignmentAction,
  createChestAssignmentAction,
  createCourseAction,
  createGoalAction,
  createHomeworkAction,
  createLessonAction,
  createMaterialAction,
  createStudentAction,
  deleteChestAssignmentAction,
  deleteCourseAction,
  deleteGoalAction,
  deleteHomeworkAction,
  deleteLessonAction,
  deleteMaterialAction,
  enrollStudentAction,
  reopenChestAssignmentAction,
  unenrollStudentAction,
  updateCourseAction,
  updateHomeworkAction,
  updateLessonAction,
  updateMaterialAction,
} from "@/app/actions/admin";
import { auth } from "@/auth";
import { AdminCollapse } from "@/components/admin-collapse";
import { AdminForm } from "@/components/admin-form";
import {
  AdminFilteredListLabel,
  AdminStudentFilterBar,
  AdminStudentFilterProvider,
  AdminStudentFilterStatus,
  AdminStudentScopedList,
} from "@/components/admin-student-filter";
import { AdminTabs } from "@/components/admin-tabs";
import {
  AdminChestAssignCollapse,
  AdminChestStudentPicker,
  AdminFocusDetails,
  AdminHomeworkFilterStatus,
  AdminHomeworkListLabel,
  AdminHomeworkScopedList,
  AdminHomeworkStatusBar,
  AdminReportJumpLink,
  AdminReportNavProvider,
} from "@/components/admin-report-nav";
import { FileDropzone } from "@/components/file-dropzone";
import { GoalProgressControl } from "@/components/goal-progress-control";
import { LessonAssignFields } from "@/components/lesson-assign-fields";
import { SiteNav } from "@/components/site-nav";
import { StudentAccounts } from "@/components/student-accounts";
import { StudentMultiPicker } from "@/components/student-multi-picker";
import {
  getChestMissingReminders,
  listChestIssuesForAdmin,
} from "@/lib/chest";
import {
  lessonDateKey,
  moscowTodayKey,
  upcomingChestOpenOptions,
} from "@/lib/moscow-time";
import { prisma } from "@/lib/prisma";
import { resolveHomeworkAttachment, uploadFileLabel } from "@/lib/uploads";

function CourseEnrollBlock({
  courseId,
  students,
}: {
  courseId: string;
  students: {
    id: string;
    login: string;
    displayName: string;
    schoolClass: string | null;
  }[];
}) {
  if (students.length === 0) {
    return (
      <p className="admin-meta">Все ученики уже записаны на этот курс.</p>
    );
  }

  return (
    <AdminForm
      action={enrollStudentAction}
      submitLabel="Записать"
      className="admin-form admin-form--inline"
    >
      <input type="hidden" name="courseId" value={courseId} />
      <StudentMultiPicker
        idPrefix={`enroll-${courseId}`}
        students={students}
        legend="Кого записать"
      />
    </AdminForm>
  );
}

async function AdminBody() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  if (session.user.role !== Role.TEACHER) {
    redirect("/");
  }

  const todayKey = moscowTodayKey();
  const [
    courses,
    students,
    materials,
    lessons,
    homeworks,
    goals,
    enrollmentCount,
    chestIssues,
    chestReminders,
  ] = await Promise.all([
    prisma.course.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        enrollments: {
          include: {
            student: {
              select: {
                id: true,
                displayName: true,
                login: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
        _count: { select: { materials: true } },
      },
    }),
    prisma.user.findMany({
      where: { role: Role.STUDENT },
      orderBy: { displayName: "asc" },
      select: {
        id: true,
        login: true,
        displayName: true,
        age: true,
        schoolClass: true,
        enrollments: {
          select: {
            id: true,
            courseId: true,
            course: { select: { title: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    prisma.material.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        course: { select: { title: true } },
        lesson: {
          select: {
            id: true,
            topic: true,
            date: true,
            student: { select: { id: true, displayName: true, login: true } },
          },
        },
      },
    }),
    prisma.lesson.findMany({
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: {
        student: { select: { id: true, displayName: true, login: true } },
        course: { select: { id: true, title: true } },
      },
    }),
    prisma.homework.findMany({
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: {
        student: { select: { id: true, displayName: true, login: true } },
        submissions: {
          orderBy: { submittedAt: "asc" },
          select: {
            id: true,
            fileUrl: true,
            fileName: true,
            submittedAt: true,
          },
        },
      },
    }),
    prisma.goal.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        student: { select: { id: true, displayName: true, login: true } },
      },
    }),
    prisma.enrollment.count(),
    listChestIssuesForAdmin(),
    getChestMissingReminders(todayKey),
  ]);

  const chestOpenOptions = upcomingChestOpenOptions(todayKey);

  const studentRows = students.map((s) => ({
    id: s.id,
    login: s.login,
    displayName: s.displayName,
    age: s.age,
    schoolClass: s.schoolClass,
    enrollments: s.enrollments.map((e) => ({
      id: e.id,
      courseId: e.courseId,
      courseTitle: e.course.title,
    })),
  }));

  const courseOptions = courses.map((c) => ({ id: c.id, title: c.title }));

  const pickStudents = students.map((s) => ({
    id: s.id,
    login: s.login,
    displayName: s.displayName,
    schoolClass: s.schoolClass,
  }));

  const lessonPickStudents = students.map((s) => ({
    id: s.id,
    login: s.login,
    displayName: s.displayName,
    schoolClass: s.schoolClass,
    enrolledCourseIds: s.enrollments.map((e) => e.courseId),
  }));

  const courseStudentIds = new Map(
    courses.map((course) => [
      course.id,
      course.enrollments.map((enrollment) => enrollment.student.id),
    ]),
  );

  function materialStudentIds(mat: (typeof materials)[number]): string[] {
    if (mat.lesson) return [mat.lesson.student.id];
    if (mat.courseId) return courseStudentIds.get(mat.courseId) ?? [];
    return [];
  }

  const lessonRowStudentIds = lessons.map((lesson) => [lesson.student.id]);
  const goalRowStudentIds = goals.map((goal) => [goal.student.id]);
  const materialRowStudentIds = materials.map((mat) => materialStudentIds(mat));
  const chestRowStudentIds = chestIssues.map((issue) => [issue.studentId]);
  const homeworkMeta = homeworks.map((hw) => ({
    studentIds: [hw.student.id],
    submitted: hw.submissions.length > 0,
  }));

  const hwDone = homeworks.filter((hw) => hw.submissions.length > 0).length;
  const hwOpen = homeworks.length - hwDone;
  const hwCompletionPct =
    homeworks.length === 0
      ? 0
      : Math.round((hwDone / homeworks.length) * 100);

  const homePanel = (
    <>
      {chestReminders.length > 0 ? (
        <section
          className="admin-section admin-section--wide admin-chest-reminder"
          aria-labelledby="chest-remind-h"
        >
          <h2 id="chest-remind-h" className="admin-section-title">
            Напоминание: выдача 10 / 20
          </h2>
          <p className="admin-note">
            До открытия {chestReminders[0]!.openLabel} нет фото у{" "}
            {chestReminders.length}{" "}
            {chestReminders.length === 1 ? "ученика" : "учеников"}.{" "}
            <AdminReportJumpLink
              className="admin-inline-jump"
              jump={{
                tab: "homework",
                studentId: "",
                focus: "chest",
                chestStudentId: null,
              }}
            >
              Открыть сундук 10 / 20
            </AdminReportJumpLink>
            .
          </p>
          <ul className="admin-chest-reminder-list">
            {chestReminders.map((r) => (
              <li key={r.studentId}>
                <AdminReportJumpLink
                  className="admin-inline-jump"
                  jump={{
                    tab: "homework",
                    studentId: r.studentId,
                    focus: "chest",
                    chestStudentId: r.studentId,
                  }}
                  aria-label={`Открыть сундук для ${r.studentName} (${r.studentLogin})`}
                >
                  {r.studentName} ({r.studentLogin})
                </AdminReportJumpLink>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section
        className="admin-section admin-section--wide"
        aria-labelledby="stats-h"
      >
        <h2 id="stats-h" className="admin-section-title">
          Отчёт и статистика
        </h2>
        <p className="admin-note">
          Сводка по текущим данным кабинета Cozy English with Nadya.
        </p>
        <dl className="admin-stats">
          <div className="admin-stat">
            <AdminReportJumpLink
              className="admin-stat-link"
              jump={{ tab: "students", studentId: "" }}
              aria-label={`Ученики: ${students.length}. Открыть список учеников`}
            >
              <dt>Ученики</dt>
              <dd>{students.length}</dd>
            </AdminReportJumpLink>
          </div>
          <div className="admin-stat">
            <AdminReportJumpLink
              className="admin-stat-link"
              jump={{ tab: "courses", studentId: "", focus: "courses" }}
              aria-label={`Курсы: ${courses.length}. Открыть список курсов`}
            >
              <dt>Курсы</dt>
              <dd>{courses.length}</dd>
            </AdminReportJumpLink>
          </div>
          <div className="admin-stat">
            <AdminReportJumpLink
              className="admin-stat-link"
              jump={{ tab: "courses", studentId: "", focus: "courses" }}
              aria-label={`Записи на курсы: ${enrollmentCount}. Открыть записи на курсы`}
            >
              <dt>Записи на курсы</dt>
              <dd>{enrollmentCount}</dd>
            </AdminReportJumpLink>
          </div>
          <div className="admin-stat">
            <AdminReportJumpLink
              className="admin-stat-link"
              jump={{ tab: "courses", studentId: "", focus: "materials" }}
              aria-label={`Материалы: ${materials.length}. Открыть список материалов`}
            >
              <dt>Материалы</dt>
              <dd>{materials.length}</dd>
            </AdminReportJumpLink>
          </div>
          <div className="admin-stat">
            <AdminReportJumpLink
              className="admin-stat-link"
              jump={{ tab: "lessons", studentId: "", focus: "lessons" }}
              aria-label={`Уроки: ${lessons.length}. Открыть архив уроков`}
            >
              <dt>Уроки</dt>
              <dd>{lessons.length}</dd>
            </AdminReportJumpLink>
          </div>
          <div className="admin-stat">
            <AdminReportJumpLink
              className="admin-stat-link"
              jump={{
                tab: "homework",
                studentId: "",
                homeworkStatus: "open",
                focus: "homework",
              }}
              aria-label={`ДЗ открыто: ${hwOpen}. Открыть список открытых домашних заданий`}
            >
              <dt>ДЗ открыто</dt>
              <dd>{hwOpen}</dd>
            </AdminReportJumpLink>
          </div>
          <div className="admin-stat">
            <AdminReportJumpLink
              className="admin-stat-link"
              jump={{
                tab: "homework",
                studentId: "",
                homeworkStatus: "done",
                focus: "homework",
              }}
              aria-label={`ДЗ сдано: ${hwDone}. Открыть список сданных домашних заданий`}
            >
              <dt>ДЗ сдано</dt>
              <dd>{hwDone}</dd>
            </AdminReportJumpLink>
          </div>
          <div className="admin-stat">
            <AdminReportJumpLink
              className="admin-stat-link"
              jump={{
                tab: "homework",
                studentId: "",
                focus: "chest",
                chestStudentId: null,
              }}
              aria-label={`Без фото 10/20: ${chestReminders.length}. Открыть сундук 10/20`}
            >
              <dt>Без фото 10/20</dt>
              <dd>{chestReminders.length}</dd>
            </AdminReportJumpLink>
          </div>
          <div className="admin-stat">
            <AdminReportJumpLink
              className="admin-stat-link"
              jump={{ tab: "goals", studentId: "", focus: "goals" }}
              aria-label={`Цели: ${goals.length}. Открыть список целей`}
            >
              <dt>Цели</dt>
              <dd>{goals.length}</dd>
            </AdminReportJumpLink>
          </div>
          <div className="admin-stat admin-stat--wide">
            <AdminReportJumpLink
              className="admin-stat-link"
              jump={{
                tab: "homework",
                studentId: "",
                homeworkStatus: "all",
                focus: "homework",
              }}
              aria-label={`Выполнение ДЗ: ${hwCompletionPct}%. Открыть список домашних заданий`}
            >
              <dt>Выполнение ДЗ (по вложениям)</dt>
              <dd>
                <div
                  className="admin-stat-bar"
                  role="progressbar"
                  aria-valuenow={hwCompletionPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Доля сданных домашних заданий"
                >
                  <span
                    className="admin-stat-bar-fill"
                    style={{ width: `${hwCompletionPct}%` }}
                  />
                </div>
                <span className="admin-stat-bar-label">{hwCompletionPct}%</span>
              </dd>
            </AdminReportJumpLink>
          </div>
        </dl>
      </section>
    </>
  );

  const studentsPanel = (
    <>
      <section
        className="admin-section admin-section--wide admin-section--compact"
        aria-labelledby="create-stu-h"
      >
        <h2 id="create-stu-h" className="admin-section-title">
          Ученики
        </h2>
        <AdminCollapse summary="Добавить ученика">
          <p className="admin-note">
            Аккаунты создаёт только учитель. Самостоятельной регистрации нет.
            Временный пароль — не короче 4 символов.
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
        </AdminCollapse>
      </section>
      <StudentAccounts
        students={studentRows}
        courses={courseOptions}
        showCreateForm={false}
      />
    </>
  );

  const coursesPanel = (
    <div className="admin-grid">
      <section
        id="admin-focus-courses"
        className="admin-section admin-section--compact"
        aria-labelledby="courses-h"
      >
        <h2 id="courses-h" className="admin-section-title">
          Курсы
        </h2>
        <AdminCollapse summary="Добавить курс">
          <AdminForm action={createCourseAction} submitLabel="Создать курс">
            <div className="field">
              <label htmlFor="course-title">Название</label>
              <input id="course-title" name="title" required />
            </div>
            <div className="field">
              <label htmlFor="course-desc">Описание</label>
              <textarea id="course-desc" name="description" rows={2} />
            </div>
          </AdminForm>
        </AdminCollapse>

        <ul className="admin-list admin-list--dense">
          {courses.map((course) => (
            <li key={course.id} className="admin-list-item admin-list-item--row">
              <div className="admin-row-head">
                <p className="admin-item-title">{course.title}</p>
                <p className="admin-meta">
                  Материалов: {course._count.materials} · Записано:{" "}
                  {course.enrollments.length}
                </p>
              </div>
              <details className="admin-row-details">
                <summary>Изменить</summary>
                <AdminForm
                  action={updateCourseAction}
                  submitLabel="Обновить"
                  className="admin-form admin-form--inline"
                >
                  <input type="hidden" name="id" value={course.id} />
                  <div className="field">
                    <label htmlFor={`ct-${course.id}`}>Название</label>
                    <input
                      id={`ct-${course.id}`}
                      name="title"
                      defaultValue={course.title}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`cd-${course.id}`}>Описание</label>
                    <textarea
                      id={`cd-${course.id}`}
                      name="description"
                      rows={2}
                      defaultValue={course.description ?? ""}
                    />
                  </div>
                </AdminForm>

                {course.enrollments.length > 0 ? (
                  <ul className="admin-enroll-list">
                    {course.enrollments.map((en) => (
                      <li key={en.id} className="admin-enroll-row">
                        <span>
                          {en.student.displayName}{" "}
                          <span className="admin-meta">
                            ({en.student.login})
                          </span>
                        </span>
                        <AdminForm
                          action={unenrollStudentAction}
                          submitLabel="Снять"
                          danger
                          confirmMessage={`Снять «${en.student.displayName}» с «${course.title}»? ДЗ и сдачи сохранятся.`}
                          className="admin-form admin-form--row"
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
                ) : (
                  <p className="admin-meta">Пока никто не записан.</p>
                )}

                {students.length > 0 ? (
                  <CourseEnrollBlock
                    courseId={course.id}
                    students={pickStudents.filter(
                      (s) =>
                        !course.enrollments.some((e) => e.student.id === s.id),
                    )}
                  />
                ) : null}

                <div className="admin-item-actions">
                  <AdminForm
                    action={deleteCourseAction}
                    submitLabel="Удалить курс"
                    danger
                    confirmMessage={`Удалить курс «${course.title}»? Материалы, уроки и записи на курс удалятся. Домашние задания учеников сохранятся.`}
                    className="admin-form admin-form--row"
                  >
                    <input type="hidden" name="id" value={course.id} />
                  </AdminForm>
                </div>
              </details>
            </li>
          ))}
        </ul>

        <p className="admin-note">
          Снятие с курса или удаление курса не трогает домашние задания и
          сдачи — они привязаны к ученику, а не к записи на курс.
        </p>
      </section>

      <section
        id="admin-focus-materials"
        className="admin-section admin-section--compact"
        aria-labelledby="materials-h"
      >
        <h2 id="materials-h" className="admin-section-title">
          Теоретические материалы
        </h2>
        <AdminCollapse summary="Добавить материал">
          <p className="admin-note">
            Материал всегда к курсу. Урок — по желанию: тогда его видит только
            ученик этого урока. Без урока материал открыт всем записанным на
            курс.
          </p>
          <AdminForm
            action={createMaterialAction}
            submitLabel="Добавить материал"
          >
            <div className="field">
              <label htmlFor="mat-course">Курс</label>
              <select id="mat-course" name="courseId" required defaultValue="">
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
            <div className="field">
              <label htmlFor="mat-lesson">Урок (необязательно)</label>
              <select id="mat-lesson" name="lessonId" defaultValue="">
                <option value="">Только к курсу</option>
                {lessons.map((lesson) => {
                  const day = lessonDateKey(lesson.date);
                  return (
                    <option key={lesson.id} value={lesson.id}>
                      {day} · {lesson.student.displayName} (
                      {lesson.student.login}) · {lesson.topic} (
                      {lesson.course.title})
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="field">
              <label htmlFor="mat-title">Название</label>
              <input id="mat-title" name="title" required />
            </div>
            <div className="field">
              <label htmlFor="mat-type">Тип</label>
              <select id="mat-type" name="type" defaultValue="TEXT">
                <option value="TEXT">Текст</option>
                <option value="LINK">Ссылка</option>
                <option value="FILE">Файл</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="mat-content">Содержание</label>
              <textarea id="mat-content" name="content" rows={3} />
            </div>
            <FileDropzone
              label="Файл материала (перетащите или выберите)"
              purpose="material"
            />
            <div className="field">
              <label htmlFor="mat-url">Или URL файла / ссылки</label>
              <input id="mat-url" name="linkUrl" type="url" />
            </div>
          </AdminForm>
        </AdminCollapse>

        <AdminStudentFilterBar
          id="materials-student-filter"
          hint="Материал урока относится к ученику этого урока. Материал курса виден записанным на курс — фильтр оставляет и его."
        />
        <AdminStudentFilterStatus
          total={materials.length}
          rowStudentIds={materialRowStudentIds}
        />
        <AdminStudentScopedList
          className="admin-list admin-list--dense"
          emptyAll={
            <p className="admin-note">Пока нет материалов — добавьте первый выше.</p>
          }
          emptyFiltered="У этого ученика пока нет материалов."
          items={materials.map((mat) => ({
            id: mat.id,
            studentIds: materialStudentIds(mat),
            node: (
              <li
                key={mat.id}
                className="admin-list-item admin-list-item--row"
              >
                <p className="admin-item-title">
                  {mat.title}
                  <span className="admin-meta">
                    {" "}
                    · {mat.type} · {mat.course?.title ?? "без курса"}
                    {mat.lesson
                      ? ` · урок ${lessonDateKey(mat.lesson.date)} · ${mat.lesson.student.displayName} (${mat.lesson.student.login})`
                      : " · для всех записанных на курс"}
                  </span>
                </p>
                {mat.content ? (
                  <p className="admin-item-body">{mat.content}</p>
                ) : null}
                {mat.fileUrl ? (
                  <p className="admin-meta">
                    Файл:{" "}
                    <a href={mat.fileUrl} target="_blank" rel="noreferrer">
                      {mat.fileUrl.split("/").pop()}
                    </a>
                  </p>
                ) : null}
                <details className="admin-row-details">
                  <summary>Изменить</summary>
                  <AdminForm
                    action={updateMaterialAction}
                    submitLabel="Сохранить"
                    className="admin-form admin-form--inline"
                  >
                    <input type="hidden" name="id" value={mat.id} />
                    <div className="field">
                      <label htmlFor={`mat-edit-course-${mat.id}`}>Курс</label>
                      <select
                        id={`mat-edit-course-${mat.id}`}
                        name="courseId"
                        required
                        defaultValue={mat.courseId ?? ""}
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
                    <div className="field">
                      <label htmlFor={`mat-edit-lesson-${mat.id}`}>
                        Урок (необязательно)
                      </label>
                      <select
                        id={`mat-edit-lesson-${mat.id}`}
                        name="lessonId"
                        defaultValue={mat.lessonId ?? ""}
                      >
                        <option value="">Только к курсу</option>
                        {lessons.map((lesson) => {
                          const day = lessonDateKey(lesson.date);
                          return (
                            <option key={lesson.id} value={lesson.id}>
                              {day} · {lesson.student.displayName} (
                              {lesson.student.login}) · {lesson.topic} (
                              {lesson.course.title})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor={`mat-edit-title-${mat.id}`}>Название</label>
                      <input
                        id={`mat-edit-title-${mat.id}`}
                        name="title"
                        required
                        defaultValue={mat.title}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`mat-edit-type-${mat.id}`}>Тип</label>
                      <select
                        id={`mat-edit-type-${mat.id}`}
                        name="type"
                        defaultValue={mat.type}
                      >
                        <option value="TEXT">Текст</option>
                        <option value="LINK">Ссылка</option>
                        <option value="FILE">Файл</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor={`mat-edit-content-${mat.id}`}>
                        Содержание
                      </label>
                      <textarea
                        id={`mat-edit-content-${mat.id}`}
                        name="content"
                        rows={3}
                        defaultValue={mat.content ?? ""}
                      />
                    </div>
                    <FileDropzone
                      label="Файл материала (перетащите или выберите)"
                      name={`matEditFile-${mat.id}`}
                      purpose="material"
                      currentFileLabel={
                        mat.type === "FILE" && mat.fileUrl
                          ? uploadFileLabel(mat.fileUrl)
                          : undefined
                      }
                    />
                    <div className="field">
                      <label htmlFor={`mat-edit-url-${mat.id}`}>
                        Или URL файла / ссылки
                      </label>
                      <input
                        id={`mat-edit-url-${mat.id}`}
                        name="linkUrl"
                        type="url"
                        defaultValue={
                          mat.type === "LINK" ? (mat.fileUrl ?? "") : ""
                        }
                      />
                    </div>
                  </AdminForm>
                  <AdminForm
                    action={deleteMaterialAction}
                    submitLabel="Удалить"
                    danger
                    confirmMessage={`Удалить материал «${mat.title}»?`}
                    className="admin-form admin-form--row"
                  >
                    <input type="hidden" name="id" value={mat.id} />
                  </AdminForm>
                </details>
              </li>
            ),
          }))}
        />
      </section>
    </div>
  );

  const lessonsPanel = (
    <div className="admin-stack">
      <section
        className="admin-section admin-section--wide admin-section--compact"
        aria-labelledby="lessons-add-h"
      >
        <h2 id="lessons-add-h" className="admin-section-title">
          Уроки
        </h2>
        <p className="admin-note">
          Тема и конспект появляются в календаре ученика (Europe/Moscow). Ученик
          видит только свои уроки.
        </p>
        <AdminCollapse summary="Добавить урок">
          <p className="admin-note">
            Дата дня (без времени) — как в календаре. Каждый выбранный ученик
            должен быть записан на курс. Один урок можно сразу поставить
            нескольким.
          </p>
          <AdminForm action={createLessonAction} submitLabel="Создать урок">
            <LessonAssignFields
              students={lessonPickStudents}
              courses={courseOptions}
            />
            <div className="field">
              <label htmlFor="lesson-date">Дата</label>
              <input id="lesson-date" name="date" type="date" required />
            </div>
            <div className="field">
              <label htmlFor="lesson-topic">Тема</label>
              <input
                id="lesson-topic"
                name="topic"
                required
                maxLength={200}
                placeholder="Present Perfect: already / yet"
              />
            </div>
            <div className="field">
              <label htmlFor="lesson-notes">Конспект / summary</label>
              <textarea
                id="lesson-notes"
                name="notes"
                rows={4}
                placeholder="Что разобрали на занятии — увидит ученик в календаре."
              />
            </div>
          </AdminForm>
        </AdminCollapse>
      </section>

      <section
        id="admin-focus-lessons"
        className="admin-section admin-section--wide admin-section--compact"
        aria-labelledby="lessons-list-h"
      >
        <h2 id="lessons-list-h" className="admin-section-title">
          Архив уроков
        </h2>
        <AdminStudentFilterBar
          id="lessons-student-filter"
          hint="В списке имя и логин — так две Ксюши не сливаются в одну строку."
        />
        <AdminStudentFilterStatus
          total={lessons.length}
          rowStudentIds={lessonRowStudentIds}
        />
        <AdminStudentScopedList
          className="admin-list admin-list--hw admin-list--dense"
          emptyAll={
            <p className="admin-note">Пока нет уроков — создайте первый выше.</p>
          }
          emptyFiltered="У этого ученика пока нет уроков."
          items={lessons.map((lesson) => ({
            id: lesson.id,
            studentIds: [lesson.student.id],
            node: (
              <li
                key={lesson.id}
                className="admin-list-item admin-list-item--row"
              >
                <div className="admin-row-head">
                  <p className="admin-item-title">
                    {lessonDateKey(lesson.date)} · {lesson.topic}
                  </p>
                  <p className="admin-meta">
                    {lesson.student.displayName} ({lesson.student.login}) ·{" "}
                    {lesson.course.title}
                  </p>
                </div>
                <details className="admin-row-details">
                  <summary>Изменить</summary>
                  <AdminForm
                    action={updateLessonAction}
                    submitLabel="Сохранить"
                    className="admin-form admin-form--inline"
                  >
                    <input type="hidden" name="id" value={lesson.id} />
                    <div className="admin-form-grid">
                      <div className="field">
                        <label htmlFor={`ls-date-${lesson.id}`}>Дата</label>
                        <input
                          id={`ls-date-${lesson.id}`}
                          name="date"
                          type="date"
                          required
                          defaultValue={lessonDateKey(lesson.date)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`ls-stu-${lesson.id}`}>Ученик</label>
                        <select
                          id={`ls-stu-${lesson.id}`}
                          name="studentId"
                          required
                          defaultValue={lesson.student.id}
                        >
                          {students.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.displayName} ({s.login})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor={`ls-course-${lesson.id}`}>Курс</label>
                        <select
                          id={`ls-course-${lesson.id}`}
                          name="courseId"
                          required
                          defaultValue={lesson.course.id}
                        >
                          {courses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor={`ls-topic-${lesson.id}`}>Тема</label>
                      <input
                        id={`ls-topic-${lesson.id}`}
                        name="topic"
                        required
                        defaultValue={lesson.topic}
                        maxLength={200}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`ls-notes-${lesson.id}`}>
                        Конспект / summary
                      </label>
                      <textarea
                        id={`ls-notes-${lesson.id}`}
                        name="notes"
                        rows={3}
                        defaultValue={lesson.notes ?? ""}
                      />
                    </div>
                  </AdminForm>
                  <AdminForm
                    action={deleteLessonAction}
                    submitLabel="Удалить урок"
                    danger
                    confirmMessage={`Удалить урок «${lesson.topic}»? Он пропадёт из календаря ученика.`}
                    className="admin-form admin-form--row"
                  >
                    <input type="hidden" name="id" value={lesson.id} />
                  </AdminForm>
                </details>
              </li>
            ),
          }))}
        />
      </section>
    </div>
  );

  const homeworkPanel = (
    <div className="admin-hw-layout">
      <div className="admin-hw-main">
        <AdminStudentFilterBar
          id="homework-student-filter"
          hint="Фильтр действует на выдачи 10 / 20 и на назначенные ДЗ. Имя и логин стоят в каждой строке."
        />
        {chestReminders.length > 0 ? (
          <section
            className="admin-section admin-section--wide admin-chest-reminder"
            aria-labelledby="hw-chest-remind-h"
          >
            <h2 id="hw-chest-remind-h" className="admin-section-title">
              Нет фото к ближайшему 10 / 20
            </h2>
            <p className="admin-note">
              Открытие {chestReminders[0]!.openLabel}. Загрузите фото ниже —
              ученик увидит его только в день открытия.
            </p>
            <ul className="admin-chest-reminder-list">
              {chestReminders.map((r) => (
                <li key={r.studentId}>
                  <AdminReportJumpLink
                    className="admin-inline-jump"
                    jump={{
                      tab: "homework",
                      studentId: r.studentId,
                      focus: "chest",
                      chestStudentId: r.studentId,
                    }}
                    aria-label={`Открыть сундук для ${r.studentName} (${r.studentLogin})`}
                  >
                    {r.studentName} ({r.studentLogin})
                  </AdminReportJumpLink>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section
          className="admin-section admin-section--wide admin-section--compact"
          aria-labelledby="chest-list-h"
        >
          <AdminFocusDetails
            focusId="chest"
            className="admin-accordion"
            summaryId="chest-list-h"
            summary={
              <AdminFilteredListLabel
                prefix="Выдачи 10 / 20"
                total={chestIssues.length}
                rowStudentIds={chestRowStudentIds}
              />
            }
          >
            <div className="admin-accordion-body">
              <AdminStudentFilterStatus
                total={chestIssues.length}
                rowStudentIds={chestRowStudentIds}
              />
              <AdminStudentScopedList
                className="admin-list admin-list--hw admin-list--dense"
                emptyAll={
                  <p className="admin-note">
                    Пока нет выдач. Добавьте фото справа — дату 10 или 20.
                  </p>
                }
                emptyFiltered="У этого ученика пока нет выдач 10 / 20."
                items={chestIssues.map((issue) => ({
                  id: issue.id,
                  studentIds: [issue.studentId],
                  node: (
                    <li
                      key={issue.id}
                      className="admin-list-item admin-list-item--row"
                    >
                      <p className="admin-item-title">
                        {issue.issueDayKey} · сундук
                      </p>
                      <p className="admin-meta">
                        {issue.studentName} ({issue.studentLogin})
                        {issue.completedAt ? " · выполнено" : " · ожидает"}
                      </p>
                      <p className="admin-meta">
                        <a
                          href={issue.photoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="admin-hw-file-link"
                        >
                          Фото задания
                        </a>
                      </p>
                      <div className="admin-chest-actions">
                        {issue.completedAt ? (
                          <AdminForm
                            action={reopenChestAssignmentAction}
                            submitLabel="Снять отметку"
                            className="admin-form admin-form--row"
                          >
                            <input type="hidden" name="id" value={issue.id} />
                          </AdminForm>
                        ) : (
                          <AdminForm
                            action={completeChestAssignmentAction}
                            submitLabel="Отметить выполненным"
                            className="admin-form admin-form--row"
                          >
                            <input type="hidden" name="id" value={issue.id} />
                          </AdminForm>
                        )}
                        <AdminForm
                          action={deleteChestAssignmentAction}
                          submitLabel="Удалить выдачу"
                          danger
                          confirmMessage={`Удалить выдачу на ${issue.issueDayKey}?`}
                          className="admin-form admin-form--row"
                        >
                          <input type="hidden" name="id" value={issue.id} />
                        </AdminForm>
                      </div>
                    </li>
                  ),
                }))}
              />
            </div>
          </AdminFocusDetails>
        </section>

        <section
          id="admin-focus-homework"
          className="admin-section admin-section--wide admin-section--compact"
          aria-labelledby="hw-list-h"
        >
          <AdminFocusDetails
            focusId="homework"
            className="admin-accordion"
            summaryId="hw-list-h"
            summary={
              <AdminHomeworkListLabel
                prefix="Назначенные ДЗ"
                items={homeworkMeta}
              />
            }
          >
            <div className="admin-accordion-body">
              <AdminHomeworkStatusBar />
              <AdminHomeworkFilterStatus items={homeworkMeta} />
              <AdminHomeworkScopedList
                className="admin-list admin-list--hw admin-list--dense"
                emptyAll={
                  <p className="admin-note">Пока нет домашних заданий.</p>
                }
                emptyFiltered="У этого ученика пока нет домашних заданий."
                emptyStatus="В этом статусе домашних заданий нет."
                items={homeworks.map((hw) => {
                  const attachment = resolveHomeworkAttachment(
                    hw.description,
                    hw.fileUrl,
                  );
                  return {
                    id: hw.id,
                    studentIds: [hw.student.id],
                    submitted: hw.submissions.length > 0,
                    node: (
                      <li
                        key={hw.id}
                        className="admin-list-item admin-list-item--row"
                      >
                        <p className="admin-item-title">
                          {lessonDateKey(hw.date)} · {hw.title}
                        </p>
                        <p className="admin-meta">
                          {hw.student.displayName} ({hw.student.login})
                          {hw.submissions.length > 0 ? " · сдано" : " · открыто"}
                        </p>
                        {attachment.description ? (
                          <p className="admin-item-body">
                            {attachment.description}
                          </p>
                        ) : null}
                        {attachment.fileUrl ? (
                          <p className="admin-meta">
                            <a
                              href={attachment.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              download={uploadFileLabel(attachment.fileUrl)}
                              className="admin-hw-file-link"
                            >
                              Файл задания · {uploadFileLabel(attachment.fileUrl)}
                            </a>
                          </p>
                        ) : null}
                        {hw.submissions.length > 0 ? (
                          <div className="admin-hw-subs">
                            <p className="admin-meta">Ответ ученика:</p>
                            <ul className="admin-hw-files">
                              {hw.submissions.map((sub) => (
                                <li key={sub.id}>
                                  <a
                                    href={sub.fileUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    download={sub.fileName}
                                    className="admin-hw-file-link"
                                  >
                                    {sub.fileName}
                                  </a>
                                  <span className="admin-meta">
                                    {" "}
                                    ·{" "}
                                    {sub.submittedAt.toLocaleString("ru-RU", {
                                      day: "2-digit",
                                      month: "2-digit",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : (
                          <p className="admin-meta">Вложений пока нет.</p>
                        )}
                        <details className="admin-row-details">
                          <summary>Изменить</summary>
                          <AdminForm
                            action={updateHomeworkAction}
                            submitLabel="Сохранить"
                            className="admin-form admin-form--inline"
                          >
                            <input type="hidden" name="id" value={hw.id} />
                            <div className="admin-form-grid">
                              <div className="field">
                                <label htmlFor={`hw-edit-date-${hw.id}`}>
                                  Дата
                                </label>
                                <input
                                  id={`hw-edit-date-${hw.id}`}
                                  name="date"
                                  type="date"
                                  required
                                  defaultValue={lessonDateKey(hw.date)}
                                />
                              </div>
                              <div className="field">
                                <label htmlFor={`hw-edit-stu-${hw.id}`}>
                                  Ученик
                                </label>
                                <select
                                  id={`hw-edit-stu-${hw.id}`}
                                  name="studentId"
                                  required
                                  defaultValue={hw.student.id}
                                >
                                  {students.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.displayName} ({s.login})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <div className="field">
                              <label htmlFor={`hw-edit-title-${hw.id}`}>
                                Задание
                              </label>
                              <input
                                id={`hw-edit-title-${hw.id}`}
                                name="title"
                                required
                                defaultValue={hw.title}
                              />
                            </div>
                            <div className="field">
                              <label htmlFor={`hw-edit-desc-${hw.id}`}>
                                Комментарий
                              </label>
                              <textarea
                                id={`hw-edit-desc-${hw.id}`}
                                name="description"
                                rows={2}
                                defaultValue={attachment.description ?? ""}
                              />
                            </div>
                            <FileDropzone
                              label="Файл к заданию (необязательно)"
                              name={`hwEditFile-${hw.id}`}
                              purpose="homework"
                              currentFileLabel={
                                attachment.fileUrl
                                  ? uploadFileLabel(attachment.fileUrl)
                                  : undefined
                              }
                            />
                            <p className="admin-note">
                              Сдачи ученика сохраняются. Файл задания остаётся,
                              пока не загрузите новый.
                            </p>
                          </AdminForm>
                          <AdminForm
                            action={deleteHomeworkAction}
                            submitLabel="Удалить ДЗ"
                            danger
                            confirmMessage={`Удалить задание «${hw.title}»? Сдачи и файлы ученика тоже удалятся.`}
                            className="admin-form admin-form--row"
                          >
                            <input type="hidden" name="id" value={hw.id} />
                          </AdminForm>
                        </details>
                      </li>
                    ),
                  };
                })}
              />
            </div>
          </AdminFocusDetails>
        </section>
      </div>

      <aside className="admin-hw-side">
        <section
          id="admin-focus-chest"
          className="admin-section admin-section--compact"
          aria-labelledby="chest-add-h"
        >
          <h2 id="chest-add-h" className="admin-section-title">
            Сундук 10 / 20
          </h2>
          <AdminChestAssignCollapse>
            <p className="admin-note">
              Фото на календарный день 10 или 20 (Europe/Moscow). Ученик видит
              фото с дня открытия.
            </p>
            <AdminForm
              action={createChestAssignmentAction}
              submitLabel="Сохранить выдачу"
            >
              <AdminChestStudentPicker students={pickStudents} />
              <div className="field">
                <label htmlFor="chest-open">Дата открытия</label>
                <select
                  id="chest-open"
                  name="openDayKey"
                  required
                  defaultValue={chestOpenOptions[0]?.dayKey ?? ""}
                >
                  {chestOpenOptions.map((opt) => (
                    <option key={opt.dayKey} value={opt.dayKey}>
                      {opt.dayKey} — {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <FileDropzone
                label="Фото задания"
                name="chestPhoto"
                purpose="chest"
                accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
              />
            </AdminForm>
          </AdminChestAssignCollapse>
        </section>

        <section
          className="admin-section admin-section--compact"
          aria-labelledby="hw-add-h"
        >
          <h2 id="hw-add-h" className="admin-section-title">
            Домашние задания
          </h2>
          <AdminCollapse summary="Назначить ДЗ">
            <p className="admin-note">
              Обычные задания с датой для списка ученика (не сундук 10/20).
              Одно задание можно сразу выдать нескольким ученикам — каждый
              получит свою копию.
            </p>
            <AdminForm action={createHomeworkAction} submitLabel="Назначить ДЗ">
              <StudentMultiPicker
                idPrefix="hw"
                students={pickStudents}
                legend="Ученики"
              />
              <div className="field">
                <label htmlFor="hw-date">Дата</label>
                <input id="hw-date" name="date" type="date" required />
              </div>
              <div className="field">
                <label htmlFor="hw-title">Задание</label>
                <input id="hw-title" name="title" required />
              </div>
              <div className="field">
                <label htmlFor="hw-desc">Комментарий</label>
                <textarea id="hw-desc" name="description" rows={2} />
              </div>
              <FileDropzone
                label="Файл к заданию (необязательно)"
                name="hwFile"
                purpose="homework"
              />
            </AdminForm>
          </AdminCollapse>
        </section>
      </aside>
    </div>
  );

  const goalsPanel = (
    <div className="admin-goals-layout">
      <section
        id="admin-focus-goals"
        className="admin-section admin-section--wide admin-section--compact"
        aria-labelledby="goals-list-h"
      >
        <h2 id="goals-list-h" className="admin-section-title">
          Цели учеников
        </h2>
        <p className="admin-note">
          Ученик видит эти цели и процент на своём дашборде. Статус считается
          из прогресса: 0% — не начата, 1–99% — в процессе, 100% — достигнута.
        </p>
        <AdminStudentFilterBar
          id="goals-student-filter"
          hint="В списке имя и логин ученика, чтобы одинаковые имена не путались."
        />
        <AdminStudentFilterStatus
          total={goals.length}
          rowStudentIds={goalRowStudentIds}
        />
        <AdminStudentScopedList
          className="admin-list admin-list--goals admin-list--dense"
          emptyAll={
            <p className="admin-note">Пока нет целей — добавьте справа.</p>
          }
          emptyFiltered="У этого ученика пока нет целей."
          items={goals.map((goal) => ({
            id: goal.id,
            studentIds: [goal.student.id],
            node: (
              <li key={goal.id} className="admin-list-item admin-goal-item">
                <p className="admin-item-title">{goal.title}</p>
                <p className="admin-meta">
                  {goal.student.displayName} ({goal.student.login})
                </p>
                <GoalProgressControl
                  goalId={goal.id}
                  initialProgress={goal.progress}
                  trailing={
                    <AdminForm
                      action={deleteGoalAction}
                      submitLabel="Удалить"
                      danger
                      confirmMessage={`Удалить цель «${goal.title}»?`}
                      className="admin-form goal-admin-delete"
                    >
                      <input type="hidden" name="id" value={goal.id} />
                    </AdminForm>
                  }
                />
              </li>
            ),
          }))}
        />
      </section>

      <aside className="admin-goals-side">
        <section
          className="admin-section admin-section--compact"
          aria-labelledby="goals-add-h"
        >
          <h2 id="goals-add-h" className="admin-section-title">
            Новая цель
          </h2>
          <AdminCollapse summary="Добавить цель">
            <AdminForm action={createGoalAction} submitLabel="Добавить цель">
              <StudentMultiPicker
                idPrefix="goal"
                students={pickStudents}
                legend="Ученики"
              />
              <div className="field">
                <label htmlFor="goal-title">Цель</label>
                <input id="goal-title" name="title" required maxLength={200} />
              </div>
              <div className="field">
                <label htmlFor="goal-progress">Старт %</label>
                <input
                  id="goal-progress"
                  name="progress"
                  type="number"
                  min={0}
                  max={100}
                  defaultValue={0}
                />
              </div>
            </AdminForm>
          </AdminCollapse>
        </section>
      </aside>
    </div>
  );

  return (
    <div className="admin">
      <header className="admin-hero">
        <p className="admin-kicker">Кабинет учителя</p>
        <h1 className="admin-title">Здравствуй, {session.user.displayName}</h1>
        <p className="admin-lead">
          Отчёт, ученики, курсы, уроки, ДЗ и цели — каждый раздел на своей
          вкладке.
        </p>
      </header>

      <AdminStudentFilterProvider students={pickStudents}>
        <AdminReportNavProvider>
          <AdminTabs
            panels={{
              home: homePanel,
              students: studentsPanel,
              courses: coursesPanel,
              lessons: lessonsPanel,
              homework: homeworkPanel,
              goals: goalsPanel,
            }}
          />
        </AdminReportNavProvider>
      </AdminStudentFilterProvider>
    </div>
  );
}

export default function AdminPage() {
  return (
    <main className="home-stage home-stage--admin">
      <SiteNav variant="teacher" />
      <Suspense
        fallback={
          <div className="admin">
            <p className="admin-lead">Загружаем кабинет учителя…</p>
          </div>
        }
      >
        <AdminBody />
      </Suspense>
    </main>
  );
}
