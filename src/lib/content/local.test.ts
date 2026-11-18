import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { UUID_RE } from "@/lib/ids";
import { recordAttempt, saveLessonResult } from "./local";

beforeEach(async () => {
  await db().attempts.clear();
  await db().lessonProgress.clear();
});

describe("learner activity on the device", () => {
  it("appends every attempt with its own UUIDv7", async () => {
    const base = {
      profileId: "p1",
      questionId: "q1",
      conceptId: "c1",
      context: "lesson_check" as const,
      response: { choice: 1 },
      timeMs: 1200,
    };
    const a = await recordAttempt({ ...base, correct: false });
    const b = await recordAttempt({ ...base, correct: true });
    expect(a.id).toMatch(UUID_RE);
    expect(a.id).not.toBe(b.id);
    const rows = await db().attempts.where("[profileId+conceptId]").equals(["p1", "c1"]).toArray();
    expect(rows.map((r) => r.correct)).toEqual([false, true]);
  });

  it("keeps the best lesson-check score", async () => {
    await saveLessonResult("p1", "g6-x", 2, 3);
    await saveLessonResult("p1", "g6-x", 1, 3);
    expect((await db().lessonProgress.get("p1:g6-x"))?.bestScore).toBe(2);
    await saveLessonResult("p1", "g6-x", 3, 3);
    expect((await db().lessonProgress.get("p1:g6-x"))?.bestScore).toBe(3);
  });

  it("keeps siblings' progress apart", async () => {
    await saveLessonResult("p1", "g6-x", 3, 3);
    await saveLessonResult("p2", "g6-x", 1, 3);
    expect(await db().lessonProgress.where("profileId").equals("p2").count()).toBe(1);
  });
});
