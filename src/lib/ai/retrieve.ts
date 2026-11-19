import MiniSearch from "minisearch";
import type { Block } from "@/lib/content/schemas";
import type { ChapterPack } from "@/lib/content/types";
import type { Citation } from "./types";

/**
 * BM25-style search over published lesson text (ADR-0004: MiniSearch). The same code runs on the
 * server, to ground AI answers, and on the device, as the offline tutor. Passages come only
 * from published (reviewed) packs, so the tutor never cites unreviewed text.
 */
export interface Passage {
  id: string;
  conceptSlug: string;
  title: string;
  kind: Block["type"] | "key_terms";
  text: string;
}

function blockText(b: Block): string {
  switch (b.type) {
    case "text":
    case "activity":
      return [b.title, b.text].filter(Boolean).join(". ").replace(/\*\*/g, "");
    case "tip":
      return b.text.replace(/\*\*/g, "");
    case "example":
      return [b.title, b.problem, ...b.steps, b.answer].filter(Boolean).join(" ");
    case "visual":
      return [b.alt, b.caption].filter(Boolean).join(". ");
    case "math":
      return [b.caption, b.tex].filter(Boolean).join(": ");
  }
}

export function passagesFrom(packs: ChapterPack[], titleOf: (slug: string) => string): Passage[] {
  return packs.flatMap((pack) =>
    pack.concepts.flatMap((c) => [
      ...c.lesson.body.blocks.map((b, i) => ({
        id: `${pack.lang}:${c.slug}:${i}`,
        conceptSlug: c.slug,
        title: titleOf(c.slug),
        kind: b.type,
        text: blockText(b),
      })),
      ...(c.lesson.body.key_terms.length
        ? [
            {
              id: `${pack.lang}:${c.slug}:terms`,
              conceptSlug: c.slug,
              title: titleOf(c.slug),
              kind: "key_terms" as const,
              text: c.lesson.body.key_terms.map((k) => `${k.term}: ${k.meaning}`).join(". "),
            },
          ]
        : []),
    ]),
  );
}

/** Splits on anything that isn't a letter, a combining mark (Indic vowel signs) or a digit. */
const tokenize = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);

export function buildIndex(passages: Passage[]): MiniSearch<Passage> {
  const index = new MiniSearch<Passage>({
    fields: ["title", "text"],
    storeFields: ["conceptSlug", "title", "kind", "text"],
    tokenize,
    searchOptions: { boost: { title: 2 }, fuzzy: 0.2, prefix: true, tokenize },
  });
  index.addAll(passages);
  return index;
}

/** The best passages for a question, at most one per lesson block, numbered for citation. */
export function retrieve(index: MiniSearch<Passage>, query: string, k = 4): Citation[] {
  if (!query.trim()) return [];
  return index
    .search(query)
    .slice(0, k)
    .map((r, i) => ({
      n: i + 1,
      conceptSlug: r.conceptSlug as string,
      title: r.title as string,
      text: (r.text as string).slice(0, 700),
    }));
}
