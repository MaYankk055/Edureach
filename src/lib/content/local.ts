"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { uuidv7 } from "@/lib/ids";
import type { AttemptContext, LessonProgress, LocalAttempt } from "./types";

/**
 * Learner activity kept on the device. Attempts are append-only with client UUIDv7 ids, so the
 * Phase 5 sync queue can push them to `public.attempts` without duplicates (ADR-0010).
 */
export async function recordAttempt(input: {
  profileId: string;
  questionId: string;
  conceptId: string;
  context: AttemptContext;
  correct: boolean;
  response: unknown;
  timeMs: number | null;
}): Promise<LocalAttempt> {
  const attempt: LocalAttempt = { id: uuidv7(), answeredAt: Date.now(), synced: 0, ...input };
  await db().attempts.add(attempt);
  return attempt;
}

/** Saves a finished lesson check, keeping the best score. */
export async function saveLessonResult(
  profileId: string,
  conceptSlug: string,
  score: number,
  total: number,
): Promise<LessonProgress> {
  const id = `${profileId}:${conceptSlug}`;
  return db().transaction("rw", db().lessonProgress, async () => {
    const prev = await db().lessonProgress.get(id);
    const row: LessonProgress = {
      id,
      profileId,
      conceptSlug,
      completedAt: Date.now(),
      bestScore: Math.max(score, prev?.bestScore ?? 0),
      total,
    };
    await db().lessonProgress.put(row);
    return row;
  });
}

/** Finished lessons for a learner, keyed by concept slug. Undefined while loading. */
export function useLessonProgress(profileId: string | undefined) {
  return useLiveQuery(async () => {
    if (!profileId) return new Map<string, LessonProgress>();
    const rows = await db().lessonProgress.where("profileId").equals(profileId).toArray();
    return new Map(rows.map((r) => [r.conceptSlug, r]));
  }, [profileId]);
}
