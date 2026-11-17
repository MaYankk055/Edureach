"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  BookOpen,
  Camera,
  CloudUpload,
  ListChecks,
  MessageCircle,
  type LucideIcon,
} from "lucide-react";
import { NameSlip } from "@/components/name-slip";
import { useActiveProfile } from "@/components/providers";

function greetingKey(hour: number) {
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

export default function HomePage() {
  const t = useTranslations("home");
  const profile = useActiveProfile();
  if (!profile) return null;

  const actions: { href: string; label: string; icon: LucideIcon; wide?: boolean }[] = [
    { href: "/courses", label: t("continueLearning"), icon: BookOpen, wide: true },
    { href: "/tutor", label: t("tutor"), icon: MessageCircle },
    { href: "/quiz", label: t("quiz"), icon: ListChecks },
    { href: "/photo", label: t("photo"), icon: Camera, wide: true },
  ];

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="greeting" className="flex flex-col gap-3">
        <h1 id="greeting" className="text-ink-text text-2xl font-bold">
          {t(greetingKey(new Date().getHours()))}
        </h1>
        <Link
          href="/settings"
          className="focus-visible:outline-focus block rounded-[1.25rem] focus-visible:outline-3 focus-visible:outline-offset-2"
        >
          <NameSlip profile={profile} />
        </Link>
      </section>

      <section aria-labelledby="todo" className="flex flex-col gap-3">
        <h2 id="todo" className="text-lg font-bold">
          {t("whatToDo")}
        </h2>
        <ul className="grid grid-cols-2 gap-3">
          {actions.map((a) => (
            <li key={a.href} className={a.wide ? "col-span-2" : undefined}>
              <Link
                href={a.href}
                className="border-ink bg-page text-ink focus-visible:outline-focus flex min-h-24 items-center gap-4 rounded-xl border-2 px-4 text-lg font-bold shadow-[4px_4px_0_var(--ink)] focus-visible:outline-3 focus-visible:outline-offset-2 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_var(--ink)]"
              >
                <a.icon className="size-9 shrink-0" strokeWidth={2} aria-hidden />
                <span className="leading-snug">{a.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {profile.consent !== "granted" ? (
        <Link
          href={`/onboarding?step=save&profile=${profile.id}`}
          className="border-kraft bg-kraft-soft/60 text-ink-text focus-visible:outline-focus flex items-start gap-3 rounded-xl border-2 border-dashed p-4 focus-visible:outline-3"
        >
          <CloudUpload className="text-kraft mt-0.5 size-7 shrink-0" aria-hidden />
          <span>
            <span className="block font-bold">{t("saveProgress")}</span>
            <span className="text-muted block text-sm">{t("saveProgressBody")}</span>
          </span>
        </Link>
      ) : null}
    </div>
  );
}
