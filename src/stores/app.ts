"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Session } from "@supabase/supabase-js";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import type { ThemeChoice } from "@/lib/theme";

interface AppState {
  /** Profile currently using the app on this device. */
  activeProfileId: string | null;
  /** Language chosen before any profile exists (welcome screen). */
  deviceLocale: Locale;
  /** Supabase session (not persisted here; supabase-js keeps it in localStorage). */
  session: Session | null;
  authReady: boolean;
  /** Class code typed on the sign-in screen, applied to the next profile created. */
  pendingClassCode: string | null;
  /** Light, dark or follow the phone. Per device, so it applies before anyone signs in. */
  theme: ThemeChoice;
  /** Show AI drafts awaiting teacher review, clearly labelled (demo; off by default). */
  betaContent: boolean;
  setActiveProfile: (id: string | null) => void;
  setDeviceLocale: (l: Locale) => void;
  setSession: (s: Session | null) => void;
  setPendingClassCode: (code: string | null) => void;
  setTheme: (t: ThemeChoice) => void;
  setBetaContent: (on: boolean) => void;
}

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      activeProfileId: null,
      deviceLocale: DEFAULT_LOCALE,
      session: null,
      authReady: false,
      pendingClassCode: null,
      theme: "system",
      betaContent: false,
      setActiveProfile: (id) => set({ activeProfileId: id }),
      setDeviceLocale: (deviceLocale) => set({ deviceLocale }),
      setSession: (session) => set({ session, authReady: true }),
      setPendingClassCode: (pendingClassCode) => set({ pendingClassCode }),
      setTheme: (theme) => set({ theme }),
      setBetaContent: (betaContent) => set({ betaContent }),
    }),
    {
      name: "edureach-app",
      version: 1,
      partialize: (s) => ({
        activeProfileId: s.activeProfileId,
        deviceLocale: s.deviceLocale,
        pendingClassCode: s.pendingClassCode,
        theme: s.theme,
        betaContent: s.betaContent,
      }),
    },
  ),
);
