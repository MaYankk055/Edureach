import { describe, expect, it } from "vitest";
import {
  BADGES,
  DAY_MS,
  DEFAULT_BKT,
  MASTERY_THRESHOLD,
  RETRY_WINDOW_MS,
  XP,
  afterReview,
  bktParamsFromRow,
  bktUpdate,
  dayKey,
  earned,
  firstReview,
  fromAttemptRow,
  isDue,
  newBadges,
  pCorrect,
  pickPlacement,
  pickPractice,
  recommend,
  replay,
  ruleValue,
  sortAttempts,
  streaks,
  targetDifficulty,
  toMasteryRow,
  xpForLessonCheck,
  xpForPractice,
  type EngineAttempt,
  type LearnerStats,
  type PathConcept,
} from "./index";

const T0 = Date.UTC(2026, 10, 18, 4, 30); // 10:00 IST
let n = 0;
const attempt = (
  conceptId: string,
  correct: boolean,
  at: number,
  questionId = `q${++n}`,
): EngineAttempt => ({
  id: `a${String(at).padStart(15, "0")}-${n}`,
  conceptId,
  questionId,
  correct,
  answeredAt: at,
  context: "practice",
});

describe("BKT", () => {
  it("raises P(known) after a right answer and lowers it after a wrong one", () => {
    const up = bktUpdate(0.2, true, DEFAULT_BKT);
    const down = bktUpdate(0.2, false, DEFAULT_BKT);
    expect(up).toBeCloseTo(0.6, 2);
    expect(down).toBeLessThan(0.2 + DEFAULT_BKT.pTransit);
    expect(down).toBeLessThan(up);
  });

  it("reaches mastery after three right answers from the default prior", () => {
    let p = DEFAULT_BKT.pInit;
    for (let i = 0; i < 3; i++) p = bktUpdate(p, true, DEFAULT_BKT);
    expect(p).toBeGreaterThanOrEqual(MASTERY_THRESHOLD);
  });

  it("stays within 0..1 and is rounded to 6 places", () => {
    const p = bktUpdate(0.999999, true, DEFAULT_BKT);
    expect(p).toBeLessThanOrEqual(1);
    expect(Number.isInteger(p * 1e6)).toBe(true);
    expect(pCorrect(1, DEFAULT_BKT)).toBeCloseTo(0.9);
    expect(pCorrect(0, DEFAULT_BKT)).toBeCloseTo(0.2);
  });
});

describe("spaced repetition", () => {
  it("grows the gap on right answers at review time and resets on a wrong one", () => {
    let s = firstReview(T0);
    expect(s).toEqual({ intervalDays: 1, nextReviewAt: T0 + DAY_MS });
    expect(isDue(s, T0)).toBe(false);
    expect(isDue(s, T0 + DAY_MS)).toBe(true);
    expect(afterReview(s, true, T0 + 1000)).toBe(s); // early practice keeps the plan
    s = afterReview(s, true, T0 + DAY_MS);
    expect(s.intervalDays).toBe(3); // round(2.5)
    s = afterReview(s, true, s.nextReviewAt);
    expect(s.intervalDays).toBe(8);
    s = afterReview(s, false, s.nextReviewAt);
    expect(s.intervalDays).toBe(1);
    expect(isDue(null, T0)).toBe(false);
  });

  it("caps the gap at 60 days", () => {
    let s = { intervalDays: 40, nextReviewAt: T0 };
    s = afterReview(s, true, T0);
    expect(s.intervalDays).toBe(60);
  });
});

