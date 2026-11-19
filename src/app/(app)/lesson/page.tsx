"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Award, Clock, RotateCcw, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActiveProfile } from "@/components/providers";
import { LessonSources, LessonView } from "@/components/content/lesson-view";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { QuestionCard } from "@/components/content/question-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { findConcept, nextConcept, pickLessonLang, tr } from "@/lib/content/catalog";
import { useCatalog, useChapterPack } from "@/lib/content/client";
import { recordAttempt, saveLessonResult } from "@/lib/content/local";
import { NewBadges } from "@/components/learning/new-badges";
import { db } from "@/lib/db";
import { xpForLessonCheck, xpForPractice } from "@/lib/engine";
import { addXp, settleRewards } from "@/lib/learning/learner";
import type { AttemptContext, Catalog, PackConcept, PackQuestion } from "@/lib/content/types";
import { isLocale, LOCALE_NAMES, type Locale } from "@/lib/i18n/config";

export default function LessonPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <Lesson />
    </Suspense>
  );
}

type Stage =
  | { kind: "read" }
  | { kind: "quiz"; context: AttemptContext; index: number; score: number }
  | {
      kind: "result";
      context: AttemptContext;
      score: number;
      total: number;
      xp: number;
      badges: string[];
    };

function Lesson() {
  const t = useTranslations("lesson");
  const params = useSearchParams();
  const slug = params.get("c");
  const requested = params.get("lang");
  const profile = useActiveProfile();
  const catalog = useCatalog();

  const at = catalog.status === "ready" && slug ? findConcept(catalog.data, slug) : null;
  const lang =
    at && profile
      ? pickLessonLang(at.concept, profile.lang, isLocale(requested) ? requested : null)
      : null;
  const pack = useChapterPack(
    at?.chapter.key ?? null,
    lang,
    catalog.status === "ready" ? catalog.data.version : null,
  );

  if (!profile) return null;
  if (catalog.status === "loading") return <LoadingState />;
  if (catalog.status !== "ready") return <ErrorState />;
  if (!at) return <ErrorState message={t("notFound")} />;
  if (!lang) return <ErrorState message={t("notPublished")} />;
  if (pack.status === "loading") return <LoadingState />;
  if (pack.status !== "ready") return <ErrorState message={t("offlineMissing")} downloadsLink />;
  const concept = pack.data.concepts.find((c) => c.slug === slug);
  if (!concept) return <ErrorState message={t("notPublished")} />;

  const source = catalog.data.sources[at.chapter.source];
  const next = nextConcept(catalog.data, at.concept.slug);
  return (
    <Player
      key={`${concept.slug}:${lang}`}
      profileId={profile.id}
      catalog={catalog.data}
      concept={concept}
      lang={lang}
      learnerLang={profile.lang}
      title={tr(at.concept.title, lang)}
      subjectName={tr(at.subject.name, lang)}
      subjectKey={at.subject.key}
      chapterTitle={tr(at.chapter.title, lang)}
      minutes={at.concept.estMinutes}
      ncertRef={at.chapter.ncertRef}
      officialUrl={at.chapter.officialUrl}
      source={source}
      next={next && next.published.length ? { slug: next.slug, title: tr(next.title, lang) } : null}
    />
  );
}

