import type { HomeworkDTO } from "@/lib/dashboard";
import {
  HOMEWORK_STATUS_GROUP_ORDER,
  homeworkStudentStatus,
  homeworkStudentStatusLabel,
  type HomeworkStudentStatus,
} from "@/lib/homework-status";
import { HomeworkSubmit } from "@/components/homework-submit";
import { uploadFileLabel } from "@/lib/uploads";

type HomeworkListProps = {
  items: HomeworkDTO[];
  /** Moscow calendar day from the server, so “today” matches the rest of the cabinet. */
  todayKey: string;
};

function formatShortDate(dayKey: string): string {
  const [, m, d] = dayKey.split("-");
  return `${d}.${m}`;
}

export function HomeworkList({ items, todayKey }: HomeworkListProps) {
  const buckets: Record<HomeworkStudentStatus, HomeworkDTO[]> = {
    today: [],
    overdue: [],
    later: [],
    submitted: [],
  };
  for (const item of items) {
    buckets[
      homeworkStudentStatus(
        item.dateKey,
        todayKey,
        item.submissions.length > 0,
      )
    ].push(item);
  }
  const groups = HOMEWORK_STATUS_GROUP_ORDER.map((status) => ({
    status,
    label: homeworkStudentStatusLabel(status),
    items: buckets[status],
  })).filter((group) => group.items.length > 0);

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
        <div className="homework-groups">
          {groups.map((group) => (
            <section
              key={group.status}
              className={`homework-group homework-group--${group.status}`}
              aria-labelledby={`homework-group-${group.status}`}
            >
              <h3
                id={`homework-group-${group.status}`}
                className="homework-group-title"
              >
                {group.label}
              </h3>
              <ul className="homework-list">
                {group.items.map((item) => {
                  const status = homeworkStudentStatus(
                    item.dateKey,
                    todayKey,
                    item.submissions.length > 0,
                  );
                  return (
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
                      <p
                        className={`homework-status homework-status--${status}`}
                        data-status={status}
                      >
                        {homeworkStudentStatusLabel(status)}
                      </p>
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
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
