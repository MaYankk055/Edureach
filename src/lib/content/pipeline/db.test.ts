import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildSql } from "./build";
import { contentDatabase, queryCoverage } from "./coverage";
import { unreviewedRepo } from "./test-utils";
import { ids } from "./ids";
import { applyReview } from "./review";
import { validateRepo, type RawRepo } from "./validate";

/**
 * Runs the real migrations, seed and generated content SQL in PGlite (Postgres 17 in WASM),
 * then checks what RLS lets each role see and how review decisions survive re-runs.
 */

const REVIEWER = "00000000-0000-0000-0000-0000000000d1";
const SLUG = "g6-maths-factors-multiples";
const LESSON_EN = ids.lesson(SLUG, "en");

let db: PGlite;
let raw: RawRepo;

const sqlFor = (r: RawRepo) => buildSql(validateRepo(r).repo!);

async function count(sql: string, role: "anon" | "service" = "service"): Promise<number> {
  if (role === "anon") await db.exec("set role anon");
  try {
    const res = await db.query<{ n: number }>(`select (${sql})::int as n`);
    return res.rows[0].n;
  } finally {
    if (role === "anon") await db.exec("reset role");
  }
}

async function asReviewer<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec(`select set_config('request.jwt.claims', '{"sub":"${REVIEWER}"}', false)`);
  await db.exec("set role authenticated");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.exec(`select set_config('request.jwt.claims', '', false)`);
  }
}

/** Counted from the content files, so adding lessons doesn't break these tests. */
let concepts = 0;
/** Lessons and questions: one per concept (or question) per language it has (Phase 5 adds hi/gu). */
let lessons = 0;
let questions = 0;
let translatedLessons = 0;

