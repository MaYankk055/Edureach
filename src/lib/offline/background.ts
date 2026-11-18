"use client";

import { useEffect } from "react";
import type { Catalog } from "@/lib/content/types";
import { db } from "@/lib/db";
import { getSupabase } from "@/lib/supabase/client";
import { refreshOutdated } from "./downloads";
import { supabaseTarget } from "./supabase-target";
import { syncProfile, type SyncResult } from "./sync";

let running: Promise<SyncResult | null> | null = null;
let triedDeferred = false;

/** Saves this learner's progress to their account now (if signed in with consent). */
export function syncNow(profileId: string): Promise<SyncResult | null> {
  running ??= (async () => {
    try {
      const profile = await db().profiles.get(profileId);
      const sb = getSupabase();
      const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
      if (!profile || !sb || !token || !navigator.onLine) return null;
      // Answers to questions the server lacked are retried once per app start.
      const retryDeferred = !triedDeferred;
      triedDeferred = true;
      return await syncProfile(profile, supabaseTarget(sb, token), { retryDeferred });
    } finally {
      running = null;
    }
  })();
  return running;
}

/**
 * Background offline work while the app is open (Phase 5): keep saved subjects current after a
 * content update, and push progress to the account. Runs on open, when the connection returns,
 * and every two minutes. Failures are silent; the next run tries again.
 */
export function useBackgroundSync(profileId: string | undefined, catalog: Catalog | null) {
  useEffect(() => {
    if (!profileId) return;
    const run = () => {
      if (!navigator.onLine) return;
      if (catalog) void refreshOutdated(catalog).catch(() => {});
      void syncNow(profileId).catch(() => {});
    };
    run();
    window.addEventListener("online", run);
    const id = setInterval(run, 120_000);
    return () => {
      window.removeEventListener("online", run);
      clearInterval(id);
    };
  }, [profileId, catalog]);
}
