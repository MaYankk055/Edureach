import { pickLessonLang } from "@/lib/content/catalog";
import type { Catalog, CatalogConcept, CatalogSubject } from "@/lib/content/types";
import type { PathConcept, Recommendation } from "@/lib/engine";
import type { Locale } from "@/lib/i18n/config";

/** Class used for lessons: Foundation (0) and unset start at Class 1. */
export function lessonGrade(gradeLevel: number | null | undefined): number {
  return gradeLevel && gradeLevel > 0 ? gradeLevel : 1;
}

export interface PathEntry extends PathConcept {
  concept: CatalogConcept;
  subjectInfo: CatalogSubject;
  chapterKey: string;
}

/** Every concept of a class, in curriculum order (subject, chapter, concept). */
export function pathForGrade(catalog: Catalog, grade: number, lang: Locale): PathEntry[] {
  return catalog.subjects
    .filter((s) => s.grade === grade)
    .sort((a, b) => a.sort - b.sort)
    .flatMap((s) =>
      s.chapters.flatMap((ch) =>
        ch.concepts.map((c) => ({
          id: c.id,
          slug: c.slug,
          subject: s.key,
          prerequisites: c.prerequisites,
          available: pickLessonLang(c, lang) !== null,
          concept: c,
          subjectInfo: s,
          chapterKey: ch.key,
        })),
      ),
    );
}

export function recommendationHref(rec: Recommendation): string {
  switch (rec.kind) {
    case "review":
      return "/practice?mode=review";
    case "weak":
      return `/practice?c=${rec.slug}`;
    case "next":
      return `/lesson?c=${rec.slug}`;
  }
}

/**
 * The language for a practice or placement session: the learner's own if any of the concepts is
 * published in it, otherwise English, otherwise any language they are published in.
 */
export function sessionLang(concepts: CatalogConcept[], learner: Locale): Locale | null {
  for (const l of [learner, "en" as Locale])
    if (concepts.some((c) => c.published.includes(l))) return l;
  return concepts.find((c) => c.published.length)?.published[0] ?? null;
}
