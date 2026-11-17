"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { useActiveProfile, useHydrated } from "@/components/providers";

/** Entry point: route to home, the profile picker, or first-run welcome. */
export default function Root() {
  const router = useRouter();
  const hydrated = useHydrated();
  const profile = useActiveProfile();
  const count = useLiveQuery(() => db().profiles.count(), []);

  useEffect(() => {
    if (!hydrated || profile === undefined || count === undefined) return;
    if (profile) router.replace("/home");
    else router.replace(count > 0 ? "/profiles" : "/welcome");
  }, [hydrated, profile, count, router]);

  return <div className="ruled flex-1" aria-busy="true" />;
}
