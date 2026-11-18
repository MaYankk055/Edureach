import type { LocalXpEvent } from "@/lib/db";
import type { LocalAttempt } from "@/lib/content/types";
import { dayKey, type ConceptState } from "@/lib/engine";

/** A learner's last 7 days, in the shape the parent screen shows (same fields as learner_week()). */
export interface WeekSummary {
  activeDays: number;
  answered: number;
  correct: number;
  xp: number;
  lessons: number;
  conceptsMastered: number;
  /** Concepts mastered this week, newest first. */
  masteredIds: string[];
  /** Concepts that need help: low P(known) after at least 3 answers, weakest first. */
  weakIds: string[];
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** From the device's own log (works offline; includes answers not yet synced). */
export function weekFromDevice(
  attempts: LocalAttempt[],
  xpEvents: LocalXpEvent[],
  states: Map<string, ConceptState>,
  now: number,
): WeekSummary {
  const since = now - WEEK;
  const recent = attempts.filter((a) => a.answeredAt >= since && a.answeredAt <= now);
  const xp = xpEvents.filter((e) => e.at >= since && e.at <= now);
  const all = [...states.values()];
  return {
    activeDays: new Set(recent.map((a) => dayKey(a.answeredAt))).size,
    answered: recent.length,
    correct: recent.filter((a) => a.correct).length,
    xp: xp.reduce((n, e) => n + e.amount, 0),
    lessons: xp.filter((e) => e.reason === "lesson").length,
    conceptsMastered: all.filter((s) => s.mastered).length,
    masteredIds: all
      .filter((s) => s.mastered && s.lastAt >= since)
      .sort((a, b) => b.lastAt - a.lastAt)
      .map((s) => s.conceptId),
    weakIds: all
      .filter((s) => s.pKnown < 0.4 && s.nAttempts >= 3)
      .sort((a, b) => a.pKnown - b.pKnown)
      .map((s) => s.conceptId),
  };
}

export interface LearnerWeekRow {
  active_days: number;
  answered: number;
  correct: number;
  xp: number;
  lessons: number;
  concepts_mastered: number;
  mastered_ids: string[] | null;
  weak_ids: string[] | null;
}

export function weekFromServer(r: LearnerWeekRow): WeekSummary {
  return {
    activeDays: r.active_days,
    answered: r.answered,
    correct: r.correct,
    xp: r.xp,
    lessons: r.lessons,
    conceptsMastered: r.concepts_mastered,
    masteredIds: r.mastered_ids ?? [],
    weakIds: r.weak_ids ?? [],
  };
}

/** Headline for the parent, as a message key + values (rendered in the learner's language). */
export function weekHeadline(w: WeekSummary): { key: string; values: Record<string, number> } {
  if (w.answered === 0) return { key: "headlineRest", values: {} };
  const pct = Math.round((w.correct / w.answered) * 100);
  if (w.activeDays >= 5) return { key: "headlineGreat", values: { days: w.activeDays, pct } };
  return { key: "headlineGood", values: { days: w.activeDays, pct } };
}
