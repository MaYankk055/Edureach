"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { LogoMark } from "@/components/ui/logo";
import { db } from "@/lib/db";
import { SAVE_AFTER_LOGIN } from "@/lib/profiles/flow";
import { pullServerProfiles } from "@/lib/profiles/service";
import { getSupabase } from "@/lib/supabase/client";
import { useApp } from "@/stores/app";

/**
 * Lands here after Google OAuth (supabase-js exchanges the PKCE code on load) and after the
 * email code is verified. Pulls this account's learners, then routes to the right next step.
 */
export default function AuthCallback() {
  const t = useTranslations("login");
  const router = useRouter();
  const session = useApp((s) => s.session);
  const authReady = useApp((s) => s.authReady);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (!session) {
      // Give supabase-js a moment to finish the code exchange before declaring failure.
      const timer = setTimeout(() => setFailed(true), 4000);
      return () => clearTimeout(timer);
    }
    const supabase = getSupabase();
    (async () => {
      if (supabase) await pullServerProfiles(supabase, session.user.id);
      const pending = localStorage.getItem(SAVE_AFTER_LOGIN);
      if (pending && (await db().profiles.get(pending))) {
        return router.replace(`/onboarding?step=save&profile=${pending}`);
      }
      const mine = await db().profiles.where("accountId").equals(session.user.id).count();
      router.replace(mine > 0 ? "/profiles" : "/onboarding");
    })();
  }, [authReady, session, router]);

  return (
    <main className="bg-bg flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center">
      <LogoMark className="size-14" />
      {failed ? (
        <>
          <p role="alert" className="text-lg font-semibold">
            {t("callbackError")}
          </p>
          <Link href="/login" className={buttonVariants()}>
            {t("verify")}
          </Link>
        </>
      ) : (
        <p role="status" aria-busy="true" className="text-lg">
          {t("signingIn")}
        </p>
      )}
    </main>
  );
}
