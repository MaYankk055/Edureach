import {
  bktParamsFromRow,
  fromAttemptRow,
  replay,
  toMasteryRow,
  type AttemptRow,
  type MasteryRow,
} from "@/lib/engine";

/** One attempt as read on the server, joined to its concept's BKT parameters. */
export interface AttemptWithParams extends AttemptRow {
  bkt_p_init: number;
  bkt_p_transit: number;
  bkt_p_slip: number;
  bkt_p_guess: number;
}

export interface MasteryStore {
  attempts(profileId: string): Promise<AttemptWithParams[]>;
  upsertMastery(rows: MasteryRow[]): Promise<void>;
}

/**
 * Recomputes `public.mastery` for one learner from every attempt, with the same engine the
 * device uses (ADR-0010: mastery is never accepted from the client). Idempotent.
 */
export async function recomputeMastery(store: MasteryStore, profileId: string): Promise<number> {
  const rows = await store.attempts(profileId);
  const params = new Map(rows.map((r) => [r.concept_id, bktParamsFromRow(r)]));
  const states = replay(rows.map(fromAttemptRow), (id) => params.get(id)!);
  const out = [...states.values()].map((s) => toMasteryRow(profileId, s));
  if (out.length) await store.upsertMastery(out);
  return out.length;
}
