"use client";

import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type LocalProfile } from "@/lib/db";
import { getSupabase } from "@/lib/supabase/client";
import { pullServerProfiles } from "@/lib/profiles/service";
import { useApp } from "@/stores/app";
import type { Locale } from "@/lib/i18n/config";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
import gu from "@/messages/gu.json";

// All three UI catalogues are small (a few KB gzipped) and bundled so the shell works
// offline in every language. Phase 2+ languages will be lazy-loaded per locale.
const MESSAGES = { en, hi, gu } as const;

/** The active profile, or undefined while IndexedDB loads, or null when none is chosen. */
export function useActiveProfile(): LocalProfile | null | undefined {
  const id = useApp((s) => s.activeProfileId);
  return useLiveQuery(async () => (id ? ((await db().profiles.get(id)) ?? null) : null), [id]);
}

/** True once zustand has restored persisted state from localStorage. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    (cb) => useApp.persist.onFinishHydration(cb),
    () => useApp.persist.hasHydrated(),
    () => false,
  );
}

function useLocale(profile: LocalProfile | null | undefined): Locale {
  const deviceLocale = useApp((s) => s.deviceLocale);
  return profile?.lang ?? deviceLocale;
}

export function Providers({ children }: { children: ReactNode }) {
  const profile = useActiveProfile();
  const locale = useLocale(profile);
  const setSession = useApp((s) => s.setSession);

  // Reflect language and reading settings on <html> so CSS can respond.
  useEffect(() => {
    const html = document.documentElement;
    html.lang = locale;
    const s = profile?.settings;
    html.dataset.font = s?.font ?? "default";
    html.dataset.contrast = s?.contrast ?? "normal";
    html.style.fontSize = `${(s?.textScale ?? 1) * 100}%`;
  }, [locale, profile?.settings]);

  // Keep the Supabase session in the store; pull this account's profiles after sign-in.
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setSession(null);
      return;
    }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (event === "SIGNED_IN" && session) void pullServerProfiles(supabase, session.user.id);
    });
    return () => data.subscription.unsubscribe();
  }, [setSession]);

  const messages = useMemo(() => MESSAGES[locale], [locale]);
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Kolkata">
      {children}
    </NextIntlClientProvider>
  );
}
