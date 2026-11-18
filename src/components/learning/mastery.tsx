"use client";

import { useTranslations } from "next-intl";
import { isDue, MASTERY_THRESHOLD, UNLOCK_THRESHOLD, type ConceptState } from "@/lib/engine";
import { cn } from "@/lib/utils";

export type MasteryLevel = "new" | "learning" | "close" | "mastered" | "review";

export function masteryLevel(s: ConceptState | undefined, now: number): MasteryLevel {
  if (!s || s.nAttempts === 0) return "new";
  if (isDue(s.review, now)) return "review";
  if (s.pKnown >= MASTERY_THRESHOLD) return "mastered";
  if (s.pKnown >= UNLOCK_THRESHOLD) return "close";
  return "learning";
}

const TONE: Record<MasteryLevel, string> = {
  new: "bg-wash text-muted",
  learning: "bg-accent-soft text-accent-ink",
  close: "bg-primary-soft text-primary-strong",
  mastered: "bg-success-soft text-success",
  review: "bg-teal-soft text-teal",
};

/** Mastery as a word plus a small bar (the bar is decoration; the word carries the meaning). */
export function MasteryChip({
  state,
  now,
  className,
}: {
  state: ConceptState | undefined;
  now: number;
  className?: string;
}) {
  const t = useTranslations("learn");
  const level = masteryLevel(state, now);
  const pct = Math.round((state?.pKnown ?? 0) * 100);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-2.5 py-0.5 text-sm font-semibold",
        TONE[level],
        className,
      )}
    >
      {t(`mastery.${level}`)}
      {level !== "new" ? (
        <span aria-hidden className="bg-card/70 h-1.5 w-10 overflow-hidden rounded-full">
          <span className="block h-full rounded-full bg-current" style={{ width: `${pct}%` }} />
        </span>
      ) : null}
    </span>
  );
}
