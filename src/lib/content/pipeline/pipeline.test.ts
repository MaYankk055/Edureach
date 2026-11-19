import { describe, expect, it } from "vitest";
import { buildPacks, buildSql, lessonChunks, lit } from "./build";
import { unreviewedRepo } from "./test-utils";
import { canonicalJson, ids, uuidv5 } from "./ids";
import { effectiveStatus, reviewHash } from "./model";
import { applyReview, reviewStatus } from "./review";
import { validateRepo, type RawRepo } from "./validate";
import type { Catalog, ChapterPack } from "../types";

const clone = <T>(v: T): T => structuredClone(v);
const fresh = (): RawRepo => unreviewedRepo();
type RawChapter = {
  key: string;
  source: string;
  concepts: {
    slug: string;
    prerequisites: string[];
    questions: { check?: boolean }[];
    lesson: { en: { objectives: string[] } };
  }[];
};
const chapter = (raw: RawRepo, key: string) =>
  raw.chapters.find((c) => (c.json as RawChapter).key === key)!.json as RawChapter;

const approve = (raw: RawRepo, target: string, langs: ("en" | "hi" | "gu")[]) => {
  for (const c of raw.chapters)
    applyReview(c.json, {
      target,
      langs,
      status: "published",
      by: "Test Reviewer",
      on: "2026-11-18",
    });
};

describe("ids", () => {
  it("matches the RFC 4122 version 5 test vector", () => {
    // DNS namespace + "www.example.com", as published in RFC 4122 implementations.
    expect(uuidv5("www.example.com", "6ba7b810-9dad-11d1-80b4-00c04fd430c8")).toBe(
      "2ed6657d-e927-568b-95e1-2665a8aea6a2",
    );
  });

  it("is deterministic and different per key", () => {
    expect(ids.concept("a-b-c")).toBe(ids.concept("a-b-c"));
    expect(ids.lesson("a-b-c", "en")).not.toBe(ids.lesson("a-b-c", "hi"));
  });

  it("hashes JSON independently of key order", () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe(
      canonicalJson({ a: [2, { c: 2, d: 1 }], b: 1 }),
    );
  });
});

describe("validateRepo", () => {
  it("accepts the seed content", () => {
    const { repo, errors } = validateRepo(fresh());
    expect(errors).toEqual([]);
    expect(repo!.chapters.length).toBeGreaterThanOrEqual(16);
  });

  it("reports an unknown source", () => {
    const raw = fresh();
    chapter(raw, "g6-maths-prime-time").source = "nowhere";
    const { errors } = validateRepo(raw);
    expect(errors.map((e) => e.message)).toContain("source nowhere is not in content/sources.json");
  });

  it("requires exactly three lesson-check questions", () => {
    const raw = fresh();
    chapter(raw, "g6-maths-prime-time").concepts[0].questions[3].check = true;
    expect(
      validateRepo(raw).errors.some((e) => /exactly 3 questions as check/.test(e.message)),
    ).toBe(true);
  });

  it("finds prerequisite cycles and unknown prerequisites", () => {
    const raw = fresh();
    const ch = chapter(raw, "g6-maths-prime-time");
    ch.concepts[0].prerequisites = ["g6-maths-prime-numbers"];
    const messages = validateRepo(raw).errors.map((e) => e.message);
    expect(messages.some((m) => m.startsWith("prerequisite cycle"))).toBe(true);
    ch.concepts[0].prerequisites = ["does-not-exist"];
    expect(validateRepo(raw).errors.map((e) => e.message)).toContain(
      "g6-maths-factors-multiples: unknown prerequisite does-not-exist",
    );
  });

  it("reports schema errors with their path", () => {
    const raw = fresh();
    chapter(raw, "g6-maths-prime-time").concepts[0].lesson.en.objectives = [];
    const { errors, repo } = validateRepo(raw);
    expect(repo).toBeNull();
    expect(errors[0].message).toMatch(/^concepts\.0\.lesson\.en\.objectives/);
  });
});

