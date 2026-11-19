import { LOCALES, type Locale } from "@/lib/i18n/config";
import { ChapterFileSchema, type Review } from "../schemas";
import { effectiveStatus, langsOf, needsReview, reviewHash } from "./model";

export interface ReviewDecision {
  /** "all", a chapter key, or a concept slug. */
  target: string;
  langs: Locale[];
  status: Review["status"];
  by: string;
  on: string; // YYYY-MM-DD
  notes?: string;
  /** Replace a different decision already recorded (e.g. approved after an earlier rejection). */
  overwrite?: boolean;
  /** Re-record even when the same decision is already recorded (refreshes reviewer and date). */
  force?: boolean;
}

export interface ReviewChange {
  chapter: string;
  concept: string;
  lang: Locale;
  from: string;
  to: Review["status"];
}

type RawChapter = { key: string; concepts: { slug: string; review?: Record<string, unknown> }[] };

/**
 * Records a review decision in a chapter file (the raw JSON, so other fields keep their order).
 * Returns what changed; the caller writes the file back. The stored hash ties the decision to
 * the exact text that was reviewed.
 */
export function applyReview(raw: unknown, decision: ReviewDecision): ReviewChange[] {
  const chapter = ChapterFileSchema.parse(raw);
  const rawChapter = raw as RawChapter;
  const changes: ReviewChange[] = [];
  const chapterMatches = decision.target === "all" || decision.target === chapter.key;

  chapter.concepts.forEach((concept, i) => {
    if (!chapterMatches && decision.target !== concept.slug) return;
    for (const lang of decision.langs) {
      if (!langsOf(concept).includes(lang)) continue; // not translated yet: nothing to review
      if (!needsReview(chapter, lang)) continue;
      const current = effectiveStatus(chapter, concept, lang);
      if (current.status === decision.status && !decision.force) continue;
      if (
        current.status !== decision.status &&
        current.status !== "pending_review" &&
        !(decision.overwrite || decision.force)
      )
        continue;
      const review: Review = {
        status: decision.status,
        by: decision.by,
        on: decision.on,
        hash: reviewHash(concept, lang),
        ...(decision.notes ? { notes: decision.notes } : {}),
      };
      const rawConcept = rawChapter.concepts[i];
      rawConcept.review = { ...(rawConcept.review ?? {}), [lang]: review };
      changes.push({
        chapter: chapter.key,
        concept: concept.slug,
        lang,
        from: current.status,
        to: decision.status,
      });
    }
  });
  return changes;
}

export interface StatusRow {
  chapter: string;
  concept: string;
  statuses: Record<Locale, string>;
}

/** Review state of every concept in every language, for `pnpm content status`. */
export function reviewStatus(raw: unknown): StatusRow[] {
  const chapter = ChapterFileSchema.parse(raw);
  return chapter.concepts.map((c) => ({
    chapter: chapter.key,
    concept: c.slug,
    statuses: Object.fromEntries(
      LOCALES.map((l) => {
        if (!langsOf(c).includes(l)) return [l, "untranslated"];
        const st = effectiveStatus(chapter, c, l);
        return [l, st.stale ? "changed" : st.status];
      }),
    ) as Record<Locale, string>,
  }));
}
