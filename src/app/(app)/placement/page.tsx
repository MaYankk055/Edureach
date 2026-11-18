"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Compass } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActiveProfile } from "@/components/providers";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { NewBadges } from "@/components/learning/new-badges";
import { QuestionSession, type SessionItem } from "@/components/learning/session";
import { Button, buttonVariants } from "@/components/ui/button";
import { tr } from "@/lib/content/catalog";
import { useCatalog, useChapterPacks } from "@/lib/content/client";
import type { Catalog, ChapterPack } from "@/lib/content/types";
import { pickPlacement, recommend, XP } from "@/lib/engine";
import {
  addXp,
  loadLearner,
  setPlacement,
  settleRewards,
  subjectIndex,
  summarise,
} from "@/lib/learning/learner";
import {
  lessonGrade,
  pathForGrade,
  recommendationHref,
  sessionLang,
  type PathEntry,
} from "@/lib/learning/path";
import type { LocalProfile } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";

/**
 * Placement check (FR-ADAPT-4): one question per concept of the learner's class, one try each.
 * The answers are ordinary attempts (context "placement"), so the engine starts from them.
 */
export default function PlacementPage() {
  const profile = useActiveProfile();
  const catalog = useCatalog();
  if (!profile || catalog.status === "loading") return <LoadingState />;
  if (catalog.status !== "ready") return <ErrorState />;
  return <Setup catalog={catalog.data} profile={profile} />;
}

function Setup({ catalog, profile }: { catalog: Catalog; profile: LocalProfile }) {
  const t = useTranslations("learn");
  const router = useRouter();
  const grade = lessonGrade(profile.gradeLevel);
  const path = pathForGrade(catalog, grade, profile.lang).filter((e) => e.available);
  const lang = sessionLang(
    path.map((e) => e.concept),
    profile.lang,
  );
  const usable = path.filter((e) => lang && e.concept.published.includes(lang));
  const packs = useChapterPacks(
    usable.map((e) => e.chapterKey),
    lang,
    catalog.version,
  );
  const [started, setStarted] = useState(false);

  const skip = async () => {
    await setPlacement(profile.id, "skipped");
    router.push("/home");
  };

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-3.5 py-5 lg:px-8 lg:py-10">
      <header>
        <h1 className="font-display flex items-center gap-2 text-[28px] leading-tight font-bold lg:text-[36px]">
          <Compass aria-hidden className="text-primary size-8" />
          {t("placementTitle")}
        </h1>
        <p className="text-muted">{t("placementLead", { grade })}</p>
      </header>
      {!usable.length || !lang ? (
        <>
          <p className="text-lg">{t("placementEmpty")}</p>
          <Link href="/home" className={buttonVariants({ size: "lg" })}>
            {t("backHome")}
          </Link>
        </>
      ) : packs.status === "loading" ? (
        <LoadingState />
      ) : packs.status !== "ready" ? (
        <ErrorState />
      ) : started ? (
        <Run catalog={catalog} profile={profile} path={usable} lang={lang} packs={packs.data} />
      ) : (
        <div className="flex flex-col gap-3">
          <p>{t("placementHow")}</p>
          <Button size="lg" onClick={() => setStarted(true)}>
            {t("placementStart")}
            <ArrowRight aria-hidden />
          </Button>
          <Button variant="ghost" onClick={() => void skip()}>
            {t("placementSkip")}
          </Button>
        </div>
      )}
    </div>
  );
}

function Run({
  catalog,
  profile,
  path,
  lang,
  packs,
}: {
  catalog: Catalog;
  profile: LocalProfile;
  path: PathEntry[];
  lang: Locale;
  packs: ChapterPack[];
}) {
  const t = useTranslations("learn");
  const [items] = useState<SessionItem[]>(() => {
    const concepts = new Map(packs.flatMap((p) => p.concepts.map((c) => [c.id, c] as const)));
    const ordered = path.map((e) => concepts.get(e.id)).filter((c) => !!c);
    const picked = pickPlacement(
      ordered.map((c) => ({
        conceptId: c.id,
        questions: c.questions.map((q) => ({
          id: q.id,
          conceptId: c.id,
          difficulty: q.difficulty,
          check: q.check,
        })),
      })),
      8,
    );
    return picked.map((s) => ({
      question: concepts.get(s.conceptId)!.questions.find((q) => q.id === s.id)!,
      conceptId: s.conceptId,
    }));
  });
  const [result, setResult] = useState<{
    score: number;
    total: number;
    next: { href: string; title: string } | null;
    badges: string[];
  } | null>(null);

  if (!result)
    return (
      <QuestionSession
        items={items}
        lang={lang}
        context="placement"
        profileId={profile.id}
        singleTry
        onFinish={async (score, total) => {
          await setPlacement(profile.id, "done");
          await addXp(profile.id, "placement", XP.placement);
          const badges = await settleRewards(profile.id, catalog);
          const view = summarise(await loadLearner(profile.id), Date.now(), subjectIndex(catalog));
          const rec = recommend(path, view.states, view.completed, Date.now()).find(
            (r) => r.kind === "next",
          );
          const entry = rec ? path.find((e) => e.id === rec.conceptId) : undefined;
          setResult({
            score,
            total,
            badges,
            next:
              rec && entry
                ? { href: recommendationHref(rec), title: tr(entry.concept.title, profile.lang) }
                : null,
          });
        }}
      />
    );

  return (
    <section
      aria-live="polite"
      className="bg-card border-line flex flex-col items-center gap-3 rounded-2xl border-[1.5px] p-6 text-center"
    >
      <h2 className="font-display text-2xl font-bold">
        {t("placementResult", { score: result.score, total: result.total })}
      </h2>
      <p className="text-success font-bold">{t("xpGained", { count: XP.placement })}</p>
      <NewBadges codes={result.badges} lang={profile.lang} />
      {result.next ? (
        <>
          <p className="text-muted">{t("startHere")}</p>
          <Link href={result.next.href} className={buttonVariants({ size: "lg" })}>
            {result.next.title}
            <ArrowRight aria-hidden />
          </Link>
        </>
      ) : (
        <p className="text-muted">{t("allCaughtUp")}</p>
      )}
      <Link href="/home" className={buttonVariants({ variant: "ghost" })}>
        {t("backHome")}
      </Link>
    </section>
  );
}
