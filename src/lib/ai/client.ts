"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { db, type LocalProfile } from "@/lib/db";
import { dayKey } from "@/lib/engine/rewards";
import type { Locale } from "@/lib/i18n/config";
import { getSupabase } from "@/lib/supabase/client";
import type { AiTool, Citation } from "./types";

/**
 * Browser side of the AI tools. AI help needs a connection, an account and guardian consent
 * (no learner text leaves the device before consent, ADR-0014); otherwise each tool falls back
 * to its offline version (FR-AI table).
 */
export type AiMode = "online" | "offline" | "guest" | "consent";

export function aiMode(profile: LocalProfile, online: boolean, signedIn: boolean): AiMode {
  if (!online) return "offline";
  if (!signedIn || !getSupabase()) return "guest";
  if (profile.consent !== "granted" || !profile.synced) return "consent";
  return "online";
}

export interface AiAnswer {
  kind: "answer";
  text: string;
  data?: unknown;
  citations: Citation[];
  chatId: string;
  messageId: string;
  usage: { used: number; limit: number };
}

export type AiResult =
  | AiAnswer
  | { kind: "refusal"; text: string; category: string }
  | { kind: "error"; status: number; error: string; usage?: { used: number; limit: number } };

const usageKey = (profileId: string) => `ai-usage:${profileId}:${dayKey(Date.now())}`;

export async function callAi(input: {
  tool: AiTool;
  profileId: string;
  lang: Locale;
  chatId?: string | null;
  messages: { role: "user" | "assistant"; content: string }[];
  answerWanted?: boolean;
  image?: { mediaType: "image/jpeg"; base64: string } | null;
}): Promise<AiResult> {
  const sb = getSupabase();
  const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
  let res: Response;
  try {
    res = await fetch("/api/ai", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(input),
    });
  } catch {
    return { kind: "error", status: 0, error: "offline" };
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const usage = body.usage as { used: number; limit: number } | undefined;
  if (usage)
    await db().kv.put({
      key: usageKey(input.profileId),
      value: { used: usage.used, limit: usage.limit },
    });
  if (!res.ok)
    return {
      kind: "error",
      status: res.status,
      error: String(body.error ?? res.statusText),
      usage,
    };
  return body as AiResult;
}

/** Today's AI usage as last reported by the server (the meter works offline too). */
export function useAiUsage(profileId: string | undefined, fallbackLimit: number) {
  return useLiveQuery(
    async () => {
      if (!profileId) return { used: 0, limit: fallbackLimit };
      const row = await db().kv.get(usageKey(profileId));
      return (
        (row?.value as { used: number; limit: number } | undefined) ?? {
          used: 0,
          limit: fallbackLimit,
        }
      );
    },
    [profileId, fallbackLimit],
    { used: 0, limit: fallbackLimit },
  );
}

/** Thumbs up/down or a report on an AI answer (`public.feedback`, consent required by RLS). */
export async function sendFeedback(
  profileId: string,
  messageId: string,
  rating: 1 | -1 | null,
  reportReason?: "wrong" | "unsafe" | "confusing" | "other",
) {
  const sb = getSupabase();
  if (!sb) return false;
  const { uuidv7 } = await import("@/lib/ids");
  const { error } = await sb.from("feedback").insert({
    id: uuidv7(),
    profile_id: profileId,
    target_type: "message",
    target_id: messageId,
    rating,
    report_reason: reportReason ?? null,
  });
  return !error;
}
