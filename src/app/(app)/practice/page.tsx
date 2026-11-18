"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Dumbbell, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActiveProfile } from "@/components/providers";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { MasteryChip } from "@/components/learning/mastery";
import { NewBadges } from "@/components/learning/new-badges";
import { QuestionSession, type SessionItem } from "@/components/learning/session";
import { Button, buttonVariants } from "@/components/ui/button";
import { findConcept, tr } from "@/lib/content/catalog";
import { useCatalog, useChapterPacks } from "@/lib/content/client";
import type { Catalog, ChapterPack } from "@/lib/content/types";
import { isDue, pickPractice, recommend, xpForPractice } from "@/lib/engine";
import { addXp, settleRewards, useLearner, type LearnerView } from "@/lib/learning/learner";
import { useNow } from "@/lib/use-now";
import { lessonGrade, pathForGrade, sessionLang, type PathEntry } from "@/lib/learning/path";
import type { LocalProfile } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";

export default function PracticePage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <Practice />
    </Suspense>
  );
}

/** Which concepts to practise, from the URL: one concept, due reviews, a subject, or "what's best". */
function chooseTargets(
  params: URLSearchParams,
  catalog: Catalog,
  profile: LocalProfile,
  learner: LearnerView,
  now: number,
): PathEntry[] {
  const path = pathForGrade(catalog, lessonGrade(profile.gradeLevel), profile.lang).filter(
    (e) => e.available,
  );
  const slug = params.get("c");
  if (slug) {
    const at = findConcept(catalog, slug);
    if (!at) return [];
    return [
      {
        id: at.concept.id,
        slug,
        subject: at.subject.key,
        prerequisites: at.concept.prerequisites,
        available: true,
        concept: at.concept,
        subjectInfo: at.subject,
        chapterKey: at.chapter.key,
      },
    ];
  }
  const started = (e: PathEntry) => learner.states.has(e.id) || learner.completed.has(e.slug);
  const pk = (e: PathEntry) => learner.states.get(e.id)?.pKnown ?? 0;
  if (params.get("mode") === "review") {
    return path.filter((e) => isDue(learner.states.get(e.id)?.review ?? null, now));
  }
  const subject = params.get("subject");
  if (subject) {
    const inSubject = path.filter((e) => e.subject === subject);
    const begun = inSubject.filter(started).sort((a, b) => pk(a) - pk(b));
    return begun.length ? begun : inSubject.slice(0, 2);
  }
  const recs = recommend(path, learner.states, learner.completed, now).filter(
    (r) => r.kind !== "next",
  );
  if (recs.length) return recs.map((r) => path.find((e) => e.id === r.conceptId)!);
  return path
    .filter(started)
    .sort((a, b) => pk(a) - pk(b))
    .slice(0, 4);
}

function Practice() {
  const t = useTranslations("learn");
  const params = useSearchParams();
  const profile = useActiveProfile();
  const catalog = useCatalog();
  const learner = useLearner(profile?.id, catalog.status === "ready" ? catalog.data : null);
  const [round, setRound] = useState(0);
  if (!profile || !learner || catalog.status === "loading") return <LoadingState />;
  if (catalog.status !== "ready") return <ErrorState />;
  return (
    <Setup
      key={round}
      catalog={catalog.data}
      profile={profile}
      learner={learner}
      params={params}
      onAgain={() => setRound(round + 1)}
      title={params.get("mode") === "review" ? t("reviewTitle") : t("practiceTitle")}
    />
  );
}

