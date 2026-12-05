import Link from "next/link";
import { IRREGULAR_VERB_COUNT } from "@/lib/irregular-verbs";

/** Student dashboard entry to practice games. */
export function PracticePanel() {
  return (
    <section className="dash-panel dash-practice" aria-labelledby="practice-heading">
      <h2 id="practice-heading" className="dash-panel-title">
        Тренажёры
      </h2>
      <p className="dash-empty">
        Карточки и пары для неправильных глаголов — как в Quizlet, в уютном
        кабинете.
      </p>
      <Link href="/practice/irregular-verbs" className="practice-link">
        Неправильные глаголы
        <span className="practice-link-meta">{IRREGULAR_VERB_COUNT} слов</span>
      </Link>
    </section>
  );
}
