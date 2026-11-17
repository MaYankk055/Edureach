"use client";

import { Flame, Menu, Wifi, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useOnline } from "@/lib/use-online";
import { AvatarIcon } from "@/components/ui/avatar";
import type { LocalProfile } from "@/lib/db";

/**
 * Brown-paper "notebook cover" strip. Streak and XP read 0 until the learning engine
 * (Phase 3) writes xp_events; they are wired to real data then, not faked now.
 */
export function TopBar({ profile, onMenu }: { profile: LocalProfile; onMenu: () => void }) {
  const t = useTranslations();
  const online = useOnline();
  const streak = 0;
  const xp = 0;
  return (
    <header className="bg-kraft text-page sticky top-0 z-20">
      <div className="mx-auto flex h-16 max-w-2xl items-center gap-2 px-2">
        <button
          type="button"
          onClick={onMenu}
          className="focus-visible:outline-highlight flex size-12 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline-3"
          aria-label={t("nav.menu")}
        >
          <Menu className="size-7" aria-hidden />
        </button>

        <div
          className="flex items-center gap-1.5 text-base font-semibold"
          title={t("topbar.streak", { count: streak })}
        >
          <Flame className="text-highlight size-6" aria-hidden />
          <span aria-label={t("topbar.streak", { count: streak })}>{streak}</span>
        </div>
        <div className="bg-highlight text-ink-text ml-2 rounded-md px-2 py-0.5 text-sm font-bold">
          {t("topbar.xp", { count: xp })}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <span className="flex items-center gap-1 text-sm" role="status" aria-live="polite">
            {online ? (
              <Wifi className="size-5" aria-hidden />
            ) : (
              <WifiOff className="text-highlight size-5" aria-hidden />
            )}
            <span className={online ? "sr-only" : ""}>
              {online ? t("common.online") : t("common.offline")}
            </span>
          </span>
          <span className="bg-label flex size-11 items-center justify-center rounded-full">
            <AvatarIcon name={profile.avatar} className="size-7" label={profile.nickname} />
          </span>
        </div>
      </div>
    </header>
  );
}
