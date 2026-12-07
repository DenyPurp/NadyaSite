import type { StudentCourseDTO } from "@/lib/dashboard";
import { StudentMaterialItem } from "@/components/student-material-item";

type StudentCoursesProps = {
  courses: StudentCourseDTO[];
};

export function StudentCourses({ courses }: StudentCoursesProps) {
  const totalMaterials = courses.reduce(
    (sum, course) => sum + course.materialCount,
    0,
  );

  return (
    <section className="dash-panel" aria-labelledby="courses-h">
      <div className="student-courses-head">
        <h2 id="courses-h" className="dash-panel-title">
          Мои курсы
        </h2>
        {totalMaterials > 0 ? (
          // Hard navigation: soft Link + Partial Prefetch has shown a false
          // not-found shell on Windows Turbopack when /materials was newly pulled.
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
          {courses.map((course) => (
            <li key={course.enrollmentId} className="student-course-item">
              <p className="student-course-title">{course.title}</p>
              {course.description ? (
                <p className="student-course-desc">{course.description}</p>
              ) : null}
              {course.materials.length === 0 ? (
                <p className="student-course-meta">Материалов пока нет</p>
              ) : (
                <>
                  <p className="student-course-meta">
                    {course.materialCount === 1
                      ? "1 материал"
                      : `${course.materialCount} материалов`}
                  </p>
                  <ul className="student-material-list student-material-list--compact">
                    {course.materials.slice(0, 4).map((material) => (
                      <StudentMaterialItem
                        key={material.id}
                        material={material}
                      />
                    ))}
                  </ul>
                  {course.materials.length > 4 ? (
                    <a
                      href={`/student/materials#course-${course.courseId}`}
                      className="student-courses-more"
                    >
                      Ещё {course.materials.length - 4} на странице материалов
                    </a>
                  ) : null}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
