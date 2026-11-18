import "fake-indexeddb/auto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildSql } from "@/lib/content/pipeline/build";
import { contentDatabase } from "@/lib/content/pipeline/coverage";
import { ids } from "@/lib/content/pipeline/ids";
import { unreviewedRepo } from "@/lib/content/pipeline/test-utils";
import { validateRepo } from "@/lib/content/pipeline/validate";
import type { LocalAttempt } from "@/lib/content/types";
import { db, DEFAULT_SETTINGS, type LocalProfile } from "@/lib/db";
import { replay } from "@/lib/engine";
import { uuidv7 } from "@/lib/ids";
import { toEngineAttempt } from "@/lib/learning/learner";
import { recomputeMastery, type AttemptWithParams } from "./mastery-server";
import { MissingQuestion, pendingCounts, syncProfile, type SyncTarget } from "./sync";

/**
 * Phase 5 exit criterion: no duplicate attempts after a resync. The target runs the same SQL the
 * app's Supabase calls produce (INSERT … ON CONFLICT DO NOTHING) as the signed-in learner, so the
 * real RLS policies (consent!) apply.
 */
const USER = "00000000-0000-0000-0000-0000000000c1";
const PROFILE = "10000000-0000-0000-0000-0000000000c1";
const NO_CONSENT = "10000000-0000-0000-0000-0000000000c2";
let pg: PGlite;

async function asLearner<T>(fn: () => Promise<T>): Promise<T> {
  await pg.exec(`select set_config('request.jwt.claims', '{"sub":"${USER}"}', false)`);
  await pg.exec("set role authenticated");
  try {
    return await fn();
  } finally {
    await pg.exec("reset role");
  }
}

const target: SyncTarget = {
  async insertAttempts(rows) {
    try {
      await asLearner(() =>
        pg.query(
          `insert into public.attempts (id, profile_id, question_id, context, correct, response, time_ms, answered_at)
           select x.id, x.profile_id, x.question_id, x.context, x.correct, x.response, x.time_ms, x.answered_at
             from jsonb_to_recordset($1::jsonb) as x (id uuid, profile_id uuid, question_id uuid, context text,
                  correct boolean, response jsonb, time_ms int, answered_at timestamptz)
           on conflict (id) do nothing`,
          [JSON.stringify(rows)],
        ),
      );
    } catch (e) {
      if ((e as { code?: string }).code === "23503") throw new MissingQuestion("missing question");
      throw e;
    }
  },
  async insertXp(rows) {
    await asLearner(() =>
      pg.query(
        `insert into public.xp_events (id, profile_id, reason, amount, at)
         select x.id, x.profile_id, x.reason, x.amount, x.at
           from jsonb_to_recordset($1::jsonb) as x (id uuid, profile_id uuid, reason text, amount int, at timestamptz)
         on conflict (id) do nothing`,
        [JSON.stringify(rows)],
      ),
    );
  },
  async recomputeMastery(profileId) {
    await recomputeMastery(
      {
        attempts: async (id) =>
          (
            await pg.query<AttemptWithParams>(
              `select a.id, a.question_id, q.concept_id, a.correct, a.context, a.answered_at,
                      c.bkt_p_init, c.bkt_p_transit, c.bkt_p_slip, c.bkt_p_guess
                 from public.attempts a join public.questions q on q.id = a.question_id
                 join public.concepts c on c.id = q.concept_id where a.profile_id = $1`,
              [id],
            )
          ).rows,
        upsertMastery: async (rows) => {
          for (const r of rows) {
            await pg.query(
              `insert into public.mastery (profile_id, concept_id, p_known, n_attempts, next_review_at, sr_interval_days)
               values ($1, $2, $3, $4, $5, $6)
               on conflict (profile_id, concept_id) do update set p_known = excluded.p_known,
                 n_attempts = excluded.n_attempts, next_review_at = excluded.next_review_at,
                 sr_interval_days = excluded.sr_interval_days`,
              [
                r.profile_id,
                r.concept_id,
                r.p_known,
                r.n_attempts,
                r.next_review_at,
                r.sr_interval_days,
              ],
            );
          }
        },
      },
      profileId,
    );
  },
  async pushSettings(profile) {
    await asLearner(() =>
      pg.query(
        `update public.profiles set settings = $1, settings_updated_at = $2 where id = $3 and settings_updated_at < $2`,
        [
          JSON.stringify(profile.settings),
          new Date(profile.settingsUpdatedAt).toISOString(),
          profile.id,
        ],
      ),
    );
  },
};

