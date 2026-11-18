"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { LocalProfile } from "@/lib/db";
import { MissingQuestion, type SyncTarget } from "./sync";

/** The app's sync target: inserts under the learner's own session, so RLS applies (consent). */
export function supabaseTarget(sb: SupabaseClient, token: string): SyncTarget {
  return {
    async insertAttempts(rows) {
      const { error } = await sb
        .from("attempts")
        .upsert(rows, { onConflict: "id", ignoreDuplicates: true });
      if (error?.code === "23503") throw new MissingQuestion(error.message);
      if (error) throw new Error(`attempts: ${error.message}`);
    },
    async insertXp(rows) {
      const { error } = await sb
        .from("xp_events")
        .upsert(rows, { onConflict: "id", ignoreDuplicates: true });
      if (error) throw new Error(`xp_events: ${error.message}`);
    },
    async recomputeMastery(profileId) {
      const res = await fetch("/api/sync/mastery", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ profileId }),
      });
      if (!res.ok) throw new Error(`mastery: HTTP ${res.status}`);
    },
    async pushSettings(profile: LocalProfile) {
      const at = new Date(profile.settingsUpdatedAt).toISOString();
      const { error } = await sb
        .from("profiles")
        .update({ settings: profile.settings, settings_updated_at: at })
        .eq("id", profile.id)
        .lt("settings_updated_at", at);
      if (error) throw new Error(`settings: ${error.message}`);
    },
  };
}
