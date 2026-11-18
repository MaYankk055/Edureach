"use client";

import { useState } from "react";
import { ListChecks, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { ModeBanner } from "@/components/ai/mode-banner";
import { LoadingState } from "@/components/content/load-state";
import { QuestionSession, type SessionItem } from "@/components/learning/session";
import { useActiveProfile } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { aiMode, callAi } from "@/lib/ai/client";
import type { QuizSchema } from "@/lib/ai/handler";
import { useLocalIndex } from "@/lib/ai/use-local-index";
import { tr } from "@/lib/content/catalog";
import type { PackQuestion } from "@/lib/content/types";
import type { LocalProfile } from "@/lib/db";
import { pickPractice, xpForPractice } from "@/lib/engine";
import { addXp, settleRewards, useLearner } from "@/lib/learning/learner";
import { lessonGrade } from "@/lib/learning/path";
import { useOnline } from "@/lib/use-online";
import { useApp } from "@/stores/app";
import type { z } from "zod";

/**
 * Quiz Maker (FR-AI-3). Online with an account: the AI writes questions from the lesson passages.
 * Otherwise: questions from the reviewed question bank on the device.
 */
export default function QuizPage() {
  const profile = useActiveProfile();
  if (!profile) return null;
  return <Quiz key={profile.id} profile={profile} />;
}

function Quiz({ profile }: { profile: LocalProfile }) {
  const t = useTranslations("ai");
  const online = useOnline();
  const signedIn = !!useApp((s) => s.session);
  const mode = aiMode(profile, online, signedIn);
  const local = useLocalIndex(profile);
  const learner = useLearner(profile.id, local.catalog);
  const [slug, setSlug] = useState("");
  const [count, setCount] = useState(5);
  const [items, setItems] = useState<{ list: SessionItem[]; ai: boolean } | null>(null);
  const [result, setResult] = useState<{ score: number; total: number; xp: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitHit, setLimitHit] = useState(false);

  if (local.loading || !learner) return <LoadingState />;
  const chosen = local.path.find((e) => e.slug === slug) ?? local.path[0];
  const lang = local.lang ?? profile.lang;

  const fromBank = () => {
    const concept = local.packs?.flatMap((p) => p.concepts).find((c) => c.slug === chosen.slug);
    if (!concept) return [];
    const picked = pickPractice(
      [concept.id],
      concept.questions.map((q) => ({
        id: q.id,
        conceptId: concept.id,
        difficulty: q.difficulty,
        check: q.check,
      })),
      learner.states,
      learner.recentlyCorrect,
      count,
    );
    return picked.map((p) => ({
      question: concept.questions.find((q) => q.id === p.id)!,
      conceptId: concept.id,
    }));
  };

  const start = async () => {
    setError(null);
    setResult(null);
    if (mode !== "online" || limitHit) {
      setItems({ list: fromBank(), ai: false });
      return;
    }
    setBusy(true);
    const res = await callAi({
      tool: "quiz",
      profileId: profile.id,
      lang,
      messages: [
        {
          role: "user",
          content: `Make ${count} practice questions about "${tr(chosen.concept.title, lang)}" for Class ${lessonGrade(profile.gradeLevel)}.`,
        },
      ],
    });
    setBusy(false);
    if (res.kind === "answer") {
      // Citation markers ("[1]") make sense in chat, not inside quiz questions.
      const plain = <T,>(x: T): T =>
        typeof x === "string" ? (x.replace(/\s?\[\d+\]/g, "") as T) : x;
      const data = res.data as z.infer<typeof QuizSchema>;
      for (const q of data.questions) {
        q.stem = plain(q.stem);
        q.explanation = plain(q.explanation);
        q.hint = plain(q.hint);
        if (q.type === "mcq") for (const o of q.options) o.text = plain(o.text);
      }
      setItems({
        ai: true,
        list: data.questions.map((q) => ({
          conceptId: chosen.id,
          question: {
            id: crypto.randomUUID(),
            difficulty: 0.5,
            check: false,
            ...(q.type === "mcq"
              ? {
                  type: "mcq" as const,
                  body: {
                    stem: q.stem,
                    options: q.options,
                    hint: q.hint,
                    explanation: q.explanation,
                  },
                }
              : {
                  type: "fill" as const,
                  body: {
                    stem: q.stem,
                    answer: q.answer,
                    accept: q.accept,
                    hint: q.hint,
                    explanation: q.explanation,
                  },
                }),
          } as PackQuestion,
        })),
      });
    } else {
      if (res.kind === "error" && res.status === 429) setLimitHit(true);
      setError(res.kind === "refusal" ? res.text : t("quizFallback"));
      setItems({ list: fromBank(), ai: false });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-3.5 py-5 lg:px-8 lg:py-10">
      <header>
        <h1 className="font-display flex items-center gap-2 text-[28px] leading-tight font-bold lg:text-[36px]">
          <ListChecks aria-hidden className="text-primary size-8" />
          {t("quizTitle")}
        </h1>
        <p className="text-muted">{mode === "online" ? t("quizLeadAi") : t("quizLeadBank")}</p>
      </header>
      <ModeBanner mode={mode} limitHit={limitHit} />
      {!local.path.length ? (
        <p className="text-lg">{t("noLessons")}</p>
      ) : items && !result ? (
        <>
          {error ? <p className="bg-wash rounded-xl p-3 text-sm">{error}</p> : null}
          {items.ai ? (
            <p className="text-muted flex items-center gap-1.5 text-sm">
              <Sparkles aria-hidden className="size-4" />
              {t("aiMade")}
            </p>
          ) : null}
          <QuestionSession
            items={items.list}
            lang={lang}
            context="quiz"
            profileId={profile.id}
            record={!items.ai}
            onFinish={async (score, total) => {
              const xp = items.ai ? 0 : xpForPractice(score);
              if (xp) await addXp(profile.id, "quiz", xp);
              await settleRewards(profile.id, local.catalog);
              setResult({ score, total, xp });
            }}
          />
        </>
      ) : (
        <div className="bg-card border-line flex flex-col gap-4 rounded-2xl border-[1.5px] p-4">
          {result ? (
            <p aria-live="polite" className="font-display text-xl font-bold">
              {t("quizResult", { score: result.score, total: result.total })}
              {result.xp ? <span className="text-success ml-2">+{result.xp} XP</span> : null}
            </p>
          ) : null}
          <label className="flex flex-col gap-1 font-semibold">
            {t("topic")}
            <select
              value={chosen.slug}
              onChange={(e) => setSlug(e.target.value)}
              className="border-line bg-card min-h-12 rounded-xl border-[1.5px] px-3"
            >
              {local.path.map((e) => (
                <option key={e.slug} value={e.slug}>
                  {tr(e.subjectInfo.name, lang)}: {tr(e.concept.title, lang)}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="flex flex-col gap-1">
            <legend className="font-semibold">{t("howMany")}</legend>
            <div className="flex gap-2">
              {[3, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={count === n}
                  onClick={() => setCount(n)}
                  className={`min-h-12 min-w-12 rounded-xl border-[1.5px] px-3 font-bold ${count === n ? "border-primary bg-primary-soft" : "border-line bg-card"}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <Button size="lg" onClick={() => void start()} disabled={busy}>
            {busy ? t("thinking") : result ? t("quizAgain") : t("quizStart")}
          </Button>
        </div>
      )}
    </div>
  );
}
