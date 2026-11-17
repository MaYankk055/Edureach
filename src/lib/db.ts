import Dexie, { type EntityTable } from "dexie";
import type { Locale } from "@/lib/i18n/config";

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

export class EduReachDB extends Dexie {
  profiles!: EntityTable<LocalProfile, "id">;
  syncQueue!: EntityTable<SyncOp, "id">;
  kv!: EntityTable<KV, "key">;

  constructor(name = "edureach") {
    super(name);
    this.version(1).stores({
      profiles: "id, accountId, createdAt",
      syncQueue: "id, type, createdAt",
      kv: "key",
    });
  }
}

let _db: EduReachDB | null = null;

/** Lazily created so server rendering never touches IndexedDB. */
export function db(): EduReachDB {
  if (!_db) _db = new EduReachDB();
  return _db;
}