describe("review records", () => {
  it("keeps AI-written content pending until reviewed, and re-opens it after an edit", () => {
    const raw = fresh();
    const before = validateRepo(raw).repo!;
    const ch = before.chapters.find((c) => c.data.key === "g6-maths-prime-time")!.data;
    expect(effectiveStatus(ch, ch.concepts[0], "en").status).toBe("pending_review");

    approve(raw, "g6-maths-factors-multiples", ["en"]);
    let repo = validateRepo(raw).repo!;
    let c = repo.chapters.find((x) => x.data.key === "g6-maths-prime-time")!.data;
    expect(effectiveStatus(c, c.concepts[0], "en")).toMatchObject({
      status: "published",
      reviewedBy: "Test Reviewer",
    });
    expect(effectiveStatus(c, c.concepts[0], "hi").status).toBe("pending_review");
    expect(effectiveStatus(c, c.concepts[1], "en").status).toBe("pending_review");

    chapter(raw, "g6-maths-prime-time").concepts[0].lesson.en.objectives.push("A new objective");
    const result = validateRepo(raw);
    repo = result.repo!;
    c = repo.chapters.find((x) => x.data.key === "g6-maths-prime-time")!.data;
    expect(effectiveStatus(c, c.concepts[0], "en")).toMatchObject({
      status: "pending_review",
      stale: true,
    });
    expect(result.warnings.map((w) => w.message)).toContain(
      "g6-maths-factors-multiples (en) changed after review; it is back in the review queue",
    );
  });

  it("does not re-record an existing decision unless asked", () => {
    const raw = fresh();
    approve(raw, "g6-maths-prime-time", ["en", "hi", "gu"]);
    const again = applyReview(chapter(raw, "g6-maths-prime-time"), {
      target: "g6-maths-prime-time",
      langs: ["en"],
      status: "published",
      by: "Someone else",
      on: "2026-11-19",
    });
    expect(again).toEqual([]);
    const rows = reviewStatus(chapter(raw, "g6-maths-prime-time"));
    expect(rows.every((r) => r.statuses.en === "published" && r.statuses.gu === "published")).toBe(
      true,
    );
  });

  it("hash covers questions as well as the lesson", () => {
    const { repo } = validateRepo(fresh());
    const c = repo!.chapters[0].data.concepts[0];
    const edited = clone(c);
    edited.questions[0].difficulty = 0.99;
    expect(reviewHash(edited, "en")).not.toBe(reviewHash(c, "en"));
  });
});

describe("buildPacks", () => {
  it("publishes nothing while everything is waiting for review", () => {
    const out = buildPacks(validateRepo(fresh()).repo!);
    expect([...out.keys()]).toEqual(["catalog.json"]);
    const catalog = JSON.parse(out.get("catalog.json")!) as Catalog;
    expect(catalog.subjects.length).toBeGreaterThan(50);
    expect(
      catalog.subjects
        .flatMap((s) => s.chapters.flatMap((c) => c.concepts))
        .every((c) => c.published.length === 0),
    ).toBe(true);
  });

  it("includes only reviewed concepts in learner packs, and everything in preview packs", () => {
    const raw = fresh();
    approve(raw, "g6-maths-factors-multiples", ["en"]);
    const repo = validateRepo(raw).repo!;
    const out = buildPacks(repo);
    expect([...out.keys()].sort()).toEqual([
      "catalog.json",
      "chapters/g6-maths-prime-time.en.json",
    ]);
    const pack = JSON.parse(out.get("chapters/g6-maths-prime-time.en.json")!) as ChapterPack;
    expect(pack.concepts.map((c) => c.slug)).toEqual(["g6-maths-factors-multiples"]);
    expect(pack.concepts[0].questions.filter((q) => q.check)).toHaveLength(3);
    expect(pack.concepts[0].lesson.reviewedBy).toBe("Test Reviewer");
    expect(pack.concepts[0].status).toBeUndefined();

    const preview = buildPacks(repo, { preview: true });
    // One pack per chapter and language that any concept is written in (pilot chapters are English-only).
    const packs = repo.chapters.reduce(
      (n, c) => n + new Set(c.data.concepts.flatMap((k) => Object.keys(k.lesson))).size,
      0,
    );
    expect(preview.size).toBe(1 + packs);
    const p = JSON.parse(preview.get("chapters/g6-maths-prime-time.hi.json")!) as ChapterPack;
    expect(p.concepts.map((c) => c.status)).toEqual(["pending_review", "pending_review"]);
  });

  it("changes the catalog version when a pack changes", () => {
    const raw = fresh();
    const v1 = JSON.parse(buildPacks(validateRepo(raw).repo!).get("catalog.json")!).version;
    approve(raw, "g1-maths-counting-to-nine", ["en"]);
    const v2 = JSON.parse(buildPacks(validateRepo(raw).repo!).get("catalog.json")!).version;
    expect(v2).not.toBe(v1);
  });
});

describe("SQL helpers", () => {
  it("escapes literals", () => {
    expect(lit("it's")).toBe("'it''s'");
    expect(lit(null)).toBe("null");
    expect(lit(0.5)).toBe("0.5");
    expect(() => lit(Number.NaN)).toThrow();
  });

  it("turns lesson blocks into search chunks", () => {
    const { repo } = validateRepo(fresh());
    const body = repo!.chapters[0].data.concepts[0].lesson.en!;
    const chunks = lessonChunks(body);
    expect(chunks.length).toBeGreaterThanOrEqual(body.blocks.length);
    expect(chunks.every((t) => t.trim().length > 0)).toBe(true);
  });

  it("wraps everything in one transaction", () => {
    const sql = buildSql(validateRepo(fresh()).repo!);
    expect(
      sql
        .trimStart()
        .split("\n")
        .find((l) => !l.startsWith("--")),
    ).toBe("begin;");
    expect(sql.trimEnd().endsWith("commit;")).toBe(true);
  });
});
