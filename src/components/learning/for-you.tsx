"use client";

import Link from "next/link";
import { BookOpen, ChevronRight, Compass, Dumbbell, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { tr } from "@/lib/content/catalog";
import type { Catalog } from "@/lib/content/types";
import type { LocalProfile } from "@/lib/db";
import { recommend, type Recommendation } from "@/lib/engine";
import { setPlacement, type LearnerView } from "@/lib/learning/learner";
import { lessonGrade, pathForGrade, recommendationHref } from "@/lib/learning/path";
import { useNow } from "@/lib/use-now";

/** Recommendations for Home: due reviews, weak areas and the next lessons (FR-ADAPT-2/3). */
export function recommendationsFor(
  catalog: Catalog | null,
  profile: LocalProfile,
  learner: LearnerView | undefined,
  now: number,
) {
  if (!catalog || !learner) return null;
  const path = pathForGrade(catalog, lessonGrade(profile.gradeLevel), profile.lang);
  const recs = recommend(path, learner.states, learner.completed, now, 4);
  return { path, recs };
}

const ICON = { review: RotateCcw, weak: Dumbbell, next: BookOpen } as const;

export function ForYou({
  catalog,
  profile,
  learner,
}: {
  catalog: Catalog;
  profile: LocalProfile;
  learner: LearnerView;
}) {
  const t = useTranslations("learn");
  const now = useNow();
  const data = recommendationsFor(catalog, profile, learner, now);
  if (!data) return null;
  const { path, recs } = data;
  const hasContent = path.some((e) => e.available);
  const title = (r: Recommendation) => {
    const e = path.find((p) => p.id === r.conceptId)!;
    return tr(e.concept.title, profile.lang);
  };
  // Several due reviews are practised together, so show them as one item.
  const reviews = recs.filter((r) => r.kind === "review");
  const shown = [
    ...(reviews.length ? [reviews[0]] : []),
    ...recs.filter((r) => r.kind !== "review"),
  ];

  return (
    <section aria-labelledby="for-you" className="flex flex-col gap-3">
      <h2 id="for-you" className="font-display text-xl font-bold">
        {t("forYou")}
      </h2>
      {hasContent && !learner.placement ? (
        <div className="border-primary bg-primary-soft flex flex-col gap-3 rounded-2xl border-[1.5px] border-dashed p-4 sm:flex-row sm:items-center">
          <Compass aria-hidden className="text-primary size-8 shrink-0" />
          <div className="flex-1">
            <p className="font-bold">{t("placementCardTitle")}</p>
            <p className="text-muted text-sm">{t("placementCardBody")}</p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/placement"
              className="bg-primary text-on-solid inline-flex min-h-12 items-center rounded-2xl px-4 font-bold"
            >
              {t("placementCardStart")}
            </Link>
            <Button variant="ghost" onClick={() => void setPlacement(profile.id, "skipped")}>
              {t("notNow")}
            </Button>
          </div>
        </div>
      ) : null}
      {!hasContent ? <p className="text-muted">{t("noLessonsYet")}</p> : null}
      {hasContent && !shown.length ? <p className="text-muted">{t("allCaughtUp")}</p> : null}
      <ul className="flex flex-col gap-2">
        {shown.map((r) => {
          const Icon = ICON[r.kind];
          return (
            <li key={`${r.kind}:${r.conceptId}`}>
              <Link
                href={recommendationHref(r)}
                className="border-line bg-card hover:border-primary/60 flex min-h-16 items-center gap-3 rounded-2xl border-[1.5px] p-3"
              >
                <span className="bg-primary-soft text-primary grid size-10 shrink-0 place-items-center rounded-xl">
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-muted text-sm font-semibold">
                    {r.kind === "review"
                      ? t("recReview", { count: reviews.length })
                      : r.kind === "weak"
                        ? t("recWeak")
                        : t("recNext")}
                  </span>
                  <span className="font-bold">{title(r)}</span>
                </span>
                <ChevronRight aria-hidden className="text-muted size-5" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
