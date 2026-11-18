"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { QuestionCard } from "@/components/content/question-card";
import { recordAttempt } from "@/lib/content/local";
import type { AttemptContext, PackQuestion } from "@/lib/content/types";
import type { Locale } from "@/lib/i18n/config";

export interface SessionItem {
  question: PackQuestion;
  conceptId: string;
}

/**
 * Runs a list of questions one by one and records every answer as an attempt. Calls `onFinish`
 * with the number answered right first time.
 */
export function QuestionSession({
  items,
  lang,
  context,
  profileId,
  singleTry = false,
  record = true,
  onFinish,
}: {
  items: SessionItem[];
  lang: Locale;
  context: AttemptContext;
  profileId: string;
  singleTry?: boolean;
  /** AI-made questions aren't in the question bank, so their answers aren't recorded. */
  record?: boolean;
  onFinish: (firstTryCorrect: number, total: number) => void;
}) {
  const t = useTranslations("lesson");
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const item = items[index];
  if (!item) return null;
  return (
    <div lang={lang}>
      <QuestionCard
        key={item.question.id}
        question={item.question}
        lang={lang}
        singleTry={singleTry}
        position={{ n: index + 1, total: items.length }}
        doneLabel={index + 1 < items.length ? t("next") : t("finish")}
        onAttempt={(r) =>
          record &&
          void recordAttempt({
            profileId,
            questionId: item.question.id,
            conceptId: item.conceptId,
            context,
            correct: r.correct,
            response: r.response,
            timeMs: r.timeMs,
          })
        }
        onDone={(firstTry) => {
          const next = score + (firstTry ? 1 : 0);
          if (index + 1 < items.length) {
            setScore(next);
            setIndex(index + 1);
          } else onFinish(next, items.length);
        }}
      />
    </div>
  );
}