describe("replay", () => {
  it("builds concept states and schedules a review once mastered", () => {
    const log = [0, 1, 2].map((i) => attempt("c1", true, T0 + i * 60_000));
    const st = replay(log).get("c1")!;
    expect(st).toMatchObject({ nAttempts: 3, nCorrect: 3, mastered: true });
    expect(st.review).toEqual({ intervalDays: 1, nextReviewAt: T0 + 2 * 60_000 + DAY_MS });
  });

  it("ignores a retry of the same question right after feedback, but not a later re-try", () => {
    const first = attempt("c1", false, T0, "qx");
    const retry = attempt("c1", true, T0 + 30_000, "qx");
    const later = attempt("c1", true, T0 + RETRY_WINDOW_MS + 1, "qx");
    expect(replay([first, retry]).get("c1")!.nAttempts).toBe(1);
    expect(replay([first, retry, later]).get("c1")!.nAttempts).toBe(2);
  });

  it("is independent of input order and counts a duplicated attempt once", () => {
    const log = [
      attempt("c1", true, T0),
      attempt("c2", false, T0 + 5),
      attempt("c1", false, T0 + 10),
      attempt("c1", true, T0 + 20),
    ];
    const a = replay(log);
    const b = replay([...log].reverse().concat(log[0]));
    expect([...b.entries()]).toEqual([...a.entries()]);
  });

  it("uses per-concept parameters", () => {
    const easy = { ...DEFAULT_BKT, pInit: 0.9 };
    const st = replay([attempt("c9", true, T0)], (id) => (id === "c9" ? easy : DEFAULT_BKT)).get(
      "c9",
    )!;
    expect(st.mastered).toBe(true);
  });

  it("sorts by time, then id", () => {
    const x = { id: "b", answeredAt: 1 };
    const y = { id: "a", answeredAt: 1 };
    const z = { id: "c", answeredAt: 0 };
    expect(sortAttempts([x, y, z]).map((a) => a.id)).toEqual(["c", "a", "b"]);
  });
});

describe("recommend", () => {
  const path: PathConcept[] = [
    { id: "a", slug: "a", subject: "m", prerequisites: [], available: true },
    { id: "b", slug: "b", subject: "m", prerequisites: ["a"], available: true },
    { id: "c", slug: "c", subject: "m", prerequisites: ["b"], available: true },
    { id: "x", slug: "x", subject: "s", prerequisites: ["hidden"], available: true },
    { id: "hidden", slug: "hidden", subject: "s", prerequisites: [], available: false },
  ];

  it("starts with the first lesson of each subject", () => {
    const recs = recommend(path, new Map(), new Set(), T0);
    expect(recs).toEqual([
      { kind: "next", conceptId: "a", slug: "a" },
      { kind: "next", conceptId: "x", slug: "x" },
    ]);
  });

  it("unlocks the next concept once the prerequisite is known or its lesson is done", () => {
    const states = replay([attempt("a", true, T0), attempt("a", true, T0 + 1)]);
    expect(recommend(path, states, new Set(), T0)[0]).toMatchObject({ kind: "next", slug: "b" });
    expect(recommend(path, new Map(), new Set(["a"]), T0)[0]).toMatchObject({ slug: "b" });
  });

  it("puts due reviews first, then weak areas", () => {
    const log = [
      ...[0, 1, 2].map((i) => attempt("a", true, T0 + i)),
      ...[0, 1, 2].map((i) => attempt("b", false, T0 + 10 + i)),
    ];
    const recs = recommend(path, replay(log), new Set(["a", "b"]), T0 + 2 * DAY_MS);
    // c is not offered: its prerequisite b is weak even though b's lesson was finished.
    expect(recs.map((r) => [r.kind, r.slug])).toEqual([
      ["review", "a"],
      ["weak", "b"],
      ["next", "x"],
    ]);
    expect(recommend(path, replay(log), new Set(), T0, 1)).toHaveLength(1);
  });
});

describe("question selection", () => {
  const qs = [
    { id: "q1", conceptId: "a", difficulty: 0.2, check: true },
    { id: "q2", conceptId: "a", difficulty: 0.5, check: true },
    { id: "q3", conceptId: "a", difficulty: 0.9, check: false },
    { id: "q4", conceptId: "b", difficulty: 0.4, check: true },
    { id: "q5", conceptId: "c", difficulty: 0.6, check: false },
  ];

  it("placement takes one middle-difficulty check question per concept", () => {
    const picked = pickPlacement([
      { conceptId: "a", questions: qs.filter((q) => q.conceptId === "a") },
      { conceptId: "b", questions: qs.filter((q) => q.conceptId === "b") },
      { conceptId: "c", questions: qs.filter((q) => q.conceptId === "c") },
    ]);
    expect(picked.map((q) => q.id)).toEqual(["q2", "q4"]);
  });

  it("placement spreads evenly when there are more concepts than questions allowed", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      conceptId: `k${i}`,
      questions: [{ id: `k${i}q`, conceptId: `k${i}`, difficulty: 0.5, check: true }],
    }));
    expect(pickPlacement(many, 4).map((q) => q.conceptId)).toEqual(["k0", "k2", "k5", "k7"]);
  });

  it("practice matches difficulty to P(known), avoids recent right answers, and cycles concepts", () => {
    expect(targetDifficulty(0)).toBe(0.2);
    expect(targetDifficulty(1)).toBe(0.8);
    const beginner = pickPractice(["a"], qs, new Map(), new Set(), 1);
    expect(beginner[0].id).toBe("q1");
    const avoid = pickPractice(["a"], qs, new Map(), new Set(["q1"]), 1);
    expect(avoid[0].id).toBe("q2");
    const mixed = pickPractice(["a", "b", "zz"], qs, new Map(), new Set(), 5);
    expect(mixed.map((q) => q.id)).toEqual(["q1", "q4", "q2", "q3"]);
    const states = replay([0, 1, 2].map((i) => attempt("a", true, T0 + i)));
    expect(pickPractice(["a"], qs, states, new Set(), 1)[0].id).toBe("q3");
  });
});

