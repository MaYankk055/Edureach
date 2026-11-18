"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, ChevronRight, Hourglass, Languages } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActiveProfile } from "@/components/providers";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { pickLessonLang, tr } from "@/lib/content/catalog";
import { useCatalog } from "@/lib/content/client";
import { useLessonProgress } from "@/lib/content/local";
import { MasteryChip } from "@/components/learning/mastery";
import { useLearner } from "@/lib/learning/learner";
import { useNow } from "@/lib/use-now";
import { LOCALE_NAMES } from "@/lib/i18n/config";

export default function SubjectPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <Subject />
    </Suspense>
  );
}

function Subject() {
  const t = useTranslations("courses");
  const key = useSearchParams().get("key");
  const profile = useActiveProfile();
  const catalog = useCatalog();
  const progress = useLessonProgress(profile?.id);
  const learner = useLearner(profile?.id, catalog.status === "ready" ? catalog.data : null);
  const now = useNow();
  if (!profile) return null;
  const lang = profile.lang;

  if (catalog.status === "loading") return <LoadingState />;
  if (catalog.status !== "ready") return <ErrorState />;
  const subject = catalog.data.subjects.find((s) => s.key === key);
  if (!subject) return <ErrorState message={t("noSubject")} />;

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-5 px-3.5 py-5 lg:px-8 lg:py-10">
      <Link
        href="/courses"
        className="text-primary-strong inline-flex min-h-11 items-center gap-1.5 self-start font-semibold"
      >
        <ArrowLeft aria-hidden className="size-5" />
        {t("title")}
      </Link>
      <header>
        <p className="text-muted font-semibold">{t("classN", { n: subject.grade })}</p>
        <h1 className="font-display text-[28px] leading-tight font-bold lg:text-[36px]">
          {tr(subject.name, lang)}
        </h1>
      </header>

      {subject.chapters.length === 0 ? (
        <p className="text-muted text-lg">{t("emptySubject")}</p>
      ) : null}

      {subject.chapters.map((ch) => (
        <section key={ch.key} aria-labelledby={`ch-${ch.key}`} className="flex flex-col gap-2">
          <div>
            <h2 id={`ch-${ch.key}`} className="font-display text-xl font-bold">
              {tr(ch.title, lang)}
            </h2>
            {ch.ncertRef ? (
              <p className="text-muted text-sm">{t("ncertRef", { ref: ch.ncertRef })}</p>
            ) : null}
          </div>
          <ol className="flex flex-col gap-2">
            {ch.concepts.map((c, i) => {
              const showLang = pickLessonLang(c, lang);
              const done = progress?.get(c.slug);
              const title = tr(c.title, lang);
              const status = done ? (
                <span className="text-success inline-flex items-center gap-1 text-sm font-semibold">
                  <CheckCircle2 aria-hidden className="size-4" />
                  {t("doneScore", { score: done.bestScore, total: done.total })}
                </span>
              ) : !showLang ? (
                <span className="text-muted inline-flex items-center gap-1 text-sm">
                  <Hourglass aria-hidden className="size-4" />
                  {t("waitingReview")}
                </span>
              ) : showLang !== lang ? (
                <span className="text-muted inline-flex items-center gap-1 text-sm">
                  <Languages aria-hidden className="size-4" />
                  {t("onlyIn", { language: LOCALE_NAMES[showLang] })}
                </span>
              ) : (
                <span className="text-muted text-sm">{t("minutes", { count: c.estMinutes })}</span>
              );
              const row = (
                <>
                  <span className="bg-wash text-muted grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold">
                    {i + 1}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                    <span className="font-bold">{title}</span>
                    {status}
                    {learner?.states.get(c.id) ? (
                      <MasteryChip state={learner.states.get(c.id)} now={now} />
                    ) : null}
                  </span>
                  {showLang ? <ChevronRight aria-hidden className="text-muted size-5" /> : null}
                </>
              );
              return (
                <li key={c.slug}>
                  {showLang ? (
                    <Link
                      href={`/lesson?c=${c.slug}${showLang !== lang ? `&lang=${showLang}` : ""}`}
                      className="border-line bg-card hover:border-primary/60 flex min-h-16 items-center gap-3 rounded-2xl border-[1.5px] p-3"
                    >
                      {row}
                    </Link>
                  ) : (
                    <div className="border-line bg-card flex min-h-16 items-center gap-3 rounded-2xl border-[1.5px] border-dashed p-3">
                      {row}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
