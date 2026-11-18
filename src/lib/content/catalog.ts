import type { Locale } from "@/lib/i18n/config";
import type { Catalog, CatalogChapter, CatalogConcept, CatalogSubject, I18nText } from "./types";

/** Text in the learner's language, falling back to English. */
export function tr(text: I18nText | Partial<Record<Locale, string>>, lang: Locale): string {
  return text[lang] ?? text.en ?? "";
}

export function subjectsForGrade(catalog: Catalog, grade: number): CatalogSubject[] {
  return catalog.subjects.filter((s) => s.grade === grade).sort((a, b) => a.sort - b.sort);
}

/** Grades that have at least one concept, for the grade picker. */
export function gradesWithContent(catalog: Catalog): number[] {
  const grades = new Set<number>();
  for (const s of catalog.subjects) {
    if (s.chapters.some((c) => c.concepts.length)) grades.add(s.grade);
  }
  return [...grades].sort((a, b) => a - b);
}

export interface ConceptLocation {
  subject: CatalogSubject;
  chapter: CatalogChapter;
  concept: CatalogConcept;
}

export function findConcept(catalog: Catalog, slug: string): ConceptLocation | null {
  for (const subject of catalog.subjects) {
    for (const chapter of subject.chapters) {
      const concept = chapter.concepts.find((c) => c.slug === slug);
      if (concept) return { subject, chapter, concept };
    }
  }
  return null;
}

/** The concept after this one in the same subject (next chapter if needed), or null. */
export function nextConcept(catalog: Catalog, slug: string): CatalogConcept | null {
  const at = findConcept(catalog, slug);
  if (!at) return null;
  const all = at.subject.chapters.flatMap((c) => c.concepts);
  const i = all.findIndex((c) => c.slug === slug);
  return all[i + 1] ?? null;
}

/**
 * Which language to show a lesson in: the requested one if published, otherwise the learner's
 * language, otherwise English, otherwise any published language. Null when nothing is published.
 */
export function pickLessonLang(
  concept: CatalogConcept,
  learner: Locale,
  requested?: Locale | null,
): Locale | null {
  const order = [requested, learner, "en" as Locale, ...concept.published];
  return order.find((l): l is Locale => !!l && concept.published.includes(l)) ?? null;
}

/** Concepts counted per subject: how many exist and how many are published in a language. */
export function subjectCounts(subject: CatalogSubject, lang: Locale) {
  const concepts = subject.chapters.flatMap((c) => c.concepts);
  return {
    concepts: concepts.length,
    published: concepts.filter((c) => c.published.includes(lang)).length,
  };
}
