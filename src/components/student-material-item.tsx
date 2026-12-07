import type { StudentMaterialDTO } from "@/lib/materials";

const TYPE_LABEL: Record<StudentMaterialDTO["type"], string> = {
  TEXT: "Текст",
  LINK: "Ссылка",
  FILE: "Файл",
};

type StudentMaterialItemProps = {
  material: StudentMaterialDTO;
  /** Compact list on the dashboard; fuller on /materials. */
  expanded?: boolean;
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

export function StudentMaterialItem({
  material,
  expanded = false,
}: StudentMaterialItemProps) {
  const typeLabel = TYPE_LABEL[material.type];

  return (
    <li className="student-material-item">
      <div className="student-material-head">
        <span className="student-material-type">{typeLabel}</span>
        <span className="student-material-title">{material.title}</span>
      </div>

      {material.lessonTopic ? (
        <p className="student-material-lesson">
          К уроку
          {material.lessonDateKey
            ? ` ${material.lessonDateKey.slice(8)}.${material.lessonDateKey.slice(5, 7)}`
            : ""}
          : {material.lessonTopic}
        </p>
      ) : null}

      {material.type === "TEXT" && material.content ? (
        expanded ? (
          <p className="student-material-body">{material.content}</p>
        ) : (
          <p className="student-material-preview">{material.content}</p>
        )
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

      {material.type === "LINK" && !material.fileUrl && material.content ? (
        <p className="student-material-preview">{material.content}</p>
      ) : null}

      {material.type === "FILE" && !material.fileUrl && material.content ? (
        <p className="student-material-body">{material.content}</p>
      ) : null}
    </li>
  );
}
