import Dexie, { type EntityTable } from "dexie";
import type { Locale } from "@/lib/i18n/config";
import type { LessonProgress, LocalAttempt } from "@/lib/content/types";
import type { XpReason } from "@/lib/engine/rewards";

/** Board codes match `public.boards.code`. */
export type BoardCode = "CBSE" | "GSEB" | "OTHER";

export interface ProfileSettings {
  font: "default" | "easy";
  contrast: "normal" | "high";
  textScale: 1 | 1.15 | 1.3;
  voiceFirst: boolean;
}

export const DEFAULT_SETTINGS: ProfileSettings = {
  font: "default",
  contrast: "normal",
  textScale: 1,
  voiceFirst: false,
};

/**
 * A learner profile stored on the device. Guest profiles have `accountId = null` and
 * never leave the device. A profile is written to the server only after guardian consent
 * (`consent = 'granted'`), via the `create_profile_with_consent` RPC.
 */
export interface LocalProfile {
  id: string; // uuidv7, same id on the server once synced
  nickname: string;
  avatar: string;
  gradeLevel: number | null; // 0 = Foundation Basics
  board: BoardCode | null;
  lang: Locale;
  accountId: string | null;
  consent: "none" | "granted";
  synced: boolean;
  pendingClassCode: string | null; // remembered offline / as guest, joined after consent
  pin: { hash: string; salt: string } | null;
  pinFailures: number;
  pinLastFailureAt: number;
  settings: ProfileSettings;
  settingsUpdatedAt: number; // last-write-wins clock (ADR-0010)
  createdAt: number;
}

/** Pending operations to push when online (populated from Phase 3 onwards). */
export interface SyncOp {
  id: string; // uuidv7 op id = server idempotency key
  type: string;
  payload: unknown;
  attempts: number;
  createdAt: number;
}

export interface KV {
  key: string;
  value: unknown;
}

/** XP earned, append-only (mirrors `public.xp_events`). */
export interface LocalXpEvent {
  id: string; // uuidv7
  profileId: string;
  reason: XpReason;
  amount: number;
  at: number;
  /** 0 = waiting to sync, 1 = on the server. */
  synced?: 0 | 1;
}

/** A badge awarded to a learner (mirrors `public.user_badges`). */
export interface LocalBadge {
  id: string; // `${profileId}:${code}`
  profileId: string;
  code: string;
  awardedAt: number;
}

export class EduReachDB extends Dexie {
  profiles!: EntityTable<LocalProfile, "id">;
  syncQueue!: EntityTable<SyncOp, "id">;
  kv!: EntityTable<KV, "key">;
  /** Append-only answer log (ADR-0010); pushed to `public.attempts` by the sync queue (Phase 5). */
  attempts!: EntityTable<LocalAttempt, "id">;
  lessonProgress!: EntityTable<LessonProgress, "id">;
  xpEvents!: EntityTable<LocalXpEvent, "id">;
  badges!: EntityTable<LocalBadge, "id">;

  constructor(name = "edureach") {
    super(name);
    this.version(1).stores({
      profiles: "id, accountId, createdAt",
      syncQueue: "id, type, createdAt",
      kv: "key",
    });
    // Phase 2: lesson player. Lesson content itself is cached by the service worker.
    this.version(2).stores({
      attempts: "id, profileId, questionId, [profileId+conceptId], answeredAt",
      lessonProgress: "id, profileId",
    });
    // Phase 3: learning engine rewards. Mastery is not stored; it is recomputed from attempts.
    this.version(3).stores({
      xpEvents: "id, profileId, at",
      badges: "id, profileId",
    });
    // Phase 5: sync queue. Unsynced rows are found by [profileId+synced].
    this.version(4)
      .stores({
        attempts:
          "id, profileId, questionId, [profileId+conceptId], [profileId+synced], answeredAt",
        xpEvents: "id, profileId, at, [profileId+synced]",
      })
      .upgrade(async (tx) => {
        await tx
          .table("attempts")
          .toCollection()
          .modify((a: { synced?: number }) => {
            a.synced ??= 0;
          });
        await tx
          .table("xpEvents")
          .toCollection()
          .modify((e: { synced?: number }) => {
            e.synced ??= 0;
          });
      });
  }
}

let _db: EduReachDB | null = null;

/** Lazily created so server rendering never touches IndexedDB. */
export function db(): EduReachDB {
  if (!_db) _db = new EduReachDB();
  return _db;
}
