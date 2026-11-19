"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, Lightbulb, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { checkFill, checkMcq, correctOption, optionOrder } from "@/lib/content/answers";
import type { McqBody } from "@/lib/content/schemas";
import type { PackQuestion } from "@/lib/content/types";
import type { Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";
import { ListenButton } from "./listen-button";
import { InlineMath, speakable } from "./math";

export interface AttemptResult {
  correct: boolean;
  response: unknown;
  timeMs: number;
}

/** Question text with the `___` blank shown as a line (and read as "blank"). */
function Stem({ text }: { text: string }) {
  const t = useTranslations("lesson");
  const parts = text.split("___");
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          <InlineMath text={p} />
          {i < parts.length - 1 ? (
            <>
              <span
                aria-hidden
                className="border-ink mx-1 inline-block w-12 border-b-2 align-baseline"
              />
              <span className="sr-only">{t("blank")}</span>
            </>
          ) : null}
        </span>
      ))}
    </>
  );
}

type Phase = "answering" | "retry" | "correct" | "wrong";

/**
 * One question with two tries. A wrong first answer shows the hint; a second wrong answer
 * shows the right answer. Every submission is reported through `onAttempt` (append-only log).
 */
export function QuestionCard({
  question,
  lang,
  position,
  onAttempt,
  onDone,
  doneLabel,
  singleTry = false,
}: {
  question: PackQuestion;
  lang: Locale;
  position: { n: number; total: number };
  onAttempt: (r: AttemptResult) => void;
  onDone: (firstTryCorrect: boolean) => void;
  doneLabel: string;
  /** Placement test: one try, no hint. */
  singleTry?: boolean;
}) {
  const t = useTranslations("lesson");
  const id = useId();
  const [choice, setChoice] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<Phase>("answering");
  const [firstTry, setFirstTry] = useState<boolean | null>(null);
  const started = useRef<number | null>(null);
  useEffect(() => {
    started.current = Date.now();
  }, []);
  const finished = phase === "correct" || phase === "wrong";

  const body = question.body;
  const canSubmit = question.type === "mcq" ? choice !== null : text.trim().length > 0;

  const submit = () => {
    if (!canSubmit || finished) return;
    const correct =
      question.type === "mcq" ? checkMcq(question.body, choice!) : checkFill(question.body, text);
    const response = question.type === "mcq" ? { choice } : { text: text.trim() };
    const now = Date.now();
    onAttempt({ correct, response, timeMs: now - (started.current ?? now) });
    if (firstTry === null) setFirstTry(correct);
    if (correct) setPhase("correct");
    else if (phase === "answering" && !singleTry) {
      setPhase("retry");
      setChoice(null);
      started.current = now;
    } else setPhase("wrong");
  };

  const answerText = question.type === "mcq" ? correctOption(question.body) : question.body.answer;

  return (
    <form
      className="bg-card border-line flex flex-col gap-4 rounded-2xl border-[1.5px] p-4 lg:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted text-sm font-semibold">
          {t("questionOf", { n: position.n, total: position.total })}
        </p>
        <ListenButton
          text={speakable([body.context, body.stem].filter(Boolean).join(". ")).replaceAll(
            "___",
            "…",
          )}
          lang={lang}
        />
      </div>

      {body.context ? (
        <div className="bg-wash border-line rounded-xl border-[1.5px] p-3 text-[17px] leading-relaxed">
          <InlineMath text={body.context} />
        </div>
      ) : null}

      {question.type === "mcq" ? (
        <fieldset className="flex flex-col gap-2.5" disabled={finished}>
          <legend className="mb-3 text-lg leading-snug font-bold">
            <Stem text={question.body.stem} />
          </legend>
          {optionOrder(question.id, question.body.options.length).map((i) => {
            const o = (question.body as McqBody).options[i];
            const showRight = finished && o.correct;
            const showWrong = finished && choice === i && !o.correct;
            return (
              <label
                key={o.text}
                className={cn(
                  "flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-3.5 py-2 text-[17px]",
                  showRight
                    ? "border-success bg-success-soft"
                    : showWrong
                      ? "border-danger bg-danger-soft"
                      : choice === i
                        ? "border-primary bg-primary-soft"
                        : "border-line hover:border-primary/50",
                )}
              >
                <input
                  type="radio"
                  name={id}
                  className="accent-primary size-5 shrink-0"
                  checked={choice === i}
                  onChange={() => setChoice(i)}
                />
                <span className="flex-1">
                  <InlineMath text={o.text} />
                </span>
                {showRight ? <CheckCircle2 aria-hidden className="text-success size-6" /> : null}
                {showWrong ? <XCircle aria-hidden className="text-danger size-6" /> : null}
              </label>
            );
          })}
        </fieldset>
      ) : (
        <div className="flex flex-col gap-2">
          <p id={`${id}-stem`} className="text-lg leading-snug font-bold">
            <Stem text={question.body.stem} />
          </p>
          <label htmlFor={`${id}-input`} className="font-semibold">
            {t("yourAnswer")}
          </label>
          <input
            id={`${id}-input`}
            aria-describedby={`${id}-stem`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={finished}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="done"
            placeholder={t("typeHere")}
            className="bg-card border-line focus:border-primary min-h-13 rounded-xl border-[1.5px] px-3.5 text-lg outline-none"
          />
        </div>
      )}

      <div aria-live="polite" className="flex flex-col gap-3">
        {phase === "retry" ? (
          <p className="bg-accent-soft text-accent-ink flex gap-2 rounded-xl p-3 font-semibold">
            <Lightbulb aria-hidden className="size-5 shrink-0" />
            <span>
              {t("notQuite")}
              {body.hint ? (
                <>
                  {" "}
                  <span className="font-bold">{t("hint")}:</span> <InlineMath text={body.hint} />
                </>
              ) : null}
            </span>
          </p>
        ) : null}
        {phase === "correct" ? (
          <div className="bg-success-soft text-success flex gap-2 rounded-xl p-3">
            <CheckCircle2 aria-hidden className="size-6 shrink-0" />
            <div>
              <p className="font-bold">{t("correct")}</p>
              <p className="text-ink">
                <InlineMath text={body.explanation} />
              </p>
            </div>
          </div>
        ) : null}
        {phase === "wrong" ? (
          <div className="bg-danger-soft text-danger flex gap-2 rounded-xl p-3">
            <CircleAlert aria-hidden className="size-6 shrink-0" />
            <div>
              <p className="font-bold">{t("theAnswerIs", { answer: speakable(answerText) })}</p>
              <p className="text-ink">
                <InlineMath text={body.explanation} />
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {finished ? (
        <Button size="lg" block onClick={() => onDone(firstTry === true)}>
          {doneLabel}
        </Button>
      ) : (
        <Button type="submit" size="lg" block disabled={!canSubmit}>
          {phase === "retry" ? t("tryAgain") : t("submit")}
        </Button>
      )}
    </form>
  );
}

/** A question as the reviewer sees it; `check` is unknown for rows read from the database. */
export type KeyQuestion =
  | (Omit<Extract<PackQuestion, { type: "mcq" }>, "check"> & { check?: boolean })
  | (Omit<Extract<PackQuestion, { type: "fill" }>, "check"> & { check?: boolean });

/** Read-only question with its answer key, for reviewers. */
export function QuestionAnswerKey({ question, n }: { question: KeyQuestion; n: number }) {
  const t = useTranslations("lesson");
  const r = useTranslations("review");
  const body = question.body;
  return (
    <div className="bg-card border-line flex flex-col gap-2 rounded-2xl border-[1.5px] p-4">
      <p className="text-muted text-sm font-semibold">
        {n}.{" "}
        {question.check === undefined
          ? ""
          : `${question.check ? r("checkQuestion") : r("practiceQuestion")} · `}
        {question.type.toUpperCase()} ·{" "}
        {r("difficulty", { value: Math.round(question.difficulty * 100) })}
      </p>
      <p className="font-bold">
        <Stem text={body.stem} />
      </p>
      {question.type === "mcq" ? (
        <ul className="flex flex-col gap-1">
          {optionOrder(question.id, question.body.options.length).map((i) => {
            const o = (question.body as McqBody).options[i];
            return (
              <li
                key={o.text}
                className={cn(
                  "rounded-lg px-3 py-1.5",
                  o.correct ? "bg-success-soft text-success font-bold" : "bg-wash",
                )}
              >
                {o.correct ? "✓ " : ""}
                {o.text}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="bg-success-soft text-success rounded-lg px-3 py-1.5 font-bold">
          {question.body.answer}
          {question.body.accept.length ? (
            <span className="text-muted font-normal">
              {" "}
              ({r("alsoAccepted")}: {question.body.accept.join(", ")})
            </span>
          ) : null}
        </p>
      )}
      {body.hint ? (
        <p>
          <span className="font-semibold">{t("hint")}:</span> {body.hint}
        </p>
      ) : null}
      <p className="text-muted">{body.explanation}</p>
    </div>
  );
}
