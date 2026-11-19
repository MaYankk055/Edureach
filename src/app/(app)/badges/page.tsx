"use client";

import { Award, BookCheck, Flame, Lock, Star, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActiveProfile } from "@/components/providers";
import { LoadingState } from "@/components/content/load-state";
import { useCatalog } from "@/lib/content/client";
import { BADGES, earned, ruleValue } from "@/lib/engine";
import { useLearner } from "@/lib/learning/learner";
import { cn } from "@/lib/utils";

export default function BadgesPage() {
  const t = useTranslations("learn");
  const profile = useActiveProfile();
  const catalog = useCatalog();
  const learner = useLearner(profile?.id, catalog.status === "ready" ? catalog.data : null);
  if (!profile || !learner) return <LoadingState />;
  const owned = new Map(learner.badges.map((b) => [b.code, b]));

  const stats = [
    { icon: Star, label: t("statXp"), value: learner.xp },
    { icon: Flame, label: t("statStreak"), value: t("days", { count: learner.streak.current }) },
    { icon: Target, label: t("statMastered"), value: learner.stats.conceptsMastered },
    { icon: BookCheck, label: t("statLessons"), value: learner.stats.lessonsCompleted },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-5 px-3.5 py-5 lg:px-8 lg:py-10">
      <header>
        <h1 className="font-display text-[28px] leading-tight font-bold lg:text-[36px]">
          {t("badgesTitle")}
        </h1>
        <p className="text-muted">{t("badgesLead", { best: learner.streak.best })}</p>
      </header>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className="bg-card border-line flex flex-col gap-1 rounded-2xl border-[1.5px] p-3.5"
          >
            <dt className="text-muted flex items-center gap-1.5 text-sm font-semibold">
              <s.icon aria-hidden className="size-4" />
              {s.label}
            </dt>
            <dd className="font-display text-2xl font-bold">{s.value}</dd>
          </div>
        ))}
      </dl>
      <h2 className="font-display text-xl font-bold">{t("badgesList")}</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {BADGES.map((b) => {
          const got = owned.get(b.code);
          const value = Math.min(ruleValue(b.rule, learner.stats), b.rule.gte);
          const done = !!got || earned(b.rule, learner.stats);
          return (
            <li
              key={b.code}
              className={cn(
                "flex items-center gap-3 rounded-2xl border-[1.5px] p-3.5",
                done ? "border-accent/50 bg-accent-soft" : "border-line bg-card border-dashed",
              )}
            >
              <span
                className={cn(
                  "grid size-12 shrink-0 place-items-center rounded-full",
                  done ? "bg-accent text-on-accent" : "bg-wash text-muted",
                )}
              >
                {done ? (
                  <Award aria-hidden className="size-6" />
                ) : (
                  <Lock aria-hidden className="size-5" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">{b.name[profile.lang]}</span>
                <span className="text-muted text-sm">
                  {done ? t("badgeEarned") : t("badgeProgress", { value, goal: b.rule.gte })}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
