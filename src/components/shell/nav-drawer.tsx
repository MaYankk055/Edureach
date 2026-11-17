"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { LogOut, Settings, Users, X } from "lucide-react";
import { HOME, LEARNING_TOOLS, PROGRESS, type NavItem } from "./nav-items";
import { cn } from "@/lib/utils";

/**
 * Side drawer built on the native <dialog> element: focus trapping, Esc to close and
 * inert background come from the browser, with no extra JS library.
 */
export function NavDrawer({
  open,
  onClose,
  signedIn,
  onSwitchProfile,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  signedIn: boolean;
  onSwitchProfile: () => void;
  onSignOut: () => void;
}) {
  const t = useTranslations("nav");
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const item = (i: NavItem) => {
    const active = pathname === i.href;
    return (
      <li key={i.href}>
        <Link
          href={i.href}
          onClick={onClose}
          aria-current={active ? "page" : undefined}
          className={cn(
            "text-ink-text hover:bg-rule-soft focus-visible:outline-focus flex min-h-12 items-center gap-3 rounded-lg px-3 text-base font-semibold focus-visible:outline-3",
            active && "bg-rule-soft text-ink",
          )}
        >
          <i.icon className="text-ink size-6 shrink-0" aria-hidden />
          {t(i.key)}
        </Link>
      </li>
    );
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={t("menu")}
      className="bg-page text-ink-text backdrop:bg-ink-text/50 m-0 h-dvh max-h-dvh w-[min(20rem,85vw)] max-w-none p-0"
    >
      <nav className="flex h-full flex-col">
        <div className="bg-kraft text-page flex h-16 items-center justify-between px-4">
          <span className="text-lg font-bold">EduReach</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("closeMenu")}
            className="focus-visible:outline-highlight flex size-12 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline-3"
          >
            <X className="size-7" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-2">
          <ul className="flex flex-col gap-1">{item(HOME)}</ul>
          <h2 className="text-muted mt-3 mb-0.5 px-3 text-sm font-bold">{t("learningTools")}</h2>
          <ul className="flex flex-col gap-1">{LEARNING_TOOLS.map(item)}</ul>
          <h2 className="text-muted mt-3 mb-0.5 px-3 text-sm font-bold">{t("progress")}</h2>
          <ul className="flex flex-col gap-1">{PROGRESS.map(item)}</ul>
        </div>
        <ul className="border-rule flex flex-col border-t-2 px-3 py-2">
          {item({ href: "/settings", key: "settings", icon: Settings })}
          <li>
            <button
              type="button"
              onClick={onSwitchProfile}
              className="hover:bg-rule-soft focus-visible:outline-focus flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-base font-semibold focus-visible:outline-3"
            >
              <Users className="text-ink size-6" aria-hidden />
              {t("switchProfile")}
            </button>
          </li>
          {signedIn ? (
            <li>
              <button
                type="button"
                onClick={onSignOut}
                className="hover:bg-rule-soft focus-visible:outline-focus flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-base font-semibold focus-visible:outline-3"
              >
                <LogOut className="text-ink size-6" aria-hidden />
                {t("signOut")}
              </button>
            </li>
          ) : null}
        </ul>
      </nav>
    </dialog>
  );
}
