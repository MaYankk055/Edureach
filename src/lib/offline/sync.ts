import type { LocalAttempt } from "@/lib/content/types";
import { db, type LocalProfile, type LocalXpEvent } from "@/lib/db";

/**
 * Sync queue (FR-OFF-3, ADR-0010). Attempts and XP events are append-only and keyed by client
 * UUIDv7 ids; the server inserts with ON CONFLICT DO NOTHING, so sending a row twice (after a
 * lost reply, a crash or a retry) never creates a duplicate. Mastery is never sent: the server
 * recomputes it from attempts with the shared engine. Only profiles with guardian consent sync.
 */

export const BATCH = 100;

export interface AttemptRowOut {
  id: string;
  profile_id: string;
  question_id: string;
  context: LocalAttempt["context"];
  correct: boolean;
  response: unknown;
  time_ms: number | null;
  answered_at: string;
}

export interface XpRowOut {
  id: string;
  profile_id: string;
  reason: LocalXpEvent["reason"];
  amount: number;
  at: string;
}

/** Where rows go. Supabase in the app; Postgres directly in tests. */
export interface SyncTarget {
  /** Inserts rows, ignoring ids that already exist. Rejects with `MissingQuestion` on an FK error. */
  insertAttempts(rows: AttemptRowOut[]): Promise<void>;
  insertXp(rows: XpRowOut[]): Promise<void>;
  /** Asks the server to recompute mastery from all attempts. */
  recomputeMastery(profileId: string): Promise<void>;
  /** Last-write-wins for settings (ADR-0010). */
  pushSettings(profile: LocalProfile): Promise<void>;
}

/** The server doesn't have the question yet (content not published there). */
export class MissingQuestion extends Error {}

export interface SyncResult {
  attempts: number;
  deferred: number;
  xp: number;
  skipped?: "no-consent";
}

function attemptRow(a: LocalAttempt): AttemptRowOut {
  return {
    id: a.id,
    profile_id: a.profileId,
    question_id: a.questionId,
    context: a.context,
    correct: a.correct,
    response: a.response ?? {},
    time_ms: a.timeMs === null ? null : Math.max(0, Math.min(3_600_000, Math.round(a.timeMs))),
    answered_at: new Date(a.answeredAt).toISOString(),
  };
}

/** Sends everything waiting for one learner. Safe to call at any time, including concurrently. */
export async function syncProfile(
  profile: LocalProfile,
  target: SyncTarget,
  { retryDeferred = false } = {},
): Promise<SyncResult> {
  if (profile.consent !== "granted" || !profile.synced || !profile.accountId) {
    return { attempts: 0, deferred: 0, xp: 0, skipped: "no-consent" };
  }
  const result: SyncResult = { attempts: 0, deferred: 0, xp: 0 };
  const states: (0 | 2)[] = retryDeferred ? [0, 2] : [0];

  for (const state of states) {
    for (;;) {
      const batch = await db()
        .attempts.where("[profileId+synced]")
        .equals([profile.id, state])
        .limit(BATCH)
        .toArray();
      if (!batch.length) break;
      batch.sort((a, b) => a.answeredAt - b.answeredAt);
      try {
        await target.insertAttempts(batch.map(attemptRow));
        await db().attempts.bulkUpdate(
          batch.map((a) => ({ key: a.id, changes: { synced: 1 as const } })),
        );
        result.attempts += batch.length;
      } catch (e) {
        if (!(e instanceof MissingQuestion)) throw e;
        // One by one, so a single missing question doesn't hold back the rest.
        for (const a of batch) {
          try {
            await target.insertAttempts([attemptRow(a)]);
            await db().attempts.update(a.id, { synced: 1 });
            result.attempts += 1;
          } catch (err) {
            if (!(err instanceof MissingQuestion)) throw err;
            await db().attempts.update(a.id, { synced: 2 });
            result.deferred += 1;
          }
        }
      }
      if (state === 2) break; // deferred rows: one pass per sync
    }
  }

  for (;;) {
    const batch = await db()
      .xpEvents.where("[profileId+synced]")
      .equals([profile.id, 0])
      .limit(BATCH)
      .toArray();
    if (!batch.length) break;
    await target.insertXp(
      batch.map((e) => ({
        id: e.id,
        profile_id: e.profileId,
        reason: e.reason,
        amount: e.amount,
        at: new Date(e.at).toISOString(),
      })),
    );
    await db().xpEvents.bulkUpdate(
      batch.map((e) => ({ key: e.id, changes: { synced: 1 as const } })),
    );
    result.xp += batch.length;
  }

  await target.pushSettings(profile);
  if (result.attempts) await target.recomputeMastery(profile.id);
  await db().kv.put({ key: `sync:${profile.id}`, value: { at: Date.now(), ...result } });
  return result;
}

/** What is waiting to be saved to the account. */
export async function pendingCounts(profileId: string) {
  const [attempts, deferred, xp] = await Promise.all([
    db().attempts.where("[profileId+synced]").equals([profileId, 0]).count(),
    db().attempts.where("[profileId+synced]").equals([profileId, 2]).count(),
    db().xpEvents.where("[profileId+synced]").equals([profileId, 0]).count(),
  ]);
  const last = (await db().kv.get(`sync:${profileId}`))?.value as { at: number } | undefined;
  return { attempts, deferred, xp, lastAt: last?.at ?? null };
}