function Player(props: {
  profileId: string;
  catalog: Catalog;
  concept: PackConcept;
  lang: Locale;
  learnerLang: Locale;
  title: string;
  subjectName: string;
  subjectKey: string;
  chapterTitle: string;
  minutes: number;
  ncertRef: string | null;
  officialUrl?: string;
  source?: { title: string; url: string; licence: string; attribution: string };
  next: { slug: string; title: string } | null;
}) {
  const { concept, lang } = props;
  const t = useTranslations("lesson");
  const tl = useTranslations("learn");
  const [stage, setStage] = useState<Stage>({ kind: "read" });
  const top = useRef<HTMLHeadingElement>(null);
  const checks = useMemo(() => concept.questions.filter((q) => q.check), [concept]);
  const practice = useMemo(() => concept.questions.filter((q) => !q.check), [concept]);
  const list: PackQuestion[] =
    stage.kind === "quiz" && stage.context === "practice" ? practice : checks;

  // When the learner moves between reading, the check and the result, start at the top and
  // move focus to the heading so screen readers announce the new step. Not on first load.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    top.current?.focus({ preventScroll: true });
  }, [stage.kind]);

  const finish = async (context: AttemptContext, score: number, total: number) => {
    let xp: number;
    if (context === "lesson_check") {
      const first = !(await db().lessonProgress.get(`${props.profileId}:${concept.slug}`));
      await saveLessonResult(props.profileId, concept.slug, score, total);
      xp = xpForLessonCheck(score, first);
      await addXp(props.profileId, "lesson", xp);
    } else {
      xp = xpForPractice(score);
      await addXp(props.profileId, "quiz", xp);
    }
    const badges = await settleRewards(props.profileId, props.catalog);
    setStage({ kind: "result", context, score, total, xp, badges });
  };

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-3.5 py-5 lg:px-8 lg:py-10">
      <div className="flex flex-col gap-1">
        <Link
          href={`/courses/subject?key=${props.subjectKey}`}
          className="text-primary-strong inline-flex min-h-11 items-center gap-1.5 self-start font-semibold"
        >
          <ArrowLeft aria-hidden className="size-5" />
          {props.subjectName}
        </Link>
        <p className="text-muted text-sm font-semibold">{props.chapterTitle}</p>
        {concept.status && concept.status !== "published" ? (
          <p
            role="note"
            className="bg-accent-soft text-accent-ink border-accent/50 self-start rounded-full border-[1.5px] px-3 py-1 text-sm font-bold"
          >
            {t("betaBadge")}
          </p>
        ) : null}
        <h1
          ref={top}
          tabIndex={-1}
          lang={lang}
          className="font-display text-[28px] leading-tight font-bold focus-visible:outline-none lg:text-[36px]"
        >
          {props.title}
        </h1>
        <p className="text-muted flex flex-wrap items-center gap-x-3 text-sm">
          <span className="inline-flex items-center gap-1">
            <Clock aria-hidden className="size-4" />
            {t("minutes", { count: props.minutes })}
          </span>
          {lang !== props.learnerLang ? (
            <span>{t("shownIn", { language: LOCALE_NAMES[lang] })}</span>
          ) : null}
        </p>
      </div>

      {stage.kind === "read" ? (
        <>
          <div lang={lang}>
            <LessonView body={concept.lesson.body} lang={lang} />
          </div>
          <LessonSources sources={concept.sources} officialUrl={props.officialUrl} />
          <section className="border-primary bg-primary-soft flex flex-col gap-3 rounded-2xl border-[1.5px] border-dashed p-4">
            <h2 className="font-display text-xl font-bold">{t("checkTitle")}</h2>
            <p>{t("checkIntro", { count: checks.length })}</p>
            <Button
              size="lg"
              onClick={() =>
                setStage({ kind: "quiz", context: "lesson_check", index: 0, score: 0 })
              }
            >
              {t("startCheck")}
              <ArrowRight aria-hidden />
            </Button>
          </section>
          <SourceNote {...props} />
        </>
      ) : null}

      {stage.kind === "quiz" ? (
        <div lang={lang} className="flex flex-col gap-3">
          <h2 className="font-display text-xl font-bold">
            {stage.context === "practice" ? t("practiceTitle") : t("checkTitle")}
          </h2>
          <QuestionCard
            key={list[stage.index].id}
            question={list[stage.index]}
            lang={lang}
            position={{ n: stage.index + 1, total: list.length }}
            doneLabel={stage.index + 1 < list.length ? t("next") : t("finish")}
            onAttempt={(r) =>
              void recordAttempt({
                profileId: props.profileId,
                questionId: list[stage.index].id,
                conceptId: concept.id,
                context: stage.context,
                correct: r.correct,
                response: r.response,
                timeMs: r.timeMs,
              })
            }
            onDone={(firstTry) => {
              const score = stage.score + (firstTry ? 1 : 0);
              if (stage.index + 1 < list.length)
                setStage({ ...stage, index: stage.index + 1, score });
              else void finish(stage.context, score, list.length);
            }}
          />
          {stage.context === "lesson_check" ? (
            <Button variant="ghost" onClick={() => setStage({ kind: "read" })}>
              <ArrowLeft aria-hidden />
              {t("backToLesson")}
            </Button>
          ) : null}
        </div>
      ) : null}

      {stage.kind === "result" ? (
        <section
          aria-live="polite"
          className="bg-card border-line flex flex-col items-center gap-3 rounded-2xl border-[1.5px] p-6 text-center"
        >
          <span className="bg-accent-soft text-accent-ink grid size-20 place-items-center rounded-full">
            {stage.score === stage.total ? (
              <Award aria-hidden className="size-10" />
            ) : (
              <Sparkles aria-hidden className="size-10" />
            )}
          </span>
          <h2 className="font-display text-2xl font-bold">
            {t("resultTitle", { score: stage.score, total: stage.total })}
          </h2>
          <p className="text-muted max-w-md">
            {stage.score === stage.total ? t("resultGreat") : t("resultKeepGoing")}
          </p>
          {stage.xp > 0 ? (
            <p className="text-success font-bold">{tl("xpGained", { count: stage.xp })}</p>
          ) : null}
          <NewBadges codes={stage.badges} lang={props.learnerLang} />
          <div className="mt-2 flex w-full max-w-sm flex-col gap-2.5">
            {props.next ? (
              <Link
                href={`/lesson?c=${props.next.slug}`}
                className={buttonVariants({ size: "lg", block: true })}
              >
                {t("nextLesson")}: {props.next.title}
              </Link>
            ) : null}
            {stage.context === "lesson_check" && practice.length ? (
              <Button
                variant="outline"
                size="lg"
                block
                onClick={() => setStage({ kind: "quiz", context: "practice", index: 0, score: 0 })}
              >
                {t("practiceMore", { count: practice.length })}
              </Button>
            ) : null}
            <Button variant="ghost" block onClick={() => setStage({ kind: "read" })}>
              <RotateCcw aria-hidden />
              {t("readAgain")}
            </Button>
            <Link
              href={`/courses/subject?key=${props.subjectKey}`}
              className={buttonVariants({ variant: "ghost", block: true })}
            >
              {t("backToChapter")}
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function SourceNote({
  ncertRef,
  source,
  concept,
}: {
  ncertRef: string | null;
  source?: { title: string; url: string; licence: string; attribution: string };
  concept: PackConcept;
}) {
  const t = useTranslations("lesson");
  const l = concept.lesson;
  return (
    <footer className="text-muted border-line flex flex-col gap-1 border-t pt-4 text-sm">
      {ncertRef ? <p>{t("alignedTo", { ref: ncertRef })}</p> : null}
      {source ? (
        <p>
          {source.attribution}{" "}
          <a
            href={source.url}
            className="text-primary-strong underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            {source.title}
          </a>
        </p>
      ) : null}
      {l.reviewedBy && l.reviewedOn ? (
        <p>{t("reviewedBy", { name: l.reviewedBy, date: l.reviewedOn })}</p>
      ) : null}
      {l.machineTranslated ? <p>{t("machineTranslated")}</p> : null}
    </footer>
  );
}
