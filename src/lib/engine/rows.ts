import type { BktParams } from "./bkt";
import type { AttemptContext, ConceptState, EngineAttempt } from "./replay";

/**
 * Mapping between the engine and `public.attempts` / `public.mastery` rows. The server recomputes
 * mastery from attempts with the same `replay()` the device uses (ADR-0010), then writes these rows.
 */
export interface AttemptRow {
  id: string;
  question_id: string;
  concept_id: string; // joined from public.questions
  correct: boolean;
  context: string;
  answered_at: string | Date;
}

export function fromAttemptRow(r: AttemptRow): EngineAttempt {
  return {
    id: r.id,
    conceptId: r.concept_id,
    questionId: r.question_id,
    correct: r.correct,
    answeredAt: new Date(r.answered_at).getTime(),
    context: r.context as AttemptContext,
  };
}

export interface MasteryRow {
  profile_id: string;
  concept_id: string;
  p_known: number;
  n_attempts: number;
  next_review_at: string | null;
  sr_interval_days: number;
}

export function toMasteryRow(profileId: string, s: ConceptState): MasteryRow {
  return {
    profile_id: profileId,
    concept_id: s.conceptId,
    p_known: s.pKnown,
    n_attempts: s.nAttempts,
    next_review_at: s.review ? new Date(s.review.nextReviewAt).toISOString() : null,
    sr_interval_days: s.review?.intervalDays ?? 1,
  };
}

/**
 * BKT parameters from `public.concepts`. The columns are `real` (float4), so 0.15 reads back as
 * 0.1500000059; rounding to 4 places restores the authored value and keeps parity with the device.
 */
export function bktParamsFromRow(r: {
  bkt_p_init: number;
  bkt_p_transit: number;
  bkt_p_slip: number;
  bkt_p_guess: number;
}): BktParams {
  const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
  return {
    pInit: r4(r.bkt_p_init),
    pTransit: r4(r.bkt_p_transit),
    pSlip: r4(r.bkt_p_slip),
    pGuess: r4(r.bkt_p_guess),
  };
}
