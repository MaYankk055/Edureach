import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Catalog, LocalAttempt } from "@/lib/content/types";
import { db } from "@/lib/db";
import { XP } from "@/lib/engine";
import { uuidv7 } from "@/lib/ids";
import {
  addXp,
  loadLearner,
  setPlacement,
  settleRewards,
  subjectIndex,
  summarise,
} from "./learner";
import { lessonGrade, pathForGrade, recommendationHref, sessionLang } from "./path";

const P = "p-learner";
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 10, 5, 0); // 10:30 IST

const catalog: Catalog = {
  version: "v",
  sources: {},
  subjects: [
    {
      key: "cbse-6-maths",
      id: "s",
      board: "CBSE",
      grade: 6,
      code: "maths",
      name: { en: "Maths", hi: "गणित", gu: "ગણિત" },
      sort: 1,
      chapters: [
        {
          key: "ch",
          id: "ch",
          number: 1,
          title: { en: "Ch", hi: "Ch", gu: "Ch" },
          ncertRef: null,
          source: "x",
          packBytes: { en: 1000 },
          concepts: [
            {
              slug: "a",
              id: "ca",
              title: { en: "A", hi: "A", gu: "A" },
              estMinutes: 5,
              prerequisites: [],
              published: ["en"],
            },
            {
              slug: "b",
              id: "cb",
              title: { en: "B", hi: "B", gu: "B" },
              estMinutes: 5,
              prerequisites: ["a"],
              published: [],
            },
          ],
        },
      ],
    },
  ],
};

const attempt = (conceptId: string, correct: boolean, at: number, q: string): LocalAttempt => ({
  id: uuidv7(at),
  profileId: P,
  questionId: q,
  conceptId,
  context: "practice",
  correct,
  response: {},
  timeMs: 1000,
  answeredAt: at,
});

beforeEach(async () => {
  await Promise.all([
    db().attempts.clear(),
    db().xpEvents.clear(),
    db().badges.clear(),
    db().lessonProgress.clear(),
    db().kv.clear(),
  ]);
});

describe("learner summary and rewards", () => {
  it("summarises mastery, XP, streak and per-subject counts", async () => {
    await db().attempts.bulkAdd([
      attempt("ca", true, T0, "q1"),
      attempt("ca", true, T0 + 60_000, "q2"),
      attempt("ca", true, T0 + DAY, "q3"),
    ]);
    await addXp(P, "quiz", 6, T0);
    await addXp(P, "quiz", 0, T0); // ignored
    const v = summarise(await loadLearner(P), T0 + DAY, subjectIndex(catalog));
    expect(v.states.get("ca")?.mastered).toBe(true);
    expect(v.stats).toMatchObject({
      conceptsMastered: 1,
      masteredBySubject: { maths: 1 },
      questionsCorrect: 3,
    });
    expect(v.xp).toBe(6);
    expect(v.streak).toEqual({ current: 2, best: 2 });
    expect([...v.recentlyCorrect].sort()).toEqual(["q2", "q3"]); // within the last 24 hours
  });

  it("awards each badge once, with XP, and one streak bonus per day", async () => {
    await db().attempts.bulkAdd([
      attempt("ca", true, T0, "q1"),
      attempt("ca", true, T0 + DAY, "q2"),
      attempt("ca", true, T0 + DAY + 60_000, "q3"),
    ]);
    await db().lessonProgress.put({
      id: `${P}:a`,
      profileId: P,
      conceptSlug: "a",
      completedAt: T0,
      bestScore: 3,
      total: 3,
    });
    await setPlacement(P, "done", T0);
    const first = await settleRewards(P, catalog, T0 + DAY + 120_000);
    expect(first).toEqual(["first_lesson", "found_my_level", "first_mastery"]);
    expect(await settleRewards(P, catalog, T0 + DAY + 180_000)).toEqual([]);
    const v = summarise(await loadLearner(P), T0 + DAY + 200_000);
    expect(v.xpEvents.filter((e) => e.reason === "streak")).toHaveLength(1);
    expect(v.xp).toBe(3 * XP.badge + XP.streakDay);
    expect(v.placement?.status).toBe("done");
  });

  it("gives no streak bonus on the first day", async () => {
    await db().attempts.add(attempt("ca", true, T0, "q1"));
    await settleRewards(P, null, T0 + 1000);
    expect((await loadLearner(P)).xpEvents.filter((e) => e.reason === "streak")).toHaveLength(0);
  });
});

describe("learning path", () => {
  it("lists a class's concepts in order with what is available", () => {
    const path = pathForGrade(catalog, 6, "hi");
    expect(path.map((e) => [e.slug, e.available, e.subject])).toEqual([
      ["a", true, "cbse-6-maths"],
      ["b", false, "cbse-6-maths"],
    ]);
    expect(lessonGrade(0)).toBe(1);
    expect(lessonGrade(null)).toBe(1);
    expect(lessonGrade(7)).toBe(7);
  });

  it("links recommendations and picks a session language", () => {
    expect(recommendationHref({ kind: "next", conceptId: "ca", slug: "a" })).toBe("/lesson?c=a");
    expect(recommendationHref({ kind: "weak", conceptId: "ca", slug: "a", pKnown: 0.1 })).toBe(
      "/practice?c=a",
    );
    expect(recommendationHref({ kind: "review", conceptId: "ca", slug: "a", overdueMs: 1 })).toBe(
      "/practice?mode=review",
    );
    const concepts = catalog.subjects[0].chapters[0].concepts;
    expect(sessionLang(concepts, "gu")).toBe("en");
    expect(sessionLang([{ ...concepts[0], published: ["hi"] }], "gu")).toBe("hi");
    expect(sessionLang([concepts[1]], "gu")).toBeNull();
  });
});
