/**
 * SM-2-lite spaced repetition (ADR-0006). A concept enters review once it is mastered.
 * A right answer at review time stretches the gap (1, 3, 8, 20 … days, at most 60);
 * a wrong answer at any time brings the concept back after one day.
 */
export const DAY_MS = 24 * 60 * 60 * 1000;
export const GROWTH = 2.5;
export const MAX_INTERVAL_DAYS = 60;

export interface ReviewSchedule {
  intervalDays: number;
  nextReviewAt: number; // epoch ms
}

export function firstReview(at: number): ReviewSchedule {
  return { intervalDays: 1, nextReviewAt: at + DAY_MS };
}

export function afterReview(s: ReviewSchedule, correct: boolean, at: number): ReviewSchedule {
  if (!correct) return firstReview(at);
  if (at < s.nextReviewAt) return s; // practised early: keep the plan
  const intervalDays = Math.min(
    MAX_INTERVAL_DAYS,
    Math.max(1, Math.round(s.intervalDays * GROWTH)),
  );
  return { intervalDays, nextReviewAt: at + intervalDays * DAY_MS };
}

export function isDue(s: ReviewSchedule | null, now: number): boolean {
  return !!s && s.nextReviewAt <= now;
}
