"use client";

import {
  AlertTriangle,
  BookOpen,
  ExternalLink,
  Hand,
  Lightbulb,
  ListChecks,
  NotebookPen,
  Sprout,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { Block, LessonBody, LessonSource } from "@/lib/content/schemas";
import type { Locale } from "@/lib/i18n/config";
import { ListenButton } from "./listen-button";
import { InlineMath, MathBlock } from "./math";
import { RichText, plainText } from "./rich-text";
import { VisualFigure } from "./visual";

/** A lesson body: objectives, explanation blocks, worked examples, activities, key words. */
export function LessonView({ body, lang }: { body: LessonBody; lang: Locale }) {
  const t = useTranslations("lesson");
  return (
    <div className="flex flex-col gap-4">
      <section className="border-primary/25 bg-primary-soft rounded-2xl border-[1.5px] p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold">
            <ListChecks aria-hidden className="text-primary size-5" />
            {t("objectives")}
          </h2>
          <ListenButton text={body.objectives.join(". ")} lang={lang} />
        </div>
        <ul className="mt-1 list-disc pl-6 text-[17px] leading-relaxed">
          {body.objectives.map((o) => (
            <li key={o}>
              <InlineMath text={o} />
            </li>
          ))}
        </ul>
      </section>

      {body.blocks.map((block, i) => (
        <BlockView key={i} block={block} lang={lang} />
      ))}

      {body.local_example ? (
        <section className="bg-success-soft border-success/30 rounded-2xl border-[1.5px] p-4">
          <h2 className="font-display text-success flex items-center gap-2 text-lg font-bold">
            <Sprout aria-hidden className="size-5" />
            {t("localExample")}
          </h2>
          <div className="mt-1 text-[17px] leading-relaxed">
            <RichText text={body.local_example} />
          </div>
        </section>
      ) : null}

      {body.common_mistakes?.length ? (
        <section className="bg-danger-soft border-danger/30 rounded-2xl border-[1.5px] p-4">
          <h2 className="font-display text-danger flex items-center gap-2 text-lg font-bold">
            <AlertTriangle aria-hidden className="size-5" />
            {t("commonMistakes")}
          </h2>
          <ul className="mt-1 list-disc pl-6 text-[17px] leading-relaxed">
            {body.common_mistakes.map((m) => (
              <li key={m}>
                <InlineMath text={m} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {body.key_terms.length ? (
        <section className="bg-card border-line rounded-2xl border-[1.5px] p-4">
          <h2 className="font-display text-lg font-bold">{t("keyTerms")}</h2>
          <dl className="mt-2 grid gap-2">
            {body.key_terms.map((k) => (
              <div key={k.term} className="flex flex-wrap gap-x-2">
                <dt className="font-bold">
                  <InlineMath text={k.term} />:
                </dt>
                <dd className="text-muted">
                  <InlineMath text={k.meaning} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}

function BlockView({ block, lang }: { block: Block; lang: Locale }) {
  const t = useTranslations("lesson");
  switch (block.type) {
    case "text":
      return (
        <section className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            {block.title ? (
              <h2 className="font-display text-xl font-bold">{block.title}</h2>
            ) : (
              <span />
            )}
            <ListenButton
              text={plainText([block.title, block.text].filter(Boolean).join(". "))}
              lang={lang}
            />
          </div>
          <div className="flex flex-col gap-3 text-[17px] leading-relaxed">
            <RichText text={block.text} />
          </div>
        </section>
      );
    case "example":
      return (
        <section className="bg-card border-line rounded-2xl border-[1.5px] p-4">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold">
              <NotebookPen aria-hidden className="text-primary size-5" />
              {block.title ?? t("example")}
            </h2>
            <ListenButton
              text={plainText([block.problem, ...block.steps, block.answer].join(". "))}
              lang={lang}
            />
          </div>
          {/* RichText renders its own <p> elements, so the wrapper must not be a <p>. */}
          <div className="mt-2 text-[17px] font-semibold">
            <RichText text={block.problem} />
          </div>
          <ol className="mt-2 list-decimal pl-6 text-[17px] leading-relaxed">
            {block.steps.map((s) => (
              <li key={s}>
                <InlineMath text={s} />
              </li>
            ))}
          </ol>
          <p className="bg-success-soft text-success mt-3 rounded-xl px-3 py-2 font-bold">
            {t("answer")}: <InlineMath text={block.answer} />
          </p>
        </section>
      );
    case "activity":
      return (
        <section className="bg-teal-soft border-teal/25 rounded-2xl border-[1.5px] p-4">
          <h2 className="font-display text-teal flex items-center gap-2 text-lg font-bold">
            <Hand aria-hidden className="size-5" />
            {block.title ?? t("activity")}
          </h2>
          <div className="mt-1 text-[17px] leading-relaxed">
            <RichText text={block.text} />
          </div>
        </section>
      );
    case "tip":
      return (
        <aside className="bg-accent-soft border-accent/40 flex gap-3 rounded-2xl border-[1.5px] p-4">
          <Lightbulb aria-hidden className="text-accent-ink mt-0.5 size-6 shrink-0" />
          <div className="text-[17px] leading-relaxed">
            <span className="text-accent-ink font-bold">{t("tip")}: </span>
            <RichText text={block.text} className="inline" />
          </div>
        </aside>
      );
    case "math":
      return (
        <figure className="bg-card border-line flex flex-col gap-1 rounded-2xl border-[1.5px] p-4">
          <MathBlock tex={block.tex} />
          {block.caption ? (
            <figcaption className="text-muted text-center font-semibold">
              <InlineMath text={block.caption} />
            </figcaption>
          ) : null}
        </figure>
      );
    case "visual":
      return (
        <figure className="bg-card border-line flex flex-col gap-2 rounded-2xl border-[1.5px] p-4">
          <VisualFigure visual={block.visual} alt={block.alt} />
          {block.caption ? (
            <figcaption className="text-muted text-center font-semibold">
              {block.caption}
            </figcaption>
          ) : null}
        </figure>
      );
  }
}

/**
 * Where the lesson's facts come from, with licences, and a link to the official NCERT chapter
 * for the full textbook text (EduReach never reproduces it).
 */
export function LessonSources({
  sources,
  officialUrl,
}: {
  sources?: LessonSource[];
  officialUrl?: string;
}) {
  const t = useTranslations("lesson");
  if (!sources?.length && !officialUrl) return null;
  return (
    <section className="border-line text-muted flex flex-col gap-2 rounded-2xl border-[1.5px] border-dashed p-4 text-sm">
      {officialUrl ? (
        <a
          href={officialUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary-strong flex min-h-11 items-center gap-2 font-bold underline"
        >
          <BookOpen aria-hidden className="size-5" />
          {t("officialChapter")}
          <ExternalLink aria-hidden className="size-4" />
        </a>
      ) : null}
      {sources?.length ? (
        <>
          <h2 className="text-ink font-bold">{t("sources")}</h2>
          <ul className="flex flex-col gap-1.5">
            {sources.map((s) => (
              <li key={s.url + s.title}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">
                  {s.title}
                </a>{" "}
                · {s.author} · {s.licence}
                {s.status === "needs_verification" ? ` · ${t("needsVerification")}` : ""}
                <br />
                <span className="text-xs">{s.attribution}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
