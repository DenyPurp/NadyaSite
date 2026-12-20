"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  StudentMultiPicker,
  type StudentPickOption,
} from "@/components/student-multi-picker";

export type LessonStudentOption = StudentPickOption & {
  enrolledCourseIds: string[];
};

type CourseOption = {
  id: string;
  title: string;
};

type LessonAssignFieldsProps = {
  students: LessonStudentOption[];
  courses: CourseOption[];
};

export function LessonAssignFields({
  students,
  courses,
}: LessonAssignFieldsProps) {
  const [courseId, setCourseId] = useState("");
  const courseRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const form = courseRef.current?.closest("form");
    if (!form) return;
    const onReset = () => setCourseId("");
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const enrolled = useMemo(() => {
    if (!courseId) return [];
    return students.filter((s) => s.enrolledCourseIds.includes(courseId));
  }, [students, courseId]);

  return (
    <>
      <div className="field">
        <label htmlFor="lesson-course">Курс</label>
        <select
          ref={courseRef}
          id="lesson-course"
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
          idPrefix="lesson"
          students={enrolled}
          legend="Ученики на курсе"
          emptyLabel="На этот курс пока никто не записан. Сначала запишите учеников на вкладке «Курсы» или «Ученики»."
        />
      ) : (
        <p className="admin-note">
          Сначала выберите курс — в списке останутся только записанные на него
          ученики.
        </p>
      )}
    </>
  );
}
