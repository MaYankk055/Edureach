"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type LocalProfile } from "@/lib/db";
import { applyTheme, onSystemThemeChange } from "@/lib/theme";
import { getSupabase } from "@/lib/supabase/client";
import { pullServerProfiles } from "@/lib/profiles/service";
import { useApp } from "@/stores/app";
import type { Locale } from "@/lib/i18n/config";
import en from "@/messages/en.json";

type Messages = typeof en;

/**
 * English is bundled; Hindi and Gujarati load on demand (Phase 7: keeps ~25 KB of JavaScript off
 * every first page load). Their chunks are part of the service worker's precache, so switching
 * language works offline too.
 */
const MESSAGES: Partial<Record<Locale, Messages>> = { en };
const pending: Partial<Record<Locale, Promise<Messages>>> = {};

function loadMessages(locale: Locale): Promise<Messages> {
  const ready = MESSAGES[locale];
  if (ready) return Promise.resolve(ready);
  pending[locale] ??= (
    locale === "hi" ? import("@/messages/hi.json") : import("@/messages/gu.json")
  ).then((m) => (MESSAGES[locale] = m.default as Messages));
  return pending[locale];
}

// Start fetching the saved language as soon as this module runs, before React renders.
if (typeof window !== "undefined") {
  try {
    const saved = JSON.parse(localStorage.getItem("edureach-app") ?? "{}")?.state?.deviceLocale;
    if (saved === "hi" || saved === "gu") void loadMessages(saved);
  } catch {
    // Storage blocked: the language loads when it is needed.
  }
}

/** The active profile: undefined while IndexedDB loads, null when none is chosen. */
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

export function Providers({ children }: { children: ReactNode }) {
  const profile = useActiveProfile();
  const deviceLocale = useApp((s) => s.deviceLocale);
  const locale: Locale = profile?.lang ?? deviceLocale;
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

  // Dark mode: apply the device's theme choice, and follow the phone when it's "system".
  const theme = useApp((s) => s.theme);
  useEffect(() => {
    applyTheme(theme);
    return theme === "system" ? onSystemThemeChange(() => applyTheme(theme)) : undefined;
  }, [theme]);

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

  // Re-render once a lazily loaded language arrives.
  const [, setLoaded] = useState(0);
  const messages = MESSAGES[locale];
  useEffect(() => {
    if (MESSAGES[locale]) return;
    let alive = true;
    loadMessages(locale).then(
      () => alive && setLoaded((n) => n + 1),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [locale]);

  // A moment while Hindi or Gujarati loads (from the phone's cache after the first visit):
  // a blank screen rather than a flash of English.
  if (!messages) return <div className="bg-bg flex-1" aria-busy="true" />;
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Kolkata">
      {children}
    </NextIntlClientProvider>
  );
}