beforeAll(async () => {
  raw = unreviewedRepo();
  for (const c of raw.chapters)
    for (const k of (
      c.json as { concepts: { lesson: Record<string, unknown>; questions: unknown[] }[] }
    ).concepts) {
      const langs = Object.keys(k.lesson).length;
      concepts++;
      lessons += langs;
      questions += k.questions.length * langs;
      translatedLessons += langs - 1;
    }
  db = await contentDatabase(process.cwd(), sqlFor(raw));
  await db.exec(
    `insert into auth.users (id, email) values ('${REVIEWER}', 'reviewer@example.test')`,
  );
  await db.exec(`update public.users set role = 'reviewer' where id = '${REVIEWER}'`);
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("seeded content in Postgres", () => {
  it("loads every lesson and question with a source that has a licence", async () => {
    expect(await count("select count(*) from public.lessons")).toBe(lessons);
    expect(await count("select count(*) from public.questions")).toBe(questions);
    expect(
      await count(`select count(*) from public.lessons l join public.sources s on s.id = l.source_id
                   where btrim(s.licence) = '' or btrim(s.attribution) = '' or s.url !~ '^https?://'`),
    ).toBe(0);
  });

  it("hides unreviewed AI content from anonymous visitors", async () => {
    expect(await count("select count(*) from public.lessons where status = 'published'")).toBe(0);
    expect(await count("select count(*) from public.lessons", "anon")).toBe(0);
    expect(await count("select count(*) from public.concepts", "anon")).toBe(concepts);
  });

  it("opens one review-queue item per lesson", async () => {
    expect(await count("select count(*) from public.review_queue where state = 'open'")).toBe(
      lessons,
    );
    expect(
      await count("select count(*) from public.review_queue where reason = 'machine_translated'"),
    ).toBe(translatedLessons);
  });

  it("still refuses AI-written lessons inserted as published", async () => {
    await expect(
      db.exec(`insert into public.lessons (concept_id, lang, status, body, source_id, origin)
               select concept_id, 'en', 'published', '{}', source_id, 'ai_generated'
               from public.lessons limit 1`),
    ).rejects.toThrow(/must pass review/);
  });

  it("is idempotent: running the SQL again changes nothing", async () => {
    await db.exec(sqlFor(raw));
    expect(await count("select count(*) from public.lessons")).toBe(lessons);
    expect(await count("select count(*) from public.review_queue")).toBe(lessons);
    expect(await count("select count(*) from public.content_chunks")).toBeGreaterThan(96);
  });

  it("reports coverage to anonymous callers with no missing licences", async () => {
    const rows = await queryCoverage(db);
    const g6 = rows.find(
      (r) => r.grade_level === 6 && r.subject_code === "maths" && r.lang === "en",
    )!;
    // Chapters include planned ones from the curriculum tree (rows without lessons yet).
    const planned = (
      raw.tree as { chapters: { class: number; subject_code: string }[] } | undefined
    )?.chapters.filter((e) => e.class === 6 && e.subject_code === "maths").length;
    expect(g6).toMatchObject({
      chapters: planned ?? 1,
      concepts: 2,
      lessons_published: 0,
      lessons_pending: 2,
    });
    expect(rows.reduce((n, r) => n + r.items_missing_licence, 0)).toBe(0);
  });
});

describe("review decisions", () => {
  it("lets a reviewer approve a lesson with its questions", async () => {
    const queueId = (
      await db.query<{ id: string }>(
        `select id from public.review_queue where entity_id = '${LESSON_EN}' and state = 'open'`,
      )
    ).rows[0].id;
    await asReviewer(() =>
      db.query("select public.review_decide($1, 'approved', 'Looks right')", [queueId]),
    );
    expect(
      await count(
        `select count(*) from public.lessons where id = '${LESSON_EN}' and status = 'published'`,
      ),
    ).toBe(1);
    expect(
      await count(`select count(*) from public.questions where concept_id = '${ids.concept(SLUG)}'
                   and lang = 'en' and status = 'published'`),
    ).toBe(5);
    expect(
      await count("select count(*) from public.lessons where status = 'published'", "anon"),
    ).toBe(1);
    expect(
      await count("select count(*) from public.audit_log where action = 'review.approved'"),
    ).toBe(1);
  });

  it("refuses decisions from non-reviewers and repeated decisions", async () => {
    const other = (
      await db.query<{ id: string }>(
        `select id from public.review_queue where state = 'open' limit 1`,
      )
    ).rows[0].id;
    await db.exec("set role anon");
    await expect(db.query("select public.review_decide($1, 'approved')", [other])).rejects.toThrow(
      /permission denied|reviewers only/,
    );
    await db.exec("reset role");
    await expect(
      asReviewer(() => db.query("select public.review_decide($1, 'rejected', '')", [other])),
    ).rejects.toThrow(/say why/);
    const decided = (
      await db.query<{ id: string }>(
        `select id from public.review_queue where entity_id = '${LESSON_EN}'`,
      )
    ).rows[0].id;
    await expect(
      asReviewer(() => db.query("select public.review_decide($1, 'approved')", [decided])),
    ).rejects.toThrow(/already decided/);
  });

  it("keeps an in-app decision when the pipeline runs again with unchanged text", async () => {
    await db.exec(sqlFor(raw));
    expect(
      await count(
        `select count(*) from public.lessons where id = '${LESSON_EN}' and status = 'published'`,
      ),
    ).toBe(1);
    expect(
      await count(
        `select count(*) from public.review_queue where entity_id = '${LESSON_EN}' and state = 'open'`,
      ),
    ).toBe(0);
  });

  it("puts edited text back into review", async () => {
    const edited = structuredClone(raw);
    const ch = edited.chapters.find(
      (c) => (c.json as { key: string }).key === "g6-maths-prime-time",
    )!.json as { concepts: { lesson: { en: { objectives: string[] } } }[] };
    ch.concepts[0].lesson.en.objectives.push("Spot factors quickly");
    await db.exec(sqlFor(edited));
    expect(
      await count(
        `select count(*) from public.lessons where id = '${LESSON_EN}' and status = 'pending_review'`,
      ),
    ).toBe(1);
    expect(await count(`select version from public.lessons where id = '${LESSON_EN}'`)).toBe(2);
    expect(
      await count(
        `select count(*) from public.review_queue where entity_id = '${LESSON_EN}' and state = 'open'`,
      ),
    ).toBe(1);
    await db.exec(sqlFor(raw)); // restore
  });

  it("applies decisions recorded in the content files", async () => {
    const reviewed = structuredClone(raw);
    for (const c of reviewed.chapters) {
      applyReview(c.json, {
        target: "g1-maths-numbers-to-nine",
        langs: ["en", "hi", "gu"],
        status: "published",
        by: "File Reviewer",
        on: "2026-11-18",
      });
    }
    await db.exec(sqlFor(reviewed));
    const g1 = ids.concept("g1-maths-counting-to-nine");
    expect(
      await count(
        `select count(*) from public.lessons where concept_id = '${g1}' and status = 'published'`,
      ),
    ).toBe(3);
    expect(
      await count(
        `select count(*) from public.questions where concept_id = '${g1}' and status = 'published'`,
      ),
    ).toBe(15);
    expect(
      await count(`select count(*) from public.review_queue q join public.lessons l on l.id = q.entity_id
                   where l.concept_id = '${g1}' and q.state = 'approved' and q.notes like '%File Reviewer%'`),
    ).toBe(3);
    expect(
      await count(`select count(*) from public.review_queue q join public.lessons l on l.id = q.entity_id
                        where l.concept_id = '${g1}' and q.state = 'open'`),
    ).toBe(0);
  });
});
