"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ClipboardCopy, ShieldCheck, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { LessonView } from "@/components/content/lesson-view";
import { ErrorState, LoadingState } from "@/components/content/load-state";
import { QuestionAnswerKey } from "@/components/content/question-card";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/ui/logo";
import { tr } from "@/lib/content/catalog";
import { PREVIEW_BASE, useCatalog, useChapterPack } from "@/lib/content/client";
import {
  decideReview,
  fetchOpenReviews,
  fetchReviewQuestions,
  type ReviewItem,
} from "@/lib/content/queries";
import type { FillBody, McqBody } from "@/lib/content/schemas";
import type { QuestionRow } from "@/lib/content/types";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/config";
import { getSupabase } from "@/lib/supabase/client";
import { useAccountRole } from "@/lib/use-role";
import { cn } from "@/lib/utils";
import { useApp } from "@/stores/app";

/**
 * Content review (Phase 2). Signed-in reviewers work through the queue in Postgres. Without a
 * reviewer account, a local preview of unreviewed packs is shown when it has been built.
 */
export default function ReviewPage() {
  const t = useTranslations("review");
  const session = useApp((s) => s.session);
  const authReady = useApp((s) => s.authReady);
  const role = useAccountRole();

  const isReviewer = role === "reviewer" || role === "admin";

  return (
    <main id="main" className="bg-bg flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-5 px-3.5 py-6 lg:px-8">
        <Link href="/home" className="w-fit rounded-xl">
          <Wordmark compact />
        </Link>
        <header>
          <h1 className="font-display flex items-center gap-2 text-3xl font-bold">
            <ShieldCheck aria-hidden className="text-primary size-8" />
            {t("title")}
          </h1>
          <p className="text-muted">{t("lead")}</p>
        </header>
        {!authReady || role === undefined ? (
          <LoadingState />
        ) : isReviewer ? (
          <ReviewQueue />
        ) : (
          <>
            <p className="bg-wash rounded-xl p-3 text-sm">
              {session ? t("notReviewer") : t("signInNeeded")}
            </p>
            <LocalPreview />
          </>
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Supabase review queue
// ---------------------------------------------------------------------------

function ReviewQueue() {
  const t = useTranslations("review");
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    fetchOpenReviews(sb).then(setItems, () => setError(true));
  }, []);

  if (error) return <ErrorState message={t("error")} />;
  if (!items) return <LoadingState />;
  const current = items.find((i) => i.queue.id === selected) ?? null;

  return (
    <div className="flex flex-col gap-4">
      {notice ? (
        <p role="status" className="bg-success-soft text-success rounded-xl p-3 font-semibold">
          {notice}
        </p>
      ) : null}
      {items.length === 0 ? <p className="text-muted text-lg">{t("empty")}</p> : null}
      {current ? (
        <ReviewDetail
          item={current}
          onBack={() => setSelected(null)}
          onDecided={(decision) => {
            setItems(items.filter((i) => i.queue.id !== current.queue.id));
            setSelected(null);
            setNotice(decision === "approved" ? t("approvedNotice") : t("rejectedNotice"));
          }}
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((i) => (
            <li key={i.queue.id}>
              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setSelected(i.queue.id);
                }}
                className="border-line bg-card hover:border-primary/60 flex min-h-16 w-full items-center gap-3 rounded-2xl border-[1.5px] p-3 text-left"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-bold" lang={i.lesson.lang}>
                    {i.concept ? tr(i.concept.title_i18n, i.lesson.lang) : i.lesson.concept_id}
                  </span>
                  <span className="text-muted text-sm">
                    {LOCALE_NAMES[i.lesson.lang]} ·{" "}
                    {i.queue.reason === "machine_translated" ? t("reasonMt") : t("reasonAi")}
                    {i.concept ? ` · ${i.concept.slug}` : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReviewDetail({
  item,
  onBack,
  onDecided,
}: {
  item: ReviewItem;
  onBack: () => void;
  onDecided: (d: "approved" | "rejected") => void;
}) {
  const t = useTranslations("review");
  const [questions, setQuestions] = useState<QuestionRow[] | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    fetchReviewQuestions(sb, item.lesson).then(setQuestions, () => setQuestions([]));
  }, [item.lesson]);

  const decide = async (decision: "approved" | "rejected") => {
    const sb = getSupabase();
    if (!sb) return;
    if (decision === "rejected" && !notes.trim()) {
      setError(t("notesRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await decideReview(sb, item.queue.id, decision, notes.trim());
      onDecided(decision);
    } catch {
      setError(t("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Button variant="ghost" className="self-start" onClick={onBack}>
        {t("backToQueue")}
      </Button>
      <h2 lang={item.lesson.lang} className="font-display text-2xl font-bold">
        {item.concept ? tr(item.concept.title_i18n, item.lesson.lang) : ""}
        <span className="text-muted ml-2 text-base font-normal">
          {LOCALE_NAMES[item.lesson.lang]}
        </span>
      </h2>
      <div lang={item.lesson.lang}>
        <LessonView body={item.lesson.body} lang={item.lesson.lang} />
      </div>
      <h3 className="font-display text-xl font-bold">{t("answerKey")}</h3>
      {questions === null ? <LoadingState /> : null}
      <div lang={item.lesson.lang} className="flex flex-col gap-2">
        {(questions ?? []).map((q, i) => (
          <QuestionAnswerKey
            key={q.id}
            n={i + 1}
            question={
              q.type === "mcq"
                ? { id: q.id, type: "mcq", difficulty: q.difficulty, body: q.body as McqBody }
                : {
                    id: q.id,
                    type: "fill",
                    difficulty: q.difficulty,
                    body: { ...(q.body as FillBody), accept: (q.body as FillBody).accept ?? [] },
                  }
            }
          />
        ))}
      </div>
      <div className="bg-card border-line flex flex-col gap-3 rounded-2xl border-[1.5px] p-4">
        <label htmlFor="review-notes" className="font-semibold">
          {t("notes")} <span className="text-muted font-normal">({t("notesHint")})</span>
        </label>
        <textarea
          id="review-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={500}
          rows={3}
          className="border-line focus:border-primary rounded-xl border-[1.5px] p-3 outline-none"
        />
        {error ? (
          <p role="alert" className="text-danger font-semibold">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void decide("approved")}>
            <Check aria-hidden />
            {t("approve")}
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void decide("rejected")}>
            <X aria-hidden />
            {t("reject")}
          </Button>
        </div>
        <p className="text-muted text-sm">{t("afterApprove")}</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Local preview (unreviewed packs built with `pnpm content build --preview`)
// ---------------------------------------------------------------------------

function LocalPreview() {
  const t = useTranslations("review");
  const catalog = useCatalog(PREVIEW_BASE);
  const [chapterKey, setChapterKey] = useState<string | null>(null);
  const [lang, setLang] = useState<Locale>("en");
  const chapters =
    catalog.status === "ready"
      ? catalog.data.subjects.flatMap((s) =>
          s.chapters.map((c) => ({
            key: c.key,
            label: `${t("classN", { n: s.grade })} · ${tr(s.name, "en")} · ${tr(c.title, "en")}`,
          })),
        )
      : [];
  const active = chapterKey ?? chapters[0]?.key ?? null;
  const pack = useChapterPack(
    active,
    lang,
    catalog.status === "ready" ? catalog.data.version : null,
    PREVIEW_BASE,
  );

  if (catalog.status === "loading") return <LoadingState />;
  if (catalog.status !== "ready")
    return (
      <div className="bg-card border-line flex flex-col gap-2 rounded-2xl border-[1.5px] p-4">
        <h2 className="text-lg font-bold">{t("previewTitle")}</h2>
        <p>{t("previewHowTo")}</p>
        <pre className="bg-wash overflow-x-auto rounded-xl p-3 text-sm">
          pnpm content build --preview{"\n"}pnpm dev
        </pre>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-accent-soft text-accent-ink rounded-xl p-3 text-sm font-semibold">
        {t("previewWarning")}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="flex flex-1 flex-col gap-1 font-semibold">
          {t("chapter")}
          <select
            value={active ?? ""}
            onChange={(e) => setChapterKey(e.target.value)}
            className="border-line bg-card min-h-12 rounded-xl border-[1.5px] px-3"
          >
            {chapters.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="flex flex-col gap-1">
          <legend className="font-semibold">{t("language")}</legend>
          <div className="flex gap-2">
            {LOCALES.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={l === lang}
                onClick={() => setLang(l)}
                className={cn(
                  "min-h-12 rounded-xl border-[1.5px] px-3 font-semibold",
                  l === lang ? "border-primary bg-primary-soft" : "border-line bg-card",
                )}
              >
                {LOCALE_NAMES[l]}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      {pack.status === "loading" ? <LoadingState /> : null}
      {pack.status === "ready"
        ? pack.data.concepts.map((c) => (
            <section key={c.slug} className="border-line flex flex-col gap-3 border-t pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-bold">{c.slug}</h2>
                <StatusBadge status={c.status ?? "pending_review"} />
              </div>
              <div lang={lang}>
                <LessonView body={c.lesson.body} lang={lang} />
              </div>
              <h3 className="font-display text-xl font-bold">{t("answerKey")}</h3>
              <div lang={lang} className="flex flex-col gap-2">
                {c.questions.map((q, i) => (
                  <QuestionAnswerKey key={q.id} question={q} n={i + 1} />
                ))}
              </div>
              <CommandBox
                command={`pnpm content approve ${c.slug} --lang ${lang} --by "Your name"`}
              />
            </section>
          ))
        : null}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const t = useTranslations("review");
  const tone =
    status === "published"
      ? "bg-success-soft text-success"
      : status === "rejected"
        ? "bg-danger-soft text-danger"
        : "bg-accent-soft text-accent-ink";
  const label =
    status === "published"
      ? t("statusPublished")
      : status === "rejected"
        ? t("statusRejected")
        : t("statusPending");
  return <span className={cn("rounded-full px-3 py-1 text-sm font-semibold", tone)}>{label}</span>;
}

function CommandBox({ command }: { command: string }) {
  const t = useTranslations("review");
  const [copied, setCopied] = useState(false);
  return (
    <div className="bg-wash flex items-center gap-2 rounded-xl p-2 pl-3">
      <code className="min-w-0 flex-1 overflow-x-auto text-sm whitespace-nowrap">{command}</code>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          void navigator.clipboard?.writeText(command).then(() => setCopied(true));
        }}
      >
        <ClipboardCopy aria-hidden />
        {copied ? t("copied") : t("copy")}
      </Button>
    </div>
  );
}
