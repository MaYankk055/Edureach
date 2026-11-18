/**
 * XP, streaks and badges (Phase 3). Pure functions; the device stores the resulting XP events
 * and badge awards append-only, and the server can recompute streaks and badges from attempts.
 */

export const XP = {
  /** First time a lesson check is finished, plus a bonus per right-first-time answer. */
  lessonBase: 10,
  lessonPerCorrect: 5,
  /** Finishing the same lesson check again. */
  lessonRepeat: 2,
  practicePerCorrect: 2,
  placement: 20,
  badge: 25,
  streakDay: 5,
} as const;

export type XpReason = "lesson" | "quiz" | "streak" | "badge" | "placement";

export function xpForLessonCheck(firstTryCorrect: number, firstCompletion: boolean): number {
  return firstCompletion ? XP.lessonBase + XP.lessonPerCorrect * firstTryCorrect : XP.lessonRepeat;
}

export function xpForPractice(firstTryCorrect: number): number {
  return XP.practicePerCorrect * firstTryCorrect;
}

/** Calendar day in India (YYYY-MM-DD), whatever the device time zone, so streaks match. */
const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function dayKey(epochMs: number): string {
  return dayFormat.format(new Date(epochMs));
}

function dayNumber(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/**
 * Current and best streak of active days, with a rest-day grace (FR-GAME: gentle, no
 * loss-aversion pressure): a single day off between active days doesn't break the streak (it
 * just isn't counted); two days off in a row end it. The current streak is still alive today if
 * the last active day was yesterday or the day before.
 */
export const REST_DAYS_ALLOWED = 1;

export function streaks(
  activeDays: Iterable<string>,
  today: string,
): { current: number; best: number } {
  const days = [...new Set(activeDays)].map(dayNumber).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && days[i] - days[i - 1] <= 1 + REST_DAYS_ALLOWED ? run + 1 : 1;
    best = Math.max(best, run);
  }
  const t = dayNumber(today);
  const last = days[days.length - 1];
  const current = last !== undefined && t - last <= 1 + REST_DAYS_ALLOWED ? run : 0;
  return { current, best };
}

// ---------------------------------------------------------------------------
// Badges. Rules use the same JSON shape as `public.badges.rule`.
// ---------------------------------------------------------------------------

export type BadgeRule =
  | { type: "lessons_completed"; gte: number }
  | { type: "streak_days"; gte: number }
  | { type: "concepts_mastered"; gte: number }
  | { type: "subject_concepts_mastered"; subject: string; gte: number }
  | { type: "questions_correct"; gte: number }
  | { type: "placement_done"; gte: number };

export interface LearnerStats {
  lessonsCompleted: number;
  bestStreak: number;
  conceptsMastered: number;
  masteredBySubject: Record<string, number>;
  questionsCorrect: number;
  placementDone: number;
}

export function ruleValue(rule: BadgeRule, s: LearnerStats): number {
  switch (rule.type) {
    case "lessons_completed":
      return s.lessonsCompleted;
    case "streak_days":
      return s.bestStreak;
    case "concepts_mastered":
      return s.conceptsMastered;
    case "subject_concepts_mastered":
      return s.masteredBySubject[rule.subject] ?? 0;
    case "questions_correct":
      return s.questionsCorrect;
    case "placement_done":
      return s.placementDone;
  }
}

export function earned(rule: BadgeRule, s: LearnerStats): boolean {
  return ruleValue(rule, s) >= rule.gte;
}

/** Badge codes newly earned, in the given order. */
export function newBadges(
  badges: { code: string; rule: BadgeRule }[],
  stats: LearnerStats,
  owned: Set<string>,
): string[] {
  return badges.filter((b) => !owned.has(b.code) && earned(b.rule, stats)).map((b) => b.code);
}
