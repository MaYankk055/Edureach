import type { ConceptState } from "./replay";
import { isDue } from "./srs";

/** A concept in curriculum order, as the recommender needs it. */
export interface PathConcept {
  id: string;
  slug: string;
  subject: string; // subject key
  prerequisites: string[]; // slugs
  /** Has a published lesson the learner can open. */
  available: boolean;
}

export type Recommendation =
  | { kind: "review"; conceptId: string; slug: string; overdueMs: number }
  | { kind: "weak"; conceptId: string; slug: string; pKnown: number }
  | { kind: "next"; conceptId: string; slug: string };

/** A prerequisite is good enough to move on once the learner probably knows it. */
export const UNLOCK_THRESHOLD = 0.6;
/** After this many scored answers, a low P(known) marks a weak area. */
export const WEAK_MIN_ATTEMPTS = 3;
export const WEAK_THRESHOLD = 0.5;

/**
 * What to do next (FR-ADAPT-2/3): due reviews first (most overdue first), then weak areas
 * (lowest P(known) first), then new lessons in curriculum order whose prerequisites are met.
 * At most one "next" per subject, so a learner sees a choice across subjects.
 */
export function recommend(
  path: PathConcept[],
  states: Map<string, ConceptState>,
  completedSlugs: Set<string>,
  now: number,
  limit = 5,
): Recommendation[] {
  const bySlug = new Map(path.map((c) => [c.slug, c]));
  const isWeak = (s: ConceptState | undefined): boolean =>
    !!s && !s.mastered && s.nAttempts >= WEAK_MIN_ATTEMPTS && s.pKnown < WEAK_THRESHOLD;
  const known = (slug: string) => {
    const c = bySlug.get(slug);
    if (!c || !c.available) return true; // a prerequisite we can't teach yet doesn't block
    const s = states.get(c.id);
    if (isWeak(s)) return false; // a finished lesson doesn't count if practice shows it isn't known
    return completedSlugs.has(slug) || (!!s && s.pKnown >= UNLOCK_THRESHOLD);
  };

  const reviews: Recommendation[] = [];
  const weak: Recommendation[] = [];
  const next: Recommendation[] = [];
  const subjectsWithNext = new Set<string>();

  for (const c of path) {
    if (!c.available) continue;
    const s = states.get(c.id);
    if (s && isDue(s.review, now)) {
      reviews.push({
        kind: "review",
        conceptId: c.id,
        slug: c.slug,
        overdueMs: now - s.review!.nextReviewAt,
      });
      continue;
    }
    if (isWeak(s)) {
      weak.push({ kind: "weak", conceptId: c.id, slug: c.slug, pKnown: s!.pKnown });
      continue;
    }
    // Done with it for now: lesson finished, or practice shows it is known well enough.
    const movedOn = completedSlugs.has(c.slug) || (!!s && s.pKnown >= UNLOCK_THRESHOLD);
    if (!movedOn && !subjectsWithNext.has(c.subject) && c.prerequisites.every(known)) {
      next.push({ kind: "next", conceptId: c.id, slug: c.slug });
      subjectsWithNext.add(c.subject);
    }
  }

  reviews.sort(
    (a, b) => (b as { overdueMs: number }).overdueMs - (a as { overdueMs: number }).overdueMs,
  );
  weak.sort((a, b) => (a as { pKnown: number }).pKnown - (b as { pKnown: number }).pKnown);
  return [...reviews, ...weak, ...next].slice(0, limit);
}
