import type { StudentCourseDTO } from "@/lib/dashboard";
import { StudentMaterialItem } from "@/components/student-material-item";

type StudentCoursesProps = {
  courses: StudentCourseDTO[];
};

function courseMaterials(course: StudentCourseDTO) {
  return Array.isArray(course.materials) ? course.materials : [];
}

export function StudentCourses({ courses }: StudentCoursesProps) {
  const totalMaterials = courses.reduce(
    (sum, course) => sum + courseMaterials(course).length,
    0,
  );

  return (
    <section
      className="dash-panel"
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
        <ul className="student-course-list">
          {courses.map((course) => {
            const materials = courseMaterials(course);
            const count = materials.length;

            return (
              <li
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
                      {count === 1 ? "1 материал" : `${count} материалов`}
                    </p>
                    <ul
                      className="student-material-list student-material-list--compact"
                      data-nadya-list="course-materials"
                    >
                      {materials.slice(0, 4).map((material) => (
                        <StudentMaterialItem
                          key={material.id}
                          material={material}
                        />
                      ))}
                    </ul>
                    {count > 4 ? (
                      <a
                        href={`/student/materials#course-${course.courseId}`}
                        className="student-courses-more"
                      >
                        Ещё {count - 4} на странице материалов
                      </a>
                    ) : null}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
