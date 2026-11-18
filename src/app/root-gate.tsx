"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { useActiveProfile, useHydrated } from "@/components/providers";
import LoginPage from "@/app/login/page";
import { db } from "@/lib/db";

/**
 * Entry point (also the installed app's start URL). A first-time visitor gets the sign-in screen
 * right here, prerendered, instead of a redirect. A learner on this phone goes to Home (usually
 * before paint, by the inline script in page.tsx); a phone with learners but none chosen goes to
 * the learner picker.
 */
export function RootGate() {
  const router = useRouter();
  const hydrated = useHydrated();
  const profile = useActiveProfile();
  const count = useLiveQuery(() => db().profiles.count(), []);

  useEffect(() => {
    if (!hydrated || profile === undefined || count === undefined) return;
    if (profile) router.replace("/home");
    else if (count > 0) router.replace("/profiles");
  }, [hydrated, profile, count, router]);

  return <LoginPage />;
}
