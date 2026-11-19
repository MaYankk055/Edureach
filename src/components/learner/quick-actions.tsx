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
        <li key={a.href + a.title}>
          <Link
            href={a.href}
            className={cn(
              "flex h-32 flex-col justify-between rounded-[20px] border-2 p-3.5 md:h-[150px] md:p-4.5",
              a.tone,
            )}
          >
            <span className={cn("grid size-11 place-items-center rounded-xl", a.iconTone)}>
              <a.icon aria-hidden className="size-6" />
            </span>
            <span>
              <span className="font-display block text-[19px] leading-tight font-bold md:text-[21px]">
                {a.title}
              </span>
              <span className="block text-[13px]">{a.hint}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
