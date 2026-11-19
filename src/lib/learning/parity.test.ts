import "fake-indexeddb/auto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildSql } from "@/lib/content/pipeline/build";
import { contentDatabase } from "@/lib/content/pipeline/coverage";
import { readRawRepo } from "@/lib/content/pipeline/fs";
import { ids } from "@/lib/content/pipeline/ids";
import { validateRepo, type Repo } from "@/lib/content/pipeline/validate";
import type { LocalAttempt } from "@/lib/content/types";
import { db } from "@/lib/db";
import {
  bktParamsFromRow,
  dayKey,
  fromAttemptRow,
  replay,
  streaks,
  toMasteryRow,
  type AttemptRow,
} from "@/lib/engine";
import { uuidv7 } from "@/lib/ids";
import { loadLearner, summarise } from "./learner";

/**
 * Phase 3 exit criterion: the same attempts give the same results on the device and on the
 * server. The device reads them from IndexedDB; the server reads `public.attempts` (joined to
 * questions for the concept) from the real schema in Postgres. Both run the shared engine.
 */

const USER = "00000000-0000-0000-0000-0000000000f1";
const PROFILE = "10000000-0000-0000-0000-0000000000f1";
const START = Date.UTC(2026, 10, 1, 4, 0);
const HOUR = 3_600_000;

let pg: PGlite;
let repo: Repo;
const attempts: LocalAttempt[] = [];

/** A small, deterministic random generator so the log is the same on every run. */
function lcg(seed: number) {
  return () => (seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31;
}

beforeAll(async () => {
  repo = validateRepo(readRawRepo(process.cwd())).repo!;
  pg = await contentDatabase(process.cwd(), buildSql(repo));
  await pg.exec(`insert into auth.users (id, email) values ('${USER}', 'parent@example.test')`);
  await pg.exec(`insert into public.profiles (id, account_id, nickname, grade_level, consent_status)
                 values ('${PROFILE}', '${USER}', 'Asha', 6, 'granted')`);

  // Twelve days of mixed practice across six concepts, with retries after feedback.
  const rand = lcg(42);
  // Concepts written in all three languages (new drafts may be English-only until Phase 5).
  const concepts = repo.chapters
    .flatMap((c) => c.data.concepts)
    .filter((c) => c.lesson.en && c.lesson.hi && c.lesson.gu)
    .slice(0, 6);
  let t = START;
  for (let day = 0; day < 12; day++) {
    // Two days off in a row break the streak (one would be a rest day).
    if (day === 4 || day === 5) continue;
    t = START + day * 24 * HOUR;
    for (let k = 0; k < 8; k++) {
      const c = concepts[Math.floor(rand() * concepts.length)];
      const q = c.questions[Math.floor(rand() * c.questions.length)];
      const lang = (["en", "hi", "gu"] as const)[Math.floor(rand() * 3)];
      const correct = rand() < 0.4 + day * 0.05;
      t += Math.floor(rand() * 5 * 60_000) + 30_000;
      const base = {
        profileId: PROFILE,
        questionId: ids.question(c.slug, q.id, lang),
        conceptId: ids.concept(c.slug),
        context: (k === 0 ? "lesson_check" : "practice") as LocalAttempt["context"],
        response: {},
        timeMs: 4000,
      };
      attempts.push({ ...base, id: uuidv7(t), correct, answeredAt: t });
      if (!correct && rand() < 0.6) {
        t += 20_000; // retry after the hint: must not be scored
        attempts.push({ ...base, id: uuidv7(t), correct: true, answeredAt: t });
      }
    }
  }
  await db().attempts.clear();
  await db().attempts.bulkAdd(attempts);
  for (const a of attempts) {
    await pg.query(
      `insert into public.attempts (id, profile_id, question_id, context, correct, time_ms, answered_at)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        a.id,
        PROFILE,
        a.questionId,
        a.context,
        a.correct,
        a.timeMs,
        new Date(a.answeredAt).toISOString(),
      ],
    );
  }
}, 60_000);

afterAll(async () => {
  await pg?.close();
});

async function serverStates() {
  const res = await pg.query<
    AttemptRow & {
      bkt_p_init: number;
      bkt_p_transit: number;
      bkt_p_slip: number;
      bkt_p_guess: number;
    }
  >(
    `select a.id, a.question_id, q.concept_id, a.correct, a.context, a.answered_at,
            c.bkt_p_init, c.bkt_p_transit, c.bkt_p_slip, c.bkt_p_guess
       from public.attempts a
       join public.questions q on q.id = a.question_id
       join public.concepts c on c.id = q.concept_id
      where a.profile_id = $1`,
    [PROFILE],
  );
  const params = new Map(res.rows.map((r) => [r.concept_id, bktParamsFromRow(r)]));
  return {
    states: replay(res.rows.map(fromAttemptRow), (id) => params.get(id)!),
    days: res.rows.map((r) => dayKey(new Date(r.answered_at).getTime())),
  };
}

describe("device and server agree", () => {
  it("stored the same attempts on both sides", async () => {
    expect(attempts.length).toBeGreaterThan(80);
    expect(
      (await pg.query<{ n: number }>("select count(*)::int as n from public.attempts")).rows[0].n,
    ).toBe(attempts.length);
  });

  it("computes identical mastery, review schedules and streaks", async () => {
    const now = START + 12 * 24 * HOUR;
    const device = summarise(await loadLearner(PROFILE), now);
    const server = await serverStates();
    expect([...server.states.entries()].sort()).toEqual([...device.states.entries()].sort());
    expect(streaks(server.days, dayKey(now))).toEqual(device.streak);
    expect(device.streak).toEqual({ current: 6, best: 6 });
    expect([...device.states.values()].some((s) => s.mastered)).toBe(true);
  });

  it("writes mastery rows that satisfy the schema and read back the same", async () => {
    const { states } = await serverStates();
    for (const s of states.values()) {
      const r = toMasteryRow(PROFILE, s);
      await pg.query(
        `insert into public.mastery (profile_id, concept_id, p_known, n_attempts, next_review_at, sr_interval_days)
         values ($1, $2, $3, $4, $5, $6)`,
        [r.profile_id, r.concept_id, r.p_known, r.n_attempts, r.next_review_at, r.sr_interval_days],
      );
    }
    const rows = await pg.query<{ concept_id: string; p_known: number; n_attempts: number }>(
      "select concept_id, p_known, n_attempts from public.mastery where profile_id = $1",
      [PROFILE],
    );
    expect(rows.rows).toHaveLength(states.size);
    for (const r of rows.rows) {
      const s = states.get(r.concept_id)!;
      expect(r.n_attempts).toBe(s.nAttempts);
      expect(r.p_known).toBeCloseTo(s.pKnown, 6); // p_known is float4 in Postgres
    }
  });
});