describe("rewards", () => {
  it("gives XP for lessons and practice", () => {
    expect(xpForLessonCheck(3, true)).toBe(XP.lessonBase + 3 * XP.lessonPerCorrect);
    expect(xpForLessonCheck(3, false)).toBe(XP.lessonRepeat);
    expect(xpForPractice(4)).toBe(8);
  });

  it("uses the Indian calendar day", () => {
    expect(dayKey(Date.UTC(2026, 10, 18, 18, 29))).toBe("2026-11-18"); // 23:59 IST
    expect(dayKey(Date.UTC(2026, 10, 18, 18, 31))).toBe("2026-11-19"); // 00:01 IST
  });

  it("counts current and best streaks", () => {
    const days = [
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
      "2026-11-10",
      "2026-11-11",
      "2026-11-11",
    ];
    expect(streaks(days, "2026-11-11")).toEqual({ current: 2, best: 3 });
    expect(streaks(days, "2026-11-12")).toEqual({ current: 2, best: 3 }); // still alive today
    expect(streaks(days, "2026-11-13")).toEqual({ current: 2, best: 3 }); // yesterday was a rest day
    expect(streaks(days, "2026-11-14")).toEqual({ current: 0, best: 3 }); // two days off
    expect(streaks([], "2026-11-13")).toEqual({ current: 0, best: 0 });
    expect(streaks(["2026-10-31", "2026-11-01"], "2026-11-01").current).toBe(2); // across months
    // One rest day inside a run keeps it going but isn't counted; two in a row end it.
    expect(streaks(["2026-11-01", "2026-11-02", "2026-11-04", "2026-11-05"], "2026-11-05")).toEqual(
      { current: 4, best: 4 },
    );
    expect(streaks(["2026-11-01", "2026-11-02", "2026-11-05", "2026-11-06"], "2026-11-06")).toEqual(
      { current: 2, best: 2 },
    );
  });

  it("evaluates every badge rule type", () => {
    const stats: LearnerStats = {
      lessonsCompleted: 1,
      bestStreak: 7,
      conceptsMastered: 5,
      masteredBySubject: { maths: 5 },
      questionsCorrect: 49,
      placementDone: 1,
    };
    expect(newBadges(BADGES, stats, new Set(["first_lesson"]))).toEqual([
      "found_my_level",
      "first_mastery",
      "streak_7",
      "maths_explorer",
    ]);
    expect(
      ruleValue({ type: "subject_concepts_mastered", subject: "science", gte: 1 }, stats),
    ).toBe(0);
    expect(earned({ type: "questions_correct", gte: 50 }, stats)).toBe(false);
  });
});

describe("database rows", () => {
  it("maps attempts and mastery to and from Postgres shapes", () => {
    const a = fromAttemptRow({
      id: "id1",
      question_id: "q",
      concept_id: "c",
      correct: true,
      context: "placement",
      answered_at: "2026-11-18T04:30:00.000Z",
    });
    expect(a).toEqual({
      id: "id1",
      questionId: "q",
      conceptId: "c",
      correct: true,
      context: "placement",
      answeredAt: T0,
    });
    const st = replay([0, 1, 2].map((i) => attempt("c", true, T0 + i))).get("c")!;
    expect(toMasteryRow("p", st)).toMatchObject({
      profile_id: "p",
      concept_id: "c",
      n_attempts: 3,
      sr_interval_days: 1,
    });
    expect(toMasteryRow("p", { ...st, review: null }).next_review_at).toBeNull();
    const f = Math.fround;
    expect(
      bktParamsFromRow({
        bkt_p_init: f(0.2),
        bkt_p_transit: f(0.15),
        bkt_p_slip: f(0.1),
        bkt_p_guess: f(0.2),
      }),
    ).toEqual(DEFAULT_BKT);
  });
});
