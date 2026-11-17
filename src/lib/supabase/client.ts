"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

/**
 * Browser Supabase client (anon key, RLS enforced). Returns null when Supabase isn't
 * configured, in which case the app runs in guest-only mode.
 *
 * Sessions live in localStorage (not cookies): pages stay static and cacheable by the
 * service worker, and our API routes receive the access token as a Bearer header, which
 * browsers never attach automatically (so no CSRF exposure).
 */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  client =
    url && key
      ? createClient(url, key, {
          auth: { flowType: "pkce", persistSession: true, detectSessionInUrl: true },
        })
      : null;
  return client;
}

export const CONSENT_POLICY_VERSION = "2026-11-v1";
