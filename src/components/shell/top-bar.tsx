"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Flame,
  Languages,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Settings,
  Star,
  Sun,
  UsersRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { ThemeToggle, useShownTheme } from "@/components/theme-toggle";
import { Avatar } from "@/components/ui/avatar";
import { LogoMark, Wordmark } from "@/components/ui/logo";
import type { LocalProfile } from "@/lib/db";
import { LOCALES, LOCALE_NAMES, isLocale } from "@/lib/i18n/config";
import { useLearner } from "@/lib/learning/learner";
import { updateProfile } from "@/lib/profiles/service";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";

export function TopBar({
  profile,
  signedIn,
  onMenu,
  onSwitchProfile,
  onSignOut,
}: {
  profile: LocalProfile;
  signedIn: boolean;
  onMenu: () => void;
  onSwitchProfile: () => void;
  onSignOut: () => void;
}) {
  const t = useTranslations();
  const online = useOnline();
  // Streak and XP from the learning engine, recomputed from this learner's log on the device.
  const learner = useLearner(profile.id);
  const streak = learner?.streak.current ?? 0;
  const xp = learner?.xp ?? 0;

  return (
    <header className="border-line bg-card sticky top-0 z-20 flex h-16 items-center gap-2 border-b-[1.5px] px-3 lg:h-[68px] lg:gap-3 lg:px-5">
      <button
        type="button"
        onClick={onMenu}
        aria-label={t("a11y.openMenu")}
        className="bg-primary-soft text-primary-strong grid size-11 place-items-center rounded-xl lg:hidden"
      >
        <Menu aria-hidden className="size-6" />
      </button>
      <Link href="/home" className="rounded-xl">
        <LogoMark className="size-9 lg:hidden" />
        <span className="sr-only lg:hidden">EduReach AI</span>
        <Wordmark compact className="hidden lg:inline-flex" />
      </Link>
      <div className="flex-1" />

      <span
        className={cn(
          "hidden items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold sm:inline-flex",
          online ? "bg-success-soft text-success" : "bg-accent-soft text-accent-ink",
        )}
      >
        <span
          aria-hidden
          className={cn("size-2 rounded-full", online ? "bg-success" : "bg-accent-ink")}
        />
        {online ? t("status.online") : t("status.offline")}
      </span>
      <span
        className="bg-accent-soft text-accent-ink inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-bold"
        title={t("status.streak", { count: streak })}
      >
        <Flame aria-hidden className="size-4.5" />
        <span className="sr-only">{t("status.streak", { count: streak })}</span>
        <span aria-hidden>{streak}</span>
      </span>
      <span className="bg-teal-soft text-teal inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-bold">
        <Star aria-hidden className="size-4.5" />
        {t("status.xp", { count: xp })}
      </span>

      <label className="focus-field border-line bg-card hidden min-h-11 items-center gap-2 rounded-full border-[1.5px] pr-2 pl-3.5 text-[15px] font-semibold lg:inline-flex">
        <Languages aria-hidden className="size-4.5" />
        <span className="sr-only">{t("a11y.chooseLanguage")}</span>
        <select
          value={profile.lang}
          onChange={(e) => {
            if (isLocale(e.target.value)) void updateProfile(profile.id, { lang: e.target.value });
          }}
          className="cursor-pointer bg-transparent py-1 outline-none"
        >
          {LOCALES.map((l) => (
            <option key={l} value={l} lang={l}>
              {LOCALE_NAMES[l]}
            </option>
          ))}
        </select>
      </label>

      <ThemeToggle className="hidden sm:grid" />

      <AccountMenu
        profile={profile}
        signedIn={signedIn}
        onSwitchProfile={onSwitchProfile}
        onSignOut={onSignOut}
      />
    </header>
  );
}

function AccountMenu({
  profile,
  signedIn,
  onSwitchProfile,
  onSignOut,
}: {
  profile: LocalProfile;
  signedIn: boolean;
  onSwitchProfile: () => void;
  onSignOut: () => void;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const dark = useShownTheme() === "dark";
  const setTheme = useApp((s) => s.setTheme);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const item =
    "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold hover:bg-wash [&_svg]:size-5 [&_svg]:text-muted";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t("a11y.accountMenu")}: ${profile.nickname}`}
        onClick={() => setOpen((o) => !o)}
        className="rounded-xl"
      >
        <Avatar avatar={profile.avatar} size="sm" className="ring-accent ring-2 ring-offset-2" />
      </button>
      {open ? (
        <div
          role="menu"
          className="border-line bg-card absolute top-[calc(100%+8px)] right-0 z-30 w-64 rounded-2xl border-[1.5px] p-2 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.25)]"
        >
          <p className="border-line mb-1 border-b px-3 pt-1 pb-2.5 font-bold">{profile.nickname}</p>
          <button
            role="menuitem"
            type="button"
            className={item}
            onClick={() => {
              setOpen(false);
              onSwitchProfile();
            }}
          >
            <UsersRound aria-hidden />
            {t("nav.switchLearner")}
          </button>
          <button
            role="menuitem"
            type="button"
            className={item}
            onClick={() => {
              setOpen(false);
              setTheme(dark ? "light" : "dark");
            }}
          >
            {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
            {dark ? t("settings.switchToLight") : t("settings.switchToDark")}
          </button>
          <Link role="menuitem" href="/settings" className={item} onClick={() => setOpen(false)}>
            <Settings aria-hidden />
            {t("nav.settings")}
          </Link>
          {signedIn ? (
            <button
              role="menuitem"
              type="button"
              className={item}
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
            >
              <LogOut aria-hidden />
              {t("nav.signOut")}
            </button>
          ) : (
            <Link role="menuitem" href="/login" className={item} onClick={() => setOpen(false)}>
              <LogIn aria-hidden />
              {t("nav.signIn")}
            </Link>
          )}
        </div>
      ) : null}
    </div>
  );
}
