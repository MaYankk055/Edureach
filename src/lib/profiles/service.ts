import type { SupabaseClient } from "@supabase/supabase-js";
import {
  db,
  DEFAULT_SETTINGS,
  type BoardCode,
  type LocalProfile,
  type ProfileSettings,
} from "@/lib/db";
import { uuidv7 } from "@/lib/ids";
import { hashPin, lockoutRemaining, verifyPin } from "@/lib/pin";
import type { Locale } from "@/lib/i18n/config";
import { CONSENT_POLICY_VERSION } from "@/lib/supabase/client";

export const AVATARS = ["sun", "moon", "star", "leaf", "fish", "bird", "flower", "tree"] as const;
export type Avatar = (typeof AVATARS)[number];

/** Join codes: 6 chars from an alphabet without 0/O/1/I (matches generate_join_code()). */
export const JOIN_CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
export const normaliseJoinCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, "");

export interface NewProfileInput {
  nickname: string;
  avatar: string;
  gradeLevel: number | null;
  board: BoardCode | null;
  lang: Locale;
  pin?: string | null;
  classCode?: string | null;
  accountId?: string | null;
}

export async function createLocalProfile(input: NewProfileInput): Promise<LocalProfile> {
  const nickname = input.nickname.trim();
  if (nickname.length < 1 || nickname.length > 40) throw new Error("nickname length");
  const code = input.classCode ? normaliseJoinCode(input.classCode) : null;
  const profile: LocalProfile = {
    id: uuidv7(),
    nickname,
    avatar: input.avatar,
    gradeLevel: input.gradeLevel,
    board: input.board,
    lang: input.lang,
    accountId: input.accountId ?? null,
    consent: "none",
    synced: false,
    pendingClassCode: code && JOIN_CODE_RE.test(code) ? code : null,
    pin: input.pin ? await hashPin(input.pin) : null,
    pinFailures: 0,
    pinLastFailureAt: 0,
    settings: { ...DEFAULT_SETTINGS },
    settingsUpdatedAt: Date.now(),
    createdAt: Date.now(),
  };
  await db().profiles.add(profile);
  return profile;
}

export function listProfiles() {
  return db().profiles.orderBy("createdAt").toArray();
}

export type PinCheck = { ok: true } | { ok: false; lockedMs: number; triesLeft: number };

/** Verify a profile PIN, tracking failures for a short lockout. */
export async function checkPin(
  profileId: string,
  pin: string,
  now = Date.now(),
): Promise<PinCheck> {
  const p = await db().profiles.get(profileId);
  if (!p) throw new Error("profile not found");
  if (!p.pin) return { ok: true };
  const locked = lockoutRemaining(p.pinFailures, p.pinLastFailureAt, now);
  if (locked > 0) return { ok: false, lockedMs: locked, triesLeft: 0 };

  // A completed lockout resets the counter.
  const failuresBefore = p.pinFailures >= 5 ? 0 : p.pinFailures;
  if (await verifyPin(pin, p.pin)) {
    await db().profiles.update(profileId, { pinFailures: 0, pinLastFailureAt: 0 });
    return { ok: true };
  }
  const failures = failuresBefore + 1;
  await db().profiles.update(profileId, { pinFailures: failures, pinLastFailureAt: now });
  return {
    ok: false,
    lockedMs: lockoutRemaining(failures, now, now),
    triesLeft: Math.max(0, 5 - failures),
  };
}

export async function setPin(profileId: string, pin: string | null) {
  await db().profiles.update(profileId, {
    pin: pin ? await hashPin(pin) : null,
    pinFailures: 0,
    pinLastFailureAt: 0,
  });
}

export async function updateSettings(profileId: string, patch: Partial<ProfileSettings>) {
  const p = await db().profiles.get(profileId);
  if (!p) return;
  await db().profiles.update(profileId, {
    settings: { ...p.settings, ...patch },
    settingsUpdatedAt: Date.now(),
  });
}

export async function updateProfile(
  profileId: string,
  patch: Partial<Pick<LocalProfile, "lang" | "gradeLevel" | "board" | "nickname" | "avatar">>,
) {
  await db().profiles.update(profileId, patch);
}

export async function deleteLocalProfile(profileId: string) {
  await db().profiles.delete(profileId);
}

export type SyncResult = { ok: true; joinedClass: boolean } | { ok: false; error: string };

/**
 * Save a profile to the signed-in account after the guardian has given consent.
 * Also joins a remembered class code. Safe to retry (server upserts by id).
 */
export async function saveProfileWithConsent(
  supabase: SupabaseClient,
  profileId: string,
  accountId: string,
): Promise<SyncResult> {
  const p = await db().profiles.get(profileId);
  if (!p) return { ok: false, error: "not_found" };
  const { error } = await supabase.rpc("create_profile_with_consent", {
    p_id: p.id,
    p_nickname: p.nickname,
    p_avatar: p.avatar,
    p_grade: p.gradeLevel,
    p_board_code: p.board,
    p_lang: p.lang,
    p_policy_version: CONSENT_POLICY_VERSION,
  });
  if (error) return { ok: false, error: error.message };
  await db().profiles.update(p.id, { accountId, consent: "granted", synced: true });

  let joinedClass = false;
  if (p.pendingClassCode) {
    const res = await supabase.rpc("join_class", { p_code: p.pendingClassCode, p_profile: p.id });
    joinedClass = !res.error;
    if (!res.error) await db().profiles.update(p.id, { pendingClassCode: null });
  }
  return { ok: true, joinedClass };
}

interface ServerProfileRow {
  id: string;
  nickname: string;
  avatar: string;
  grade_level: number | null;
  lang: Locale;
  consent_status: string;
  boards: { code: BoardCode } | null;
}

/** Pull the account's server profiles onto this device (e.g. a new phone). PINs stay local. */
export async function pullServerProfiles(supabase: SupabaseClient, accountId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, nickname, avatar, grade_level, lang, consent_status, boards(code)")
    .eq("account_id", accountId)
    .returns<ServerProfileRow[]>();
  if (error || !data) return 0;
  let added = 0;
  for (const row of data) {
    const existing = await db().profiles.get(row.id);
    if (existing) continue;
    await db().profiles.add({
      id: row.id,
      nickname: row.nickname,
      avatar: row.avatar,
      gradeLevel: row.grade_level,
      board: row.boards?.code ?? null,
      lang: row.lang,
      accountId,
      consent: row.consent_status === "granted" ? "granted" : "none",
      synced: true,
      pendingClassCode: null,
      pin: null,
      pinFailures: 0,
      pinLastFailureAt: 0,
      settings: { ...DEFAULT_SETTINGS },
      settingsUpdatedAt: 0,
      createdAt: Date.now(),
    });
    added++;
  }
  return added;
}
