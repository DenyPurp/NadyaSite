import type { StudentCourseDTO } from "@/lib/dashboard";
import type { StudentMaterialDTO } from "@/lib/materials";

type StudentCoursesProps = {
  courses: StudentCourseDTO[];
};

function asMaterials(course: StudentCourseDTO): StudentMaterialDTO[] {
  if (!Array.isArray(course.materials)) return [];
  // Drop holes / non-objects so a bare count can never outlive visible rows.
  return course.materials.filter(
    (row): row is StudentMaterialDTO =>
      Boolean(row) && typeof row === "object" && typeof row.id === "string",
  );
}

function materialCountLabel(count: number): string {
  const n10 = count % 10;
  const n100 = count % 100;
  if (n10 === 1 && n100 !== 11) return `${count} материал`;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) {
    return `${count} материала`;
  }
  return `${count} материалов`;
}

const TYPE_LABEL: Record<string, string> = {
  TEXT: "Текст",
  LINK: "Ссылка",
  FILE: "Файл",
};

function fileLabel(url: string): string {
  try {
    const path = url.startsWith("http") ? new URL(url).pathname : url;
    const name = path.split("/").filter(Boolean).pop();
    return name || "файл";
  } catch {
    return "файл";
  }
}

/**
 * Materials rows are inlined in the map (no child server components) so React
 * Flight does not emit separate `$ref` chunks for each item. On flaky Windows
 * Turbopack streams those refs could resolve after (or without) the parent,
 * leaving «N материалов» with an empty list under the course.
 */
export function StudentCourses({ courses }: StudentCoursesProps) {
  const totalMaterials = courses.reduce(
    (sum, course) => sum + asMaterials(course).length,
    0,
  );

  return (
    <section
      className="dash-panel student-courses-panel"
      aria-labelledby="courses-h"
      data-nadya-panel="student-courses"
      data-material-total={totalMaterials}
    >
      <div className="student-courses-head">
        <h2 id="courses-h" className="dash-panel-title">
          Мои курсы
        </h2>
        {totalMaterials > 0 ? (
          // Hard navigation: soft Link + Partial Prefetch has shown a false
          // not-found shell on Windows Turbopack when /materials was newly pulled.
          // Prefer the alias — /materials had a next.config case-redirect loop.
          <a href="/student/materials" className="student-courses-all">
            Все материалы
          </a>
        ) : null}
      </div>
      {courses.length === 0 ? (
        <p className="dash-empty">
          Пока нет курсов — учитель назначит их в кабинете.
        </p>
      ) : (
        <div className="student-course-list">
          {courses.map((course) => {
            const materials = asMaterials(course);
            const count = materials.length;

            return (
              <article
                key={course.enrollmentId}
                className="student-course-item"
                data-course-id={course.courseId}
                data-material-count={count}
              >
                <p className="student-course-title">{course.title}</p>
                {course.description ? (
                  <p className="student-course-desc">{course.description}</p>
                ) : null}
                {count === 0 ? (
                  <p className="student-course-meta">Материалов пока нет</p>
                ) : (
                  <>
                    <p className="student-course-meta">
                      {materialCountLabel(count)}
                    </p>
                    <div
                      className="student-material-list student-material-list--compact"
                      data-nadya-list="course-materials"
                    >
                      {materials.map((material) => {
                        const typeLabel =
                          TYPE_LABEL[material.type] ?? "Материал";
                        const title = material.title?.trim() || "Без названия";
                        const lessonDate = material.lessonDateKey
                          ? ` ${material.lessonDateKey.slice(8)}.${material.lessonDateKey.slice(5, 7)}`
                          : "";

                        return (
                          <div
                            key={material.id}
                            className="student-material-item"
                            data-material-id={material.id}
                          >
                            <div className="student-material-head">
                              <span className="student-material-type">
                                {typeLabel}
                              </span>
                              <span className="student-material-title">
                                {title}
                              </span>
                            </div>

                            {material.lessonTopic ? (
                              <p className="student-material-lesson">
                                К уроку{lessonDate}: {material.lessonTopic}
                              </p>
                            ) : null}

                            {material.type === "TEXT" && material.content ? (
                              <p className="student-material-preview">
                                {material.content}
                              </p>
                            ) : null}

                            {material.type === "LINK" && material.fileUrl ? (
                              <a
                                className="student-material-action"
                                href={material.fileUrl}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Открыть ссылку
                              </a>
                            ) : null}

                            {material.type === "FILE" && material.fileUrl ? (
                              <a
                                className="student-material-action"
                                href={material.fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                download={fileLabel(material.fileUrl)}
                              >
                                Скачать · {fileLabel(material.fileUrl)}
                              </a>
                            ) : null}

                            {material.type === "LINK" &&
                            !material.fileUrl &&
                            material.content ? (
                              <p className="student-material-preview">
                                {material.content}
                              </p>
                            ) : null}

                            {material.type === "FILE" &&
                            !material.fileUrl &&
                            material.content ? (
                              <p className="student-material-preview">
                                {material.content}
                              </p>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                    <a
                      href={`/student/materials#course-${course.courseId}`}
                      className="student-courses-more"
                    >
                      Открыть все на странице материалов
                    </a>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
