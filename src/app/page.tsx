"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { useActiveProfile, useHydrated } from "@/components/providers";
import { LogoMark } from "@/components/ui/logo";
import { db } from "@/lib/db";

/** Entry point: home for the active learner, the learner picker, or sign-in on first run. */
export default function Root() {
  const router = useRouter();
  const hydrated = useHydrated();
  const profile = useActiveProfile();
  const count = useLiveQuery(() => db().profiles.count(), []);

  useEffect(() => {
    if (!hydrated || profile === undefined || count === undefined) return;
    if (profile) router.replace("/home");
    else router.replace(count > 0 ? "/profiles" : "/login");
  }, [hydrated, profile, count, router]);

  return (
    <main className="bg-bg grid flex-1 place-items-center" aria-busy="true">
      <LogoMark className="size-16" title="EduReach AI" />
    </main>
  );
}