const profile = (over: Partial<LocalProfile> = {}): LocalProfile => ({
  id: PROFILE,
  nickname: "Asha",
  avatar: "sun",
  gradeLevel: 6,
  board: "CBSE",
  lang: "en",
  accountId: USER,
  consent: "granted",
  synced: true,
  pendingClassCode: null,
  pin: null,
  pinFailures: 0,
  pinLastFailureAt: 0,
  settings: { ...DEFAULT_SETTINGS },
  settingsUpdatedAt: Date.UTC(2026, 10, 18),
  createdAt: 0,
  ...over,
});

const repo = () => validateRepo(unreviewedRepo()).repo!;
const concepts = () =>
  repo()
    .chapters.flatMap((c) => c.data.concepts)
    .slice(0, 3);

function makeAttempts(n: number, start = Date.UTC(2026, 10, 18, 5)): LocalAttempt[] {
  const cs = concepts();
  return Array.from({ length: n }, (_, i) => {
    const c = cs[i % cs.length];
    const q = c.questions[i % c.questions.length];
    const at = start + i * 15 * 60_000;
    return {
      id: uuidv7(at),
      profileId: PROFILE,
      questionId: ids.question(c.slug, q.id, "en"),
      conceptId: ids.concept(c.slug),
      context: "practice",
      correct: i % 3 !== 0,
      response: {},
      timeMs: 3000,
      answeredAt: at,
      synced: 0,
    };
  });
}

const serverCount = async (table = "attempts") =>
  (
    await pg.query<{ n: number }>(
      `select count(*)::int as n from public.${table} where profile_id = $1`,
      [PROFILE],
    )
  ).rows[0].n;

beforeAll(async () => {
  pg = await contentDatabase(process.cwd(), buildSql(repo()));
  await pg.exec(`insert into auth.users (id, email) values ('${USER}', 'parent@example.test')`);
  await pg.exec(`insert into public.profiles (id, account_id, nickname, grade_level, consent_status, settings_updated_at) values
    ('${PROFILE}', '${USER}', 'Asha', 6, 'granted', '2026-11-18T00:00:00Z'),
    ('${NO_CONSENT}', '${USER}', 'Ravi', 3, 'pending', '2026-11-18T00:00:00Z')`);
}, 60_000);
afterAll(async () => pg?.close());

beforeEach(async () => {
  await Promise.all([db().attempts.clear(), db().xpEvents.clear(), db().kv.clear()]);
  await pg.exec(
    `delete from public.attempts; delete from public.xp_events; delete from public.mastery;`,
  );
});