function Setup(props: {
  catalog: Catalog;
  profile: LocalProfile;
  learner: LearnerView;
  params: URLSearchParams;
  title: string;
  onAgain: () => void;
}) {
  const t = useTranslations("learn");
  // Frozen when the session starts, so answers recorded during it don't reshuffle the questions.
  const [targets] = useState(() =>
    chooseTargets(props.params, props.catalog, props.profile, props.learner, Date.now()),
  );
  const lang = sessionLang(
    targets.map((e) => e.concept),
    props.profile.lang,
  );
  const usable = targets.filter((e) => lang && e.concept.published.includes(lang));
  const packs = useChapterPacks(
    usable.map((e) => e.chapterKey),
    lang,
    props.catalog.version,
  );

  const header = (
    <header className="flex flex-col gap-1">
      <Link
        href="/home"
        className="text-primary-strong inline-flex min-h-11 items-center gap-1.5 self-start font-semibold"
      >
        <ArrowLeft aria-hidden className="size-5" />
        {t("backHome")}
      </Link>
      <h1 className="font-display flex items-center gap-2 text-[28px] leading-tight font-bold lg:text-[36px]">
        <Dumbbell aria-hidden className="text-primary size-8" />
        {props.title}
      </h1>
    </header>
  );

  if (!usable.length || !lang)
    return (
      <Page>
        {header}
        <p className="text-muted text-lg">
          {props.params.get("mode") === "review" ? t("nothingDue") : t("nothingToPractise")}
        </p>
        <Link href="/courses" className={buttonVariants({ size: "lg" })}>
          {t("openCourses")}
        </Link>
      </Page>
    );
  if (packs.status === "loading") return <LoadingState />;
  if (packs.status !== "ready") return <ErrorState />;
  return (
    <Page>
      {header}
      <Run {...props} targets={usable} lang={lang} packs={packs.data} />
    </Page>
  );
}

function Run({
  catalog,
  profile,
  learner,
  targets,
  lang,
  packs,
  onAgain,
}: {
  catalog: Catalog;
  profile: LocalProfile;
  learner: LearnerView;
  targets: PathEntry[];
  lang: Locale;
  packs: ChapterPack[];
  onAgain: () => void;
}) {
  const t = useTranslations("learn");
  const [items] = useState<SessionItem[]>(() => {
    const byId = new Map(
      packs.flatMap((p) =>
        p.concepts.flatMap((c) => c.questions.map((q) => [q.id, { q, c }] as const)),
      ),
    );
    const picked = pickPractice(
      targets.map((e) => e.id),
      [...byId.values()].map(({ q, c }) => ({
        id: q.id,
        conceptId: c.id,
        difficulty: q.difficulty,
        check: q.check,
      })),
      learner.states,
      learner.recentlyCorrect,
      5,
    );
    return picked.map((s) => ({ question: byId.get(s.id)!.q, conceptId: s.conceptId }));
  });
  const live = useLearner(profile.id, catalog);
  const now = useNow();
  const [result, setResult] = useState<{
    score: number;
    total: number;
    xp: number;
    badges: string[];
  } | null>(null);

  if (!result)
    return (
      <QuestionSession
        items={items}
        lang={lang}
        context="practice"
        profileId={profile.id}
        onFinish={async (score, total) => {
          const xp = xpForPractice(score);
          await addXp(profile.id, "quiz", xp);
          const badges = await settleRewards(profile.id, catalog);
          setResult({ score, total, xp, badges });
        }}
      />
    );

  const practised = targets.filter((e) => items.some((i) => i.conceptId === e.id));
  return (
    <section
      aria-live="polite"
      className="bg-card border-line flex flex-col items-center gap-3 rounded-2xl border-[1.5px] p-6 text-center"
    >
      <span className="bg-accent-soft text-accent-ink grid size-20 place-items-center rounded-full">
        <Sparkles aria-hidden className="size-10" />
      </span>
      <h2 className="font-display text-2xl font-bold">
        {t("practiceResult", { score: result.score, total: result.total })}
      </h2>
      <p className="text-success font-bold">{t("xpGained", { count: result.xp })}</p>
      <NewBadges codes={result.badges} lang={profile.lang} />
      <ul className="flex w-full max-w-md flex-col gap-2 text-left">
        {practised.map((e) => (
          <li
            key={e.id}
            className="border-line flex items-center justify-between gap-2 rounded-xl border p-2.5"
          >
            <span className="font-semibold">{tr(e.concept.title, profile.lang)}</span>
            <MasteryChip state={live?.states.get(e.id)} now={now} />
          </li>
        ))}
      </ul>
      <div className="mt-2 flex w-full max-w-sm flex-col gap-2.5">
        <Button size="lg" block onClick={onAgain}>
          {t("practiseAgain")}
        </Button>
        <Link href="/home" className={buttonVariants({ variant: "ghost", block: true })}>
          {t("backHome")}
        </Link>
      </div>
    </section>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-3.5 py-5 lg:px-8 lg:py-10">
      {children}
    </div>
  );
}
