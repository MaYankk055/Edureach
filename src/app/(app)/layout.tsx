"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { TopBar } from "@/components/shell/top-bar";
import { NavDrawer } from "@/components/shell/nav-drawer";
import { useActiveProfile, useHydrated } from "@/components/providers";
import { getSupabase } from "@/lib/supabase/client";
import { clearUnlocked, isUnlocked } from "@/lib/profiles/unlock";
import { useApp } from "@/stores/app";

/** Signed-in app shell. Requires an active, unlocked profile; otherwise routes away. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  const t = useTranslations("a11y");
  const router = useRouter();
  const hydrated = useHydrated();
  const profile = useActiveProfile();
  const session = useApp((s) => s.session);
  const setActiveProfile = useApp((s) => s.setActiveProfile);
  const [menuOpen, setMenuOpen] = useState(false);

  const locked = !!profile?.pin && !isUnlocked(profile.id);

  useEffect(() => {
    if (!hydrated || profile === undefined) return;
    if (profile === null) router.replace("/welcome");
    else if (locked) router.replace("/profiles");
  }, [hydrated, profile, locked, router]);

  if (!hydrated || !profile || locked) {
    return <div className="ruled flex-1" aria-busy="true" />;
  }

  const switchProfile = () => {
    clearUnlocked();
    setMenuOpen(false);
    router.push("/profiles");
  };
  const signOut = async () => {
    await getSupabase()?.auth.signOut();
    clearUnlocked();
    setActiveProfile(null);
    setMenuOpen(false);
    router.replace("/profiles");
  };

  return (
    <>
      <a
        href="#main"
        className="bg-highlight sr-only z-30 p-3 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t("skipToContent")}
      </a>
      <TopBar profile={profile} onMenu={() => setMenuOpen(true)} />
      <NavDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        signedIn={!!session}
        onSwitchProfile={switchProfile}
        onSignOut={signOut}
      />
      <main id="main" className="ruled flex-1">
        <div className="mx-auto w-full max-w-2xl py-6 pr-4 pl-8">{children}</div>
      </main>
    </>
  );
}