describe("sync queue", () => {
  it("sends everything in batches and marks it saved", async () => {
    await db().attempts.bulkAdd(makeAttempts(230));
    await db().xpEvents.add({
      id: uuidv7(),
      profileId: PROFILE,
      reason: "quiz",
      amount: 4,
      at: Date.now(),
      synced: 0,
    });
    const r = await syncProfile(profile(), target);
    expect(r).toEqual({ attempts: 230, deferred: 0, xp: 1 });
    expect(await serverCount()).toBe(230);
    expect(await serverCount("xp_events")).toBe(1);
    expect(await pendingCounts(PROFILE)).toMatchObject({
      attempts: 0,
      deferred: 0,
      xp: 0,
      lastAt: expect.any(Number),
    });
  });

  it("creates no duplicates when rows are sent again after a lost reply", async () => {
    await db().attempts.bulkAdd(makeAttempts(120));
    await syncProfile(profile(), target);
    // The server stored them but the phone never heard back: everything is marked unsent again.
    await db().attempts.toCollection().modify({ synced: 0 });
    await db().attempts.bulkAdd(makeAttempts(5, Date.UTC(2026, 10, 25)));
    const again = await syncProfile(profile(), target);
    expect(again.attempts).toBe(125);
    expect(await serverCount()).toBe(125);
    const dupes = await pg.query<{ n: number }>(
      "select count(*)::int as n from (select id from public.attempts group by id having count(*) > 1) d",
    );
    expect(dupes.rows[0].n).toBe(0);
  });

  it("creates no duplicates when two syncs run at once", async () => {
    await db().attempts.bulkAdd(makeAttempts(60));
    await Promise.all([syncProfile(profile(), target), syncProfile(profile(), target)]);
    expect(await serverCount()).toBe(60);
  });

  it("defers answers to questions the server doesn't have, without holding back the rest", async () => {
    const good = makeAttempts(4);
    const orphan = {
      ...makeAttempts(1, Date.UTC(2026, 10, 19))[0],
      questionId: "00000000-0000-4000-8000-00000000dead",
    };
    await db().attempts.bulkAdd([...good, orphan]);
    const r = await syncProfile(profile(), target);
    expect(r).toMatchObject({ attempts: 4, deferred: 1 });
    expect((await db().attempts.get(orphan.id))?.synced).toBe(2);
    expect(await pendingCounts(PROFILE)).toMatchObject({ attempts: 0, deferred: 1 });
    // Retrying deferred rows doesn't lose or duplicate anything.
    const retry = await syncProfile(profile(), target, { retryDeferred: true });
    expect(retry).toMatchObject({ attempts: 0, deferred: 1 });
    expect(await serverCount()).toBe(4);
  });

  it("does nothing for learners without guardian consent, and RLS would refuse them anyway", async () => {
    await db().attempts.bulkAdd(makeAttempts(3));
    expect(await syncProfile(profile({ consent: "none" }), target)).toMatchObject({
      skipped: "no-consent",
    });
    expect(await serverCount()).toBe(0);
    const forged = makeAttempts(1)[0];
    await expect(
      target.insertAttempts([
        {
          id: forged.id,
          profile_id: NO_CONSENT,
          question_id: forged.questionId,
          context: "practice",
          correct: true,
          response: {},
          time_ms: 1,
          answered_at: new Date().toISOString(),
        },
      ]),
    ).rejects.toThrow(/row-level security/);
  });

  it("recomputes server mastery identical to the device", async () => {
    const log = makeAttempts(40);
    await db().attempts.bulkAdd(log);
    await syncProfile(profile(), target);
    const device = replay(log.map(toEngineAttempt));
    const rows = await pg.query<{ concept_id: string; p_known: number; n_attempts: number }>(
      "select concept_id, p_known, n_attempts from public.mastery where profile_id = $1",
      [PROFILE],
    );
    expect(rows.rows).toHaveLength(device.size);
    for (const r of rows.rows) {
      expect(r.n_attempts).toBe(device.get(r.concept_id)!.nAttempts);
      expect(r.p_known).toBeCloseTo(device.get(r.concept_id)!.pKnown, 6);
    }
  });

  it("keeps the newest settings (last write wins)", async () => {
    await syncProfile(
      profile({
        settings: { ...DEFAULT_SETTINGS, contrast: "high" },
        settingsUpdatedAt: Date.UTC(2026, 10, 20),
      }),
      target,
    );
    await syncProfile(
      profile({
        settings: { ...DEFAULT_SETTINGS, contrast: "normal" },
        settingsUpdatedAt: Date.UTC(2026, 10, 19),
      }),
      target,
    );
    const s = await pg.query<{ settings: { contrast: string } }>(
      "select settings from public.profiles where id = $1",
      [PROFILE],
    );
    expect(s.rows[0].settings.contrast).toBe("high");
  });
});
