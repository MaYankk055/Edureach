"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { SummaryBody } from "@/lib/content/schemas";
import { cn } from "@/lib/utils";

export function NotesView({ notes, lang }: { notes: SummaryBody; lang: string }) {
  const t = useTranslations("ai");
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  return (
    <div lang={lang} className="flex flex-col gap-4">
      <section className="bg-card border-line rounded-2xl border-[1.5px] p-4">
        <h2 className="font-display text-xl font-bold">{t("keyPoints")}</h2>
        <ul className="mt-2 list-disc pl-6 leading-relaxed">
          {notes.key_points.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      </section>
      {notes.glossary.length ? (
        <section className="bg-card border-line rounded-2xl border-[1.5px] p-4">
          <h2 className="font-display text-xl font-bold">{t("glossary")}</h2>
          <dl className="mt-2 grid gap-2">
            {notes.glossary.map((g, i) => (
              <div key={i}>
                <dt className="inline font-bold">{g.term}: </dt>
                <dd className="text-muted inline">{g.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {notes.flashcards.length ? (
        <section>
          <h2 className="font-display text-xl font-bold">{t("flashcards")}</h2>
          <p className="text-muted text-sm">{t("flashcardsHint")}</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {notes.flashcards.map((f, i) => {
              const open = flipped.has(i);
              return (
                <li key={i}>
                  <button
                    type="button"
                    aria-pressed={open}
                    onClick={() => {
                      const next = new Set(flipped);
                      if (open) next.delete(i);
                      else next.add(i);
                      setFlipped(next);
                    }}
                    className={cn(
                      "min-h-24 w-full rounded-2xl border-[1.5px] p-3 text-left",
                      open ? "border-success bg-success-soft" : "border-primary/40 bg-primary-soft",
                    )}
                  >
                    <span className="block font-bold">{f.front}</span>
                    {open ? (
                      <span className="mt-1 block">{f.back}</span>
                    ) : (
                      <span className="text-muted text-sm">{t("tapToSee")}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
