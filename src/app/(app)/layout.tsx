"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { BottomTabs } from "@/components/shell/bottom-tabs";
import { NavDrawer } from "@/components/shell/drawer";
import { SidebarNav } from "@/components/shell/sidebar";
import { TopBar } from "@/components/shell/top-bar";
import { useActiveProfile, useHydrated } from "@/components/providers";
import { clearUnlocked, isUnlocked } from "@/lib/profiles/unlock";
import { useCatalog } from "@/lib/content/client";
import { settleRewards } from "@/lib/learning/learner";
import { useBackgroundSync } from "@/lib/offline/background";
import { getSupabase } from "@/lib/supabase/client";
import { useOnline } from "@/lib/use-online";
import { useApp } from "@/stores/app";

/**
 * App shell for a learner. Desktop: top bar + sidebar (+ history column on tool pages).
 * Phone: top bar + drawer + bottom tabs. Requires an active, unlocked profile.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  const t = useTranslations();
  const router = useRouter();
  const hydrated = useHydrated();
  const profile = useActiveProfile();
  const session = useApp((s) => s.session);
  const setActiveProfile = useApp((s) => s.setActiveProfile);
  const online = useOnline();
  const [menuOpen, setMenuOpen] = useState(false);
  const catalog = useCatalog();

  // Award anything left pending, e.g. when the learner left a result screen before it finished
  // saving. Settling is idempotent, so running it whenever the app opens is safe.
  const profileId = profile?.id;
  const cat = catalog.status === "ready" ? catalog.data : null;
  useEffect(() => {
    if (profileId && cat) void settleRewards(profileId, cat);
  }, [profileId, cat]);
  useBackgroundSync(profileId, cat);

  const locked = !!profile?.pin && !isUnlocked(profile.id);

  useEffect(() => {
    if (!hydrated || profile === undefined) return;
    if (profile === null) router.replace("/");
    else if (locked) router.replace("/profiles");
  }, [hydrated, profile, locked, router]);

  if (!hydrated || !profile || locked) {
    return <div className="bg-bg flex-1" aria-busy="true" />;
  }

  const switchProfile = () => {
    clearUnlocked();
    router.push("/profiles");
  };
  const signOut = async () => {
    await getSupabase()?.auth.signOut();
    clearUnlocked();
    setActiveProfile(null);
    router.replace("/profiles");
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="bg-accent text-on-accent sr-only z-50 rounded-lg p-3 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t("a11y.skipToContent")}
      </a>
      <TopBar
        profile={profile}
        signedIn={!!session}
        onMenu={() => setMenuOpen(true)}
        onSwitchProfile={switchProfile}
        onSignOut={signOut}
      />
      <NavDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex flex-1">
        <aside
          aria-label={t("a11y.mainNav")}
          className="border-line bg-card sticky top-[68px] hidden h-[calc(100dvh-68px)] w-[272px] shrink-0 overflow-y-auto border-r-[1.5px] px-3.5 pt-2 pb-4 lg:block"
        >
          <SidebarNav />
        </aside>
        <main id="main" className="flex min-w-0 flex-1 flex-col">
          {!online ? (
            <p
              role="status"
              className="bg-accent-soft text-accent-ink mx-3.5 mt-3 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold lg:mx-6"
            >
              <WifiOff aria-hidden className="size-5 shrink-0" />
              {t("status.offlineBanner")}
            </p>
          ) : null}
          {children}
        </main>
      </div>
      <BottomTabs />
    </div>
  );
}
