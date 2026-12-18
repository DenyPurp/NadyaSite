"use client";

import { useId, useMemo, useRef, useState } from "react";
import {
  IRREGULAR_VERB_COUNT,
  IRREGULAR_VERBS,
  pickRandomVerbs,
  shuffleInPlace,
  type IrregularVerb,
} from "@/lib/irregular-verbs";

type Mode = "cards" | "match" | "quiz";
type MatchSize = 6 | 8 | 12;
type QuizPrompt = "past" | "participle" | "ru";

type MatchTile = {
  key: string;
  verbId: string;
  side: "en" | "ru";
  text: string;
};

type QuizRound = {
  verb: IrregularVerb;
  prompt: QuizPrompt;
  choices: string[];
  answer: string;
};

const MATCH_SIZES: MatchSize[] = [6, 8, 12];

function buildMatchTiles(verbs: IrregularVerb[]): MatchTile[] {
  const tiles: MatchTile[] = verbs.flatMap((verb) => [
    {
      key: `${verb.id}-en`,
      verbId: verb.id,
      side: "en" as const,
      text: `${verb.base} · ${verb.past} · ${verb.pastParticiple}`,
    },
    {
      key: `${verb.id}-ru`,
      verbId: verb.id,
      side: "ru" as const,
      text: verb.ru,
    },
  ]);
  return shuffleInPlace(tiles);
}

function normalizeAnswer(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*\/\s*/g, " / ");
}

function answersMatch(expected: string, given: string): boolean {
  const normGiven = normalizeAnswer(given);
  if (!normGiven) return false;
  const variants = expected.split("/").map((part) => normalizeAnswer(part));
  if (variants.some((v) => v === normGiven)) return true;
  return normalizeAnswer(expected) === normGiven;
}

function buildQuizRound(verbs: IrregularVerb[], prompt: QuizPrompt): QuizRound {
  const [verb, ...rest] = shuffleInPlace([...verbs]);
  const answer =
    prompt === "past"
      ? verb.past
      : prompt === "participle"
        ? verb.pastParticiple
        : verb.ru;

  const distractors: string[] = [];
  for (const v of rest) {
    const text =
      prompt === "past"
        ? v.past
        : prompt === "participle"
          ? v.pastParticiple
          : v.ru;
    if (text !== answer && !distractors.includes(text)) {
      distractors.push(text);
    }
    if (distractors.length >= 3) break;
  }

  if (distractors.length < 3) {
    for (const v of IRREGULAR_VERBS) {
      const text =
        prompt === "past"
          ? v.past
          : prompt === "participle"
            ? v.pastParticiple
            : v.ru;
      if (text !== answer && !distractors.includes(text)) {
        distractors.push(text);
      }
      if (distractors.length >= 3) break;
    }
  }

  return {
    verb,
    prompt,
    answer,
    choices: shuffleInPlace([answer, ...distractors.slice(0, 3)]),
  };
}

