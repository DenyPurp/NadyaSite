import type { HomeworkDTO } from "@/lib/dashboard";
import { HomeworkSubmit } from "@/components/homework-submit";
import { uploadFileLabel } from "@/lib/uploads";

type HomeworkListProps = {
  items: HomeworkDTO[];
};

function formatShortDate(dayKey: string): string {
  const [, m, d] = dayKey.split("-");
  return `${d}.${m}`;
}

export function HomeworkList({ items }: HomeworkListProps) {
  return (
    <section
      className="dash-panel dash-homework"
      aria-labelledby="homework-heading"
    >
      <h2 id="homework-heading" className="dash-panel-title">
        Домашние задания
      </h2>
      {items.length === 0 ? (
        <p className="dash-empty">Пока нет заданий на ближайшие дни.</p>
      ) : (
        <ul className="homework-list">
          {items.map((item) => (
            <li key={item.id} className="homework-item">
              <div className="homework-item-head">
                <span className="homework-date">
                  {formatShortDate(item.dateKey)}
                </span>
                <span className="homework-sep" aria-hidden="true">
                  :
                </span>
                <span className="homework-title">{item.title}</span>
              </div>
              {item.description ? (
                <p className="homework-desc">{item.description}</p>
              ) : null}
              {item.fileUrl ? (
                <a
                  className="homework-file-link"
                  href={item.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  download={uploadFileLabel(item.fileUrl)}
                >
                  Скачать файл задания · {uploadFileLabel(item.fileUrl)}
                </a>
              ) : null}
              <HomeworkSubmit
                homeworkId={item.id}
                initialSubmissions={item.submissions}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
