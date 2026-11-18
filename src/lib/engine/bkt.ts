/**
 * Bayesian Knowledge Tracing (ADR-0006). One hidden state per concept: known or not known.
 * After each scored answer we update P(known) with Bayes' rule, then allow for learning.
 */
export interface BktParams {
  /** P(known) before any practice. */
  pInit: number;
  /** P(learning the concept at each opportunity). */
  pTransit: number;
  /** P(wrong answer although known). */
  pSlip: number;
  /** P(right answer although not known). */
  pGuess: number;
}

/** Same defaults as the `public.concepts` columns, so device and server agree. */
export const DEFAULT_BKT: BktParams = { pInit: 0.2, pTransit: 0.15, pSlip: 0.1, pGuess: 0.2 };

/** P(known) at or above this counts as mastered. */
export const MASTERY_THRESHOLD = 0.95;

export function bktUpdate(pKnown: number, correct: boolean, p: BktParams): number {
  const posterior = correct
    ? (pKnown * (1 - p.pSlip)) / (pKnown * (1 - p.pSlip) + (1 - pKnown) * p.pGuess)
    : (pKnown * p.pSlip) / (pKnown * p.pSlip + (1 - pKnown) * (1 - p.pGuess));
  const next = posterior + (1 - posterior) * p.pTransit;
  // Round so that float noise can't make device and server disagree in the last digit.
  return Math.round(Math.min(1, Math.max(0, next)) * 1e6) / 1e6;
}

/** Probability that the next answer is right, used to pick question difficulty. */
export function pCorrect(pKnown: number, p: BktParams): number {
  return pKnown * (1 - p.pSlip) + (1 - pKnown) * p.pGuess;
}
