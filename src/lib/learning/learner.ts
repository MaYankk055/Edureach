"use client";

import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type LocalBadge, type LocalXpEvent } from "@/lib/db";
import type { Catalog, LessonProgress, LocalAttempt } from "@/lib/content/types";
import {
  BADGES,
  dayKey,
  newBadges,
  replay,
  streaks,
  XP,
  type ConceptState,
  type EngineAttempt,
  type LearnerStats,
  type XpReason,
} from "@/lib/engine";
import { uuidv7 } from "@/lib/ids";
import { useNow } from "@/lib/use-now";

/** Device attempt → engine attempt (the server maps its rows with `fromAttemptRow`). */
export function toEngineAttempt(a: LocalAttempt): EngineAttempt {
  return {
    id: a.id,
    conceptId: a.conceptId,
    questionId: a.questionId,
    correct: a.correct,
    answeredAt: a.answeredAt,
    context: a.context,
  };
}

const placementKey = (profileId: string) => `placement:${profileId}`;

export interface PlacementStatus {
  status: "done" | "skipped";
  at: number;
}

export interface LearnerSnapshot {
  attempts: LocalAttempt[];
  progress: LessonProgress[];
  xpEvents: LocalXpEvent[];
  badges: LocalBadge[];
  placement: PlacementStatus | null;
}

export async function loadLearner(profileId: string): Promise<LearnerSnapshot> {
  const [attempts, progress, xpEvents, badges, kv] = await Promise.all([
    db().attempts.where("profileId").equals(profileId).toArray(),
    db().lessonProgress.where("profileId").equals(profileId).toArray(),
    db().xpEvents.where("profileId").equals(profileId).toArray(),
    db().badges.where("profileId").equals(profileId).toArray(),
    db().kv.get(placementKey(profileId)),
  ]);
  return {
    attempts,
    progress,
    xpEvents,
    badges,
    placement: (kv?.value as PlacementStatus) ?? null,
  };
}

export interface LearnerView extends LearnerSnapshot {
  states: Map<string, ConceptState>;
  completed: Set<string>;
  xp: number;
  streak: { current: number; best: number };
  stats: LearnerStats;
  recentlyCorrect: Set<string>;
}

/** Everything the screens need, derived from the stored log. `subjectOf` maps concept id → subject code. */
export function summarise(
  snap: LearnerSnapshot,
  now: number,
  subjectOf: (conceptId: string) => string | undefined = () => undefined,
): LearnerView {
  const engineAttempts = snap.attempts.map(toEngineAttempt);
  const states = replay(engineAttempts);
  const streak = streaks(
    snap.attempts.map((a) => dayKey(a.answeredAt)),
    dayKey(now),
  );
  const masteredBySubject: Record<string, number> = {};
  let conceptsMastered = 0;
  let questionsCorrect = 0;
  for (const s of states.values()) {
    questionsCorrect += s.nCorrect;
    if (!s.mastered) continue;
    conceptsMastered += 1;
    const subject = subjectOf(s.conceptId);
    if (subject) masteredBySubject[subject] = (masteredBySubject[subject] ?? 0) + 1;
  }
  const day = 24 * 60 * 60 * 1000;
  return {
    ...snap,
    states,
    completed: new Set(snap.progress.map((p) => p.conceptSlug)),
    xp: snap.xpEvents.reduce((n, e) => n + e.amount, 0),
    streak,
    stats: {
      lessonsCompleted: snap.progress.length,
      bestStreak: streak.best,
      conceptsMastered,
      masteredBySubject,
      questionsCorrect,
      placementDone: snap.placement?.status === "done" ? 1 : 0,
    },
    recentlyCorrect: new Set(
      snap.attempts.filter((a) => a.correct && now - a.answeredAt < day).map((a) => a.questionId),
    ),
  };
}

/** Concept id → subject code, from the catalog. */
export function subjectIndex(catalog: Catalog | null): (conceptId: string) => string | undefined {
  const map = new Map<string, string>();
  for (const s of catalog?.subjects ?? []) {
    for (const ch of s.chapters) for (const c of ch.concepts) map.set(c.id, s.code);
  }
  return (id) => map.get(id);
}

/** Live learner view; undefined while IndexedDB loads. */
export function useLearner(profileId: string | undefined, catalog: Catalog | null = null) {
  const snap = useLiveQuery(() => (profileId ? loadLearner(profileId) : undefined), [profileId]);
  const now = useNow();
  return useMemo(
    () => (snap ? summarise(snap, now, subjectIndex(catalog)) : undefined),
    [snap, now, catalog],
  );
}

export async function addXp(profileId: string, reason: XpReason, amount: number, at = Date.now()) {
  if (amount <= 0) return;
  const event: LocalXpEvent = {
    id: uuidv7(at),
    profileId,
    reason,
    amount: Math.min(500, amount),
    at,
    synced: 0,
  };
  await db().xpEvents.add(event);
}

export async function setPlacement(
  profileId: string,
  status: PlacementStatus["status"],
  at = Date.now(),
) {
  await db().kv.put({
    key: placementKey(profileId),
    value: { status, at } satisfies PlacementStatus,
  });
}

/**
 * After a session: one streak bonus per active day, and any badges now earned (each with XP).
 * Returns the codes of new badges so the screen can celebrate them.
 */
export async function settleRewards(
  profileId: string,
  catalog: Catalog | null,
  now = Date.now(),
): Promise<string[]> {
  // One transaction, so two tabs finishing at once can't both award the same badge or bonus.
  const d = db();
  return d.transaction("rw", [d.attempts, d.lessonProgress, d.xpEvents, d.badges, d.kv], () =>
    settleInTransaction(profileId, catalog, now),
  );
}

async function settleInTransaction(profileId: string, catalog: Catalog | null, now: number) {
  const view = summarise(await loadLearner(profileId), now, subjectIndex(catalog));
  const today = dayKey(now);
  const activeToday = view.attempts.some((a) => dayKey(a.answeredAt) === today);
  const bonusToday = view.xpEvents.some((e) => e.reason === "streak" && dayKey(e.at) === today);
  if (activeToday && !bonusToday && view.streak.current > 1) {
    await addXp(profileId, "streak", XP.streakDay, now);
  }
  const owned = new Set(view.badges.map((b) => b.code));
  const fresh = newBadges(BADGES, view.stats, owned);
  for (const code of fresh) {
    await db().badges.put({ id: `${profileId}:${code}`, profileId, code, awardedAt: now });
    await addXp(profileId, "badge", XP.badge, now);
  }
  return fresh;
}
