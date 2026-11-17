"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useApp } from "@/stores/app";
import { getSupabase } from "@/lib/supabase/client";
import { pullServerProfiles } from "@/lib/profiles/service";

/**
 * Landing page after Google OAuth (PKCE code exchange happens in supabase-js on load)
 * and after email OTP verification. Pulls existing profiles, then continues onboarding.
 */
export default function AuthCallback() {
  const t = useTranslations("common");
  const router = useRouter();
  const session = useApp((s) => s.session);
  const authReady = useApp((s) => s.authReady);

  useEffect(() => {
    if (!authReady) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    const supabase = getSupabase();
    (async () => {
      if (supabase) await pullServerProfiles(supabase, session.user.id);
      router.replace("/onboarding?step=account");
    })();
  }, [authReady, session, router]);

  return (
    <main className="ruled flex flex-1 items-center justify-center" aria-busy="true">
      <p role="status" className="text-lg">
        {t("loading")}
      </p>
    </main>
  );
}
