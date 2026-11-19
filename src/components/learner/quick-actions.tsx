"use client";

import Link from "next/link";
import { BookOpen, Camera, ListChecks, Mic, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface Action {
  href: string;
  title: string;
  hint: string;
  icon: LucideIcon;
  tone: string;
  iconTone: string;
}

/** Big quick-action cards (Continue, Quiz, Photo, Voice). */
export function QuickActions({
  className,
  continueTo,
}: {
  className?: string;
  /** The recommended next step, when there is one. */
  continueTo?: { href: string; hint: string } | null;
}) {
  const t = useTranslations("home");
  const actions: Action[] = [
    {
      href: continueTo?.href ?? "/courses",
      title: t("continue"),
      hint: continueTo?.hint ?? t("continueEmpty"),
      icon: BookOpen,
      tone: "bg-primary text-on-solid border-primary",
      iconTone: "bg-on-solid/15",
    },
    {
      href: "/practice",
      title: t("quiz"),
      hint: t("quizHint"),
      icon: ListChecks,
      tone: "bg-teal-soft text-teal border-teal/25",
      iconTone: "bg-card",
    },
    {
      href: "/photo",
      title: t("photo"),
      hint: t("photoHint"),
      icon: Camera,
      tone: "bg-accent-soft text-accent-ink border-accent/40",
      iconTone: "bg-card",
    },
    {
      href: "/tutor",
      title: t("voice"),
      hint: t("voiceHint"),
      icon: Mic,
      tone: "bg-success-soft text-success border-success/25",
      iconTone: "bg-card",
    },
  ];
  return (
    <ul className={cn("grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-3.5", className)}>
      {actions.map((a) => (
        <li key={a.href + a.title} className="flex">
          {/* Height grows with the text (larger text sizes, Hindi/Gujarati) instead of
              overflowing; cards in one row stay the same height. */}
          <Link
            href={a.href}
            className={cn(
              "flex min-h-36 w-full flex-col gap-3 rounded-[20px] border-2 p-4 transition-shadow hover:shadow-md md:min-h-[156px] md:p-4.5",
              a.tone,
            )}
          >
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", a.iconTone)}>
              <a.icon aria-hidden className="size-5.5" />
            </span>
            <span className="mt-auto flex min-w-0 flex-col gap-1">
              <span className="font-display block text-[1.0625rem] leading-snug font-bold text-balance md:text-[1.1875rem]">
                {a.title}
              </span>
              <span className="line-clamp-2 block text-[0.8125rem] leading-snug">
                {a.hint}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