export function IrregularVerbsGame() {
  const titleId = useId();
  const [mode, setMode] = useState<Mode>("cards");
  const [deck, setDeck] = useState<IrregularVerb[]>(() => [...IRREGULAR_VERBS]);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [matchSize, setMatchSize] = useState<MatchSize>(8);
  const [matchTiles, setMatchTiles] = useState<MatchTile[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [mismatchKeys, setMismatchKeys] = useState<string[]>([]);
  const [matchLocked, setMatchLocked] = useState(false);
  const [matchMoves, setMatchMoves] = useState(0);

  const [quizPrompt, setQuizPrompt] = useState<QuizPrompt>("past");
  const [quizRound, setQuizRound] = useState<QuizRound | null>(null);
  const [quizScore, setQuizScore] = useState({ correct: 0, total: 0 });
  const [quizFeedback, setQuizFeedback] = useState<"ok" | "bad" | null>(null);
  const [quizSelected, setQuizSelected] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [quizInputMode, setQuizInputMode] = useState<"choice" | "type">("choice");

  const current = deck[cardIndex] ?? deck[0];
  const matchDone =
    matchTiles.length > 0 && matchedIds.length === matchTiles.length / 2;

  const progressLabel = useMemo(
    () => `${cardIndex + 1} / ${deck.length}`,
    [cardIndex, deck.length],
  );

  const matchTimerRef = useRef<number | null>(null);

  function clearMatchTimer() {
    if (matchTimerRef.current !== null) {
      window.clearTimeout(matchTimerRef.current);
      matchTimerRef.current = null;
    }
  }

  function reshuffleCards() {
    setDeck(shuffleInPlace([...IRREGULAR_VERBS]));
    setCardIndex(0);
    setFlipped(false);
  }

  function startMatch(size: MatchSize = matchSize) {
    clearMatchTimer();
    const verbs = pickRandomVerbs(size);
    setMatchSize(size);
    setMatchTiles(buildMatchTiles(verbs));
    setSelectedKeys([]);
    setMatchedIds([]);
    setMismatchKeys([]);
    setMatchLocked(false);
    setMatchMoves(0);
  }

  function startQuiz(prompt: QuizPrompt = quizPrompt) {
    setQuizPrompt(prompt);
    setQuizRound(buildQuizRound([...IRREGULAR_VERBS], prompt));
    setQuizFeedback(null);
    setQuizSelected(null);
    setTypedAnswer("");
  }

  function switchQuizInputMode(next: "choice" | "type") {
    if (next === quizInputMode) return;
    setQuizInputMode(next);
    setQuizFeedback(null);
    setQuizSelected(null);
    setTypedAnswer("");
  }

  function onMatchTile(tile: MatchTile) {
    if (matchLocked || matchedIds.includes(tile.verbId)) return;
    if (selectedKeys.includes(tile.key)) return;
    if (selectedKeys.length >= 2) return;

    const nextKeys = [...selectedKeys, tile.key];
    setSelectedKeys(nextKeys);
    if (nextKeys.length < 2) return;

    const [aKey, bKey] = nextKeys;
    const a = matchTiles.find((t) => t.key === aKey);
    const b = matchTiles.find((t) => t.key === bKey);
    if (!a || !b) return;

    setMatchLocked(true);
    setMatchMoves((n) => n + 1);
    clearMatchTimer();

    const isMatch = a.verbId === b.verbId && a.side !== b.side;
    if (isMatch) {
      matchTimerRef.current = window.setTimeout(() => {
        setMatchedIds((ids) => [...ids, a.verbId]);
        setSelectedKeys([]);
        setMatchLocked(false);
        matchTimerRef.current = null;
      }, 280);
      return;
    }

    setMismatchKeys([aKey, bKey]);
    matchTimerRef.current = window.setTimeout(() => {
      setSelectedKeys([]);
      setMismatchKeys([]);
      setMatchLocked(false);
      matchTimerRef.current = null;
    }, 520);
  }

  function goPrev() {
    setFlipped(false);
    setCardIndex((i) => (i - 1 + deck.length) % deck.length);
  }

  function goNext() {
    setFlipped(false);
    setCardIndex((i) => (i + 1) % deck.length);
  }

  function submitQuizChoice(choice: string) {
    if (!quizRound || quizFeedback) return;
    const ok = answersMatch(quizRound.answer, choice);
    setQuizSelected(choice);
    setQuizFeedback(ok ? "ok" : "bad");
    setQuizScore((s) => ({
      correct: s.correct + (ok ? 1 : 0),
      total: s.total + 1,
    }));
  }

  function submitTyped() {
    if (!quizRound || quizFeedback) return;
    submitQuizChoice(typedAnswer);
  }

  function nextQuiz() {
    startQuiz(quizPrompt);
  }

  const quizQuestion =
    quizRound &&
    (quizRound.prompt === "ru"
      ? `Что значит «${quizRound.verb.base}»?`
      : quizRound.prompt === "past"
        ? `Past Simple для «${quizRound.verb.base}» (${quizRound.verb.ru})`
        : `Past Participle для «${quizRound.verb.base}» (${quizRound.verb.ru})`);

  return (
    <section className="verbs-game" aria-labelledby={titleId}>
      <header className="verbs-game-head">
        <h1 id={titleId} className="verbs-game-title">
          Неправильные глаголы
        </h1>
        <p className="verbs-game-lead">
          {IRREGULAR_VERB_COUNT} глаголов школьного списка: карточки, пары и
          короткая практика.
        </p>
      </header>

      <div className="verbs-mode-tabs" role="tablist" aria-label="Режим игры">
        {(
          [
            ["cards", "Карточки"],
            ["match", "Пары"],
            ["quiz", "Практика"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            className={
              mode === id ? "verbs-mode-tab is-active" : "verbs-mode-tab"
            }
            onClick={() => {
              setMode(id);
              if (id === "match" && matchTiles.length === 0) {
                startMatch(matchSize);
              }
              if (id === "quiz" && !quizRound) {
                startQuiz(quizPrompt);
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "cards" && current && (
        <div className="verbs-cards">
          <div className="verbs-cards-toolbar">
            <p className="verbs-progress" aria-live="polite">
              {progressLabel}
            </p>
            <button
              type="button"
              className="verbs-action"
              onClick={reshuffleCards}
            >
              Перемешать
            </button>
          </div>

          <button
            type="button"
            className={flipped ? "verbs-flip is-flipped" : "verbs-flip"}
            onClick={() => setFlipped((v) => !v)}
            aria-label={
              flipped
                ? "Показать начальную форму"
                : "Показать прошедшие формы и перевод"
            }
          >
            <span className="verbs-flip-inner">
              <span className="verbs-flip-face verbs-flip-front">
                <span className="verbs-flip-kicker">Infinitive</span>
                <span className="verbs-flip-main">{current.base}</span>
                <span className="verbs-flip-hint">Нажмите, чтобы перевернуть</span>
              </span>
              <span className="verbs-flip-face verbs-flip-back">
                <span className="verbs-flip-row">
                  <span className="verbs-flip-label">Past</span>
                  <span className="verbs-flip-value">{current.past}</span>
                </span>
                <span className="verbs-flip-row">
                  <span className="verbs-flip-label">Participle</span>
                  <span className="verbs-flip-value">
                    {current.pastParticiple}
                  </span>
                </span>
                <span className="verbs-flip-row verbs-flip-row--ru">
                  <span className="verbs-flip-label">Русский</span>
                  <span className="verbs-flip-value">{current.ru}</span>
                </span>
              </span>
            </span>
          </button>

          <div className="verbs-cards-nav">
            <button type="button" className="verbs-action" onClick={goPrev}>
              Назад
            </button>
            <button type="button" className="verbs-action verbs-action--solid" onClick={goNext}>
              Дальше
            </button>
          </div>
        </div>
      )}

      {mode === "match" && (
        <div className="verbs-match">
          <div className="verbs-cards-toolbar">
            <div className="verbs-match-sizes" role="group" aria-label="Размер раунда">
              {MATCH_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  className={
                    matchSize === size
                      ? "verbs-chip is-active"
                      : "verbs-chip"
                  }
                  onClick={() => startMatch(size)}
                >
                  {size} пар
                </button>
              ))}
            </div>
            <p className="verbs-progress" aria-live="polite">
              Ходы: {matchMoves}
              {matchDone ? " · Готово!" : ""}
            </p>
          </div>

          {matchDone ? (
            <div className="verbs-match-done" role="status">
              <p className="verbs-match-done-title">Все пары собраны</p>
              <p className="verbs-match-done-copy">
                За {matchMoves}{" "}
                {matchMoves === 1 ? "ход" : matchMoves < 5 ? "хода" : "ходов"}.
              </p>
              <button
                type="button"
                className="verbs-action verbs-action--solid"
                onClick={() => startMatch(matchSize)}
              >
                Ещё раунд
              </button>
            </div>
          ) : (
            <ul className="verbs-match-grid" aria-label="Карточки для сопоставления">
              {matchTiles
                .filter((tile) => !matchedIds.includes(tile.verbId))
                .map((tile) => {
                  const selected = selectedKeys.includes(tile.key);
                  const wrong = mismatchKeys.includes(tile.key);
                  return (
                    <li key={tile.key}>
                      <button
                        type="button"
                        className={[
                          "verbs-match-tile",
                          tile.side === "ru" ? "is-ru" : "is-en",
                          selected ? "is-selected" : "",
                          wrong ? "is-wrong" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onClick={() => onMatchTile(tile)}
                      >
                        {tile.text}
                      </button>
                    </li>
                  );
                })}
            </ul>
          )}

          {!matchDone && (
            <div className="verbs-cards-nav">
              <button
                type="button"
                className="verbs-action"
                onClick={() => startMatch(matchSize)}
              >
                Новые пары
              </button>
            </div>
          )}
        </div>
      )}

      {mode === "quiz" && quizRound && (
        <div className="verbs-quiz">
          <div className="verbs-cards-toolbar">
            <div className="verbs-match-sizes" role="group" aria-label="Что спрашивать">
              {(
                [
                  ["past", "Past"],
                  ["participle", "Participle"],
                  ["ru", "Перевод"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={
                    quizPrompt === id ? "verbs-chip is-active" : "verbs-chip"
                  }
                  onClick={() => {
                    setQuizScore({ correct: 0, total: 0 });
                    startQuiz(id);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="verbs-progress" aria-live="polite">
              Верно {quizScore.correct} из {quizScore.total || "—"}
            </p>
          </div>

          <div className="verbs-quiz-prompt">
            <p className="verbs-quiz-question">{quizQuestion}</p>
            {quizRound.prompt !== "ru" && (
              <p className="verbs-quiz-forms">
                Infinitive: <strong>{quizRound.verb.base}</strong>
              </p>
            )}
          </div>

          <div className="verbs-quiz-input-modes" role="group" aria-label="Способ ответа">
            <button
              type="button"
              className={
                quizInputMode === "choice" ? "verbs-chip is-active" : "verbs-chip"
              }
              onClick={() => switchQuizInputMode("choice")}
            >
              Варианты
            </button>
            <button
              type="button"
              className={
                quizInputMode === "type" ? "verbs-chip is-active" : "verbs-chip"
              }
              onClick={() => switchQuizInputMode("type")}
            >
              Написать
            </button>
          </div>

          {quizInputMode === "choice" ? (
            <ul className="verbs-quiz-choices">
              {quizRound.choices.map((choice) => {
                const isAnswer = answersMatch(quizRound.answer, choice);
                const isPicked = quizSelected !== null && answersMatch(choice, quizSelected);
                let choiceClass = "verbs-quiz-choice";
                if (quizFeedback) {
                  if (isAnswer) choiceClass += " is-correct";
                  else if (isPicked) choiceClass += " is-wrong";
                } else if (isPicked) {
                  choiceClass += " is-selected";
                }
                return (
                  <li key={choice}>
                    <button
                      type="button"
                      className={choiceClass}
                      disabled={Boolean(quizFeedback)}
                      onClick={() => submitQuizChoice(choice)}
                    >
                      {choice}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <form
              className="verbs-quiz-type"
              onSubmit={(e) => {
                e.preventDefault();
                submitTyped();
              }}
            >
              <label className="field">
                <span>Ваш ответ</span>
                <input
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  disabled={Boolean(quizFeedback)}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <button
                type="submit"
                className="verbs-action verbs-action--solid"
                disabled={Boolean(quizFeedback) || !typedAnswer.trim()}
              >
                Проверить
              </button>
            </form>
          )}

          {quizFeedback && (
            <div
              className={
                quizFeedback === "ok"
                  ? "verbs-quiz-feedback is-ok"
                  : "verbs-quiz-feedback is-bad"
              }
              role="status"
            >
              {quizFeedback === "ok" ? (
                <p>Верно.</p>
              ) : (
                <p>
                  Правильный ответ: <strong>{quizRound.answer}</strong>
                </p>
              )}
              <button
                type="button"
                className="verbs-action verbs-action--solid"
                onClick={nextQuiz}
              >
                Следующий
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
