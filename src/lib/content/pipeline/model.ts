import { LOCALES, type Locale } from "@/lib/i18n/config";
import type { ChapterFile, ReviewStatus, SourceConcept } from "../schemas";
import { shortHash } from "./ids";

/**
 * What a reviewer signs off: the lesson and every question of one concept in one language.
 * The hash covers exactly that, so editing any of it puts the concept back into review.
 */
export function reviewHash(concept: SourceConcept, lang: Locale): string {
  return shortHash({
    lesson: concept.lesson[lang],
    questions: concept.questions.map((q) => ({
      id: q.id,
      type: q.type,
      difficulty: q.difficulty,
      check: q.check,
      body: q.body[lang],
    })),
  });
}

/**
 * Languages a concept is available in: its lesson and every question have that language.
 * English always; Hindi and Gujarati once translated (Phase 5).
 */
export function langsOf(concept: SourceConcept): Locale[] {
  return LOCALES.filter((l) => !!concept.lesson[l] && concept.questions.every((q) => !!q.body[l]));
}

/** True when text in this language was written or translated by AI and needs review. */
export function needsReview(chapter: ChapterFile, lang: Locale): boolean {
  return chapter.origin === "ai_generated" || chapter.translation[lang] === "machine";
}

export interface EffectiveStatus {
  status: ReviewStatus;
  /** A review exists but the content changed after it. */
  stale: boolean;
  reviewedBy: string | null;
  reviewedOn: string | null;
}

/** Review status of one concept in one language, as recorded in the content files. */
export function effectiveStatus(
  chapter: ChapterFile,
  concept: SourceConcept,
  lang: Locale,
): EffectiveStatus {
  const review = concept.review[lang];
  if (review) {
    if (review.hash === reviewHash(concept, lang)) {
      return { status: review.status, stale: false, reviewedBy: review.by, reviewedOn: review.on };
    }
    return { status: "pending_review", stale: true, reviewedBy: null, reviewedOn: null };
  }
  return {
    status: needsReview(chapter, lang) ? "pending_review" : "published",
    stale: false,
    reviewedBy: null,
    reviewedOn: null,
  };
}

export const subjectKey = (board: string, grade: number, code: string) =>
  `${board.toLowerCase()}-${grade}-${code}`;

export { LOCALES };
