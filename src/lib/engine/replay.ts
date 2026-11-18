import { bktUpdate, DEFAULT_BKT, MASTERY_THRESHOLD, type BktParams } from "./bkt";
import { afterReview, firstReview, type ReviewSchedule } from "./srs";

export type AttemptContext = "lesson_check" | "practice" | "quiz" | "placement";

/** The fields of an attempt the engine needs. Device (Dexie) and server (Postgres) rows map to it. */
export interface EngineAttempt {
  id: string;
  conceptId: string;
  questionId: string;
  correct: boolean;
  answeredAt: number; // epoch ms
  context: AttemptContext;
}

export interface ConceptState {
  conceptId: string;
  pKnown: number;
  /** Scored attempts (retries after a hint are not scored). */
  nAttempts: number;
  nCorrect: number;
  mastered: boolean;
  /** Set once the concept has been mastered. */
  review: ReviewSchedule | null;
  lastAt: number;
}

/** A second answer to the same question within this window is a retry after feedback. */
export const RETRY_WINDOW_MS = 10 * 60 * 1000;

/** Stable order: time, then id (UUIDv7 ids also sort by time). */
export function sortAttempts<T extends Pick<EngineAttempt, "answeredAt" | "id">>(
  attempts: T[],
): T[] {
  return [...attempts].sort(
    (a, b) => a.answeredAt - b.answeredAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/**
 * Recomputes every concept's state from the full attempt log. It is a pure function of the
 * attempts, so the device and the server get identical results (ADR-0010: mastery is never
 * synced; each side recomputes it). Attempts are deduplicated by id first, so a re-sent
 * attempt never counts twice.
 */
export function replay(
  attempts: EngineAttempt[],
  paramsFor: (conceptId: string) => BktParams = () => DEFAULT_BKT,
): Map<string, ConceptState> {
  const unique = new Map<string, EngineAttempt>();
  for (const a of attempts) if (!unique.has(a.id)) unique.set(a.id, a);
  const states = new Map<string, ConceptState>();
  const lastByQuestion = new Map<string, number>();

  for (const a of sortAttempts([...unique.values()])) {
    // Measured from the last *scored* answer, so a chain of retries can't push it forward.
    const prev = lastByQuestion.get(a.questionId);
    if (prev !== undefined && a.answeredAt - prev < RETRY_WINDOW_MS) continue;
    lastByQuestion.set(a.questionId, a.answeredAt);

    const params = paramsFor(a.conceptId);
    const s = states.get(a.conceptId) ?? {
      conceptId: a.conceptId,
      pKnown: params.pInit,
      nAttempts: 0,
      nCorrect: 0,
      mastered: false,
      review: null,
      lastAt: a.answeredAt,
    };
    s.pKnown = bktUpdate(s.pKnown, a.correct, params);
    s.nAttempts += 1;
    if (a.correct) s.nCorrect += 1;
    s.lastAt = a.answeredAt;
    if (s.review) s.review = afterReview(s.review, a.correct, a.answeredAt);
    else if (s.pKnown >= MASTERY_THRESHOLD) s.review = firstReview(a.answeredAt);
    s.mastered = s.pKnown >= MASTERY_THRESHOLD;
    states.set(a.conceptId, s);
  }
  return states;
}
