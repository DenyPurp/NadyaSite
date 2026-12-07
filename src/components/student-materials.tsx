import type { StudentMaterialDTO } from "@/lib/materials";
import { StudentMaterialItem } from "@/components/student-material-item";

type CourseGroup = {
  courseId: string;
  courseTitle: string;
  materials: StudentMaterialDTO[];
};

type StudentMaterialsProps = {
  materials: StudentMaterialDTO[];
};

function groupByCourse(materials: StudentMaterialDTO[]): CourseGroup[] {
  const map = new Map<string, CourseGroup>();
  const orphans: StudentMaterialDTO[] = [];

  for (const material of materials) {
    if (!material.courseId || !material.courseTitle) {
      orphans.push(material);
      continue;
    }
    const existing = map.get(material.courseId);
    if (existing) {
      existing.materials.push(material);
    } else {
      map.set(material.courseId, {
        courseId: material.courseId,
        courseTitle: material.courseTitle,
        materials: [material],
      });
    }
  }

  const groups = [...map.values()];
  if (orphans.length > 0) {
    groups.push({
      courseId: "other",
      courseTitle: "К урокам",
      materials: orphans,
    });
  }
  return groups;
}

export function StudentMaterials({ materials }: StudentMaterialsProps) {
  if (materials.length === 0) {
    return (
      <p className="dash-empty">
        Пока нет материалов — они появятся, когда учитель прикрепит их к вашим
        курсам.
      </p>
    );
  }

  const groups = groupByCourse(materials);

  return (
    <div className="student-materials">
      {groups.map((group) => (
        <section
          key={group.courseId}
          id={
            group.courseId === "other"
              ? "materials-other"
              : `course-${group.courseId}`
          }
          className="student-materials-group"
          aria-labelledby={`materials-course-${group.courseId}`}
        >
          <h2
            id={`materials-course-${group.courseId}`}
            className="student-materials-course"
          >
            {group.courseTitle}
          </h2>
          <ul className="student-material-list">
            {group.materials.map((material) => (
              <StudentMaterialItem
                key={material.id}
                material={material}
                expanded
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
