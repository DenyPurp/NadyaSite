import type { StudentCourseDTO } from "@/lib/dashboard";

type StudentCoursesProps = {
  courses: StudentCourseDTO[];
};

export function StudentCourses({ courses }: StudentCoursesProps) {
  return (
    <section className="dash-panel" aria-labelledby="courses-h">
      <h2 id="courses-h" className="dash-panel-title">
        Мои курсы
      </h2>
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
              <p className="student-course-meta">
                {course.materialCount === 0
                  ? "Материалов пока нет"
                  : course.materialCount === 1
                    ? "1 материал"
                    : `${course.materialCount} материалов`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
