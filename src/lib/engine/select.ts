import { DEFAULT_BKT, type BktParams } from "./bkt";
import type { ConceptState } from "./replay";

export interface SelectableQuestion {
  id: string;
  conceptId: string;
  difficulty: number; // 0 easy … 1 hard
  check: boolean;
}

/** Stable tie-breaker so device and server pick the same question. */
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Placement test (FR-ADAPT-4): one lesson-check question per concept, of middle difficulty,
 * spread evenly across the given concepts when there are more than `max`.
 */
export function pickPlacement(
  concepts: { conceptId: string; questions: SelectableQuestion[] }[],
  max = 8,
): SelectableQuestion[] {
  const usable = concepts.filter((c) => c.questions.some((q) => q.check));
  const chosen =
    usable.length <= max
      ? usable
      : Array.from({ length: max }, (_, i) => usable[Math.floor((i * usable.length) / max)]);
  return chosen.map((c) => {
    const pool = c.questions.filter((q) => q.check).sort(byId);
    return pool.reduce((best, q) =>
      Math.abs(q.difficulty - 0.5) < Math.abs(best.difficulty - 0.5) ? q : best,
    );
  });
}

/** Easier questions for a beginner (0.2), harder ones close to mastery (0.8). */
export function targetDifficulty(pKnown: number): number {
  return Math.round((0.2 + 0.6 * Math.min(1, Math.max(0, pKnown))) * 1000) / 1000;
}

/**
 * Practice set (FR-ADAPT-3): for each concept in priority order, the question whose difficulty
 * best matches the learner (harder as P(known) rises), skipping questions answered correctly in
 * the last day when there is another choice. Cycles through the concepts until `size` questions.
 */
export function pickPractice(
  concepts: string[],
  questions: SelectableQuestion[],
  states: Map<string, ConceptState>,
  recentlyCorrect: Set<string>,
  size = 5,
  paramsFor: (conceptId: string) => BktParams = () => DEFAULT_BKT,
): SelectableQuestion[] {
  const pools = new Map<string, SelectableQuestion[]>();
  for (const id of concepts) {
    const pool = questions.filter((q) => q.conceptId === id).sort(byId);
    if (pool.length) pools.set(id, pool);
  }
  const order = concepts.filter((id) => pools.has(id));
  const picked: SelectableQuestion[] = [];
  const used = new Set<string>();
  for (let round = 0; picked.length < size && order.length; round++) {
    let added = false;
    for (const id of order) {
      if (picked.length >= size) break;
      const p = states.get(id)?.pKnown ?? paramsFor(id).pInit;
      const target = targetDifficulty(p);
      const pool = pools.get(id)!.filter((q) => !used.has(q.id));
      const fresh = pool.filter((q) => !recentlyCorrect.has(q.id));
      const candidates = fresh.length ? fresh : pool;
      if (!candidates.length) continue;
      const q = candidates.reduce((best, c) =>
        Math.abs(c.difficulty - target) < Math.abs(best.difficulty - target) ? c : best,
      );
      picked.push(q);
      used.add(q.id);
      added = true;
    }
    if (!added) break;
  }
  return picked;
}
