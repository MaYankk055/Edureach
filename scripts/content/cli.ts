/**
 * Content pipeline CLI. Run through `pnpm content <command>` (scripts/content/run.mjs bundles
 * this file with esbuild first, so it can share the app's schemas and `@/` imports).
 *
 *   validate                 check every file in content/
 *   build [--preview]        write public/content/ and supabase/content/content.sql
 *   status                   review state of every concept and language
 *   approve <target> …       record a review decision in the content files
 *   reject <target> …        (target = all | chapter key | concept slug)
 *   publish [--dry-run]      upsert everything into the Supabase project (service key, .env.local)
 *   pull-reviews             copy decisions made in the app's review queue into the files
 *   coverage                 load everything into Postgres (PGlite) and write docs/content/coverage.md
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import * as prettier from "prettier";
import { LOCALES, isLocale, type Locale } from "@/lib/i18n/config";
import { buildPacks, buildPayload, buildSql } from "@/lib/content/pipeline/build";
import { contentDatabase, queryCoverage, renderCoverage } from "@/lib/content/pipeline/coverage";
import { canonicalJson, ids } from "@/lib/content/pipeline/ids";
import { readRawRepo } from "@/lib/content/pipeline/fs";
import { applyReview, reviewStatus, type ReviewChange } from "@/lib/content/pipeline/review";
import { validateRepo, type RawRepo, type Repo } from "@/lib/content/pipeline/validate";

const ROOT = process.cwd();
const PACKS = join(ROOT, "public/content");
const PREVIEW = join(ROOT, "public/content-preview");
/** Beta packs: everything, drafts marked with their review status (the learner "Beta" toggle). */
const BETA = join(ROOT, "public/content-beta");
const SQL_OUT = join(ROOT, "supabase/content/content.sql");

const rel = (p: string) => relative(ROOT, p);
const today = () => new Date().toISOString().slice(0, 10);

function readRaw(): RawRepo {
  return readRawRepo(ROOT);
}

function loadRepo(): Repo {
  const { repo, errors, warnings } = validateRepo(readRaw());
  for (const w of warnings) console.warn(`warning  ${w.file}: ${w.message}`);
  if (!repo) {
    for (const e of errors) console.error(`error    ${e.file}: ${e.message}`);
    console.error(`\n${errors.length} error(s). Nothing was built.`);
    process.exit(1);
  }
  return repo;
}

function writeOutputs(dir: string, outputs: Map<string, string>) {
  rmSync(dir, { recursive: true, force: true });
  for (const [path, body] of outputs) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
}

async function writeChapter(file: string, raw: unknown) {
  const formatted = await prettier.format(JSON.stringify(raw), {
    ...(await prettier.resolveConfig(file)),
    filepath: file,
  });
  writeFileSync(file, formatted);
}

function langsOption(value: string | undefined): Locale[] {
  if (!value) return [...LOCALES];
  const langs = value.split(",").map((s) => s.trim());
  const bad = langs.filter((l) => !isLocale(l));
  if (bad.length) throw new Error(`unknown language ${bad.join(", ")} (use en, hi, gu)`);
  return langs as Locale[];
}

function printChanges(changes: ReviewChange[], dryRun: boolean) {
  for (const c of changes) {
    console.log(`${c.chapter}  ${c.concept}  ${c.lang}: ${c.from} → ${c.to}`);
  }
  console.log(
    changes.length
      ? `\n${changes.length} decision(s) ${dryRun ? "would be recorded (dry run)" : "recorded"}.`
      : "Nothing to change.",
  );
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      preview: { type: "boolean", default: false },
      lang: { type: "string" },
      by: { type: "string" },
      notes: { type: "string" },
      on: { type: "string" },
      force: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
    },
  });

  switch (command) {
    case "validate": {
      const repo = loadRepo();
      const concepts = repo.chapters.reduce((n, c) => n + c.data.concepts.length, 0);
      console.log(
        `OK: ${repo.sources.length} sources, ${repo.curriculum.subjects.length} subjects, ` +
          `${repo.chapters.length} chapters, ${concepts} concepts.`,
      );
      return;
    }

    case "build": {
      const repo = loadRepo();
      const packs = buildPacks(repo);
      writeOutputs(PACKS, packs);
      mkdirSync(dirname(SQL_OUT), { recursive: true });
      writeFileSync(SQL_OUT, buildSql(repo));
      // Preview packs include unreviewed text. They exist only after `--preview`, locally,
      // and every normal build deletes them so they can never be deployed.
      rmSync(PREVIEW, { recursive: true, force: true });
      if (values.preview) writeOutputs(PREVIEW, buildPacks(repo, { preview: true }));
      // Beta packs are deployed on purpose (owner decision, 2026-11-19): learners can turn on
      // "Beta – AI-generated, awaiting teacher review" in Settings. Every draft is marked.
      rmSync(BETA, { recursive: true, force: true });
      writeOutputs(BETA, buildPacks(repo, { preview: true }));
      const bytes = [...packs.values()].reduce((n, s) => n + Buffer.byteLength(s), 0);
      console.log(
        `Built ${packs.size} pack file(s) (${Math.round(bytes / 1024)} KB) in ${rel(PACKS)}/ and ${rel(SQL_OUT)}.` +
          (values.preview
            ? `\nPreview (unreviewed) packs in ${rel(PREVIEW)}/: open /review in \`pnpm dev\`.`
            : ""),
      );
      return;
    }

    case "status": {
      const raw = readRaw();
      const rows = raw.chapters.flatMap((c) => reviewStatus(c.json));
      const counts: Record<string, number> = {};
      for (const r of rows) {
        console.log(
          `${r.concept.padEnd(44)} ${LOCALES.map((l) => `${l}:${r.statuses[l]}`).join("  ")}`,
        );
        for (const l of LOCALES) counts[r.statuses[l]] = (counts[r.statuses[l]] ?? 0) + 1;
      }
      console.log(
        `\n${Object.entries(counts)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ")}`,
      );
      return;
    }

    case "approve":
    case "reject": {
      const target = positionals[0];
      if (!target)
        throw new Error(`usage: pnpm content ${command} <all|chapter|concept> --by "Name"`);
      if (!values.by) throw new Error("--by is required: who reviewed the text?");
      if (command === "reject" && !values.notes)
        throw new Error("--notes is required when rejecting");
      const raw = readRaw();
      const known = new Set([
        "all",
        ...raw.chapters.flatMap((c) => {
          const ch = c.json as { key: string; concepts: { slug: string }[] };
          return [ch.key, ...ch.concepts.map((k) => k.slug)];
        }),
      ]);
      if (!known.has(target)) throw new Error(`no chapter or concept called ${target}`);
      const all: ReviewChange[] = [];
      for (const { file, json } of raw.chapters) {
        const changes = applyReview(json, {
          target,
          langs: langsOption(values.lang),
          status: command === "approve" ? "published" : "rejected",
          by: values.by,
          on: values.on ?? today(),
          notes: values.notes,
          force: values.force,
        });
        if (changes.length && !values["dry-run"]) await writeChapter(join(ROOT, file), json);
        all.push(...changes);
      }
      printChanges(all, values["dry-run"]);
      if (all.length && !values["dry-run"]) console.log("Run `pnpm content build` to publish.");
      return;
    }

    case "publish": {
      await publish(values["dry-run"]);
      return;
    }

    case "pull-reviews": {
      await pullReviews(values["dry-run"]);
      return;
    }

    case "coverage": {
      const repo = loadRepo();
      const db = await contentDatabase(ROOT, buildSql(repo));
      const rows = await queryCoverage(db);
      await db.close();
      const md = renderCoverage(rows, repo.curriculum, today());
      const out = join(ROOT, "docs/content/coverage.md");
      writeFileSync(
        out,
        await prettier.format(md, { ...(await prettier.resolveConfig(out)), filepath: out }),
      );
      const missing = rows.reduce((n, r) => n + r.items_missing_licence, 0);
      console.log(`Wrote ${rel(out)} (${rows.length} rows). Items without licence: ${missing}.`);
      if (missing) process.exit(1);
      return;
    }

    default:
      console.log(
        readFileSync(new URL(import.meta.url))
          .toString()
          .split("*/")[0],
      );
      process.exit(command ? 1 : 0);
  }
}

/** Reads reviewer decisions from Supabase (service key, server-side only) into the files. */
function serviceClientEnv() {
  for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error("set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  return { url, key };
}

/** Upserts all content into the Supabase project via `public.content_publish()` (service key only). */
async function publish(dryRun: boolean) {
  const repo = loadRepo();
  const payload = buildPayload(repo);
  const size = Buffer.byteLength(JSON.stringify(payload));
  console.log(
    `${payload.lessons.length} lessons, ${payload.questions.length} questions, ${Math.round(size / 1024)} KB.`,
  );
  if (dryRun) return console.log("Dry run: nothing sent.");
  const { url, key } = serviceClientEnv();
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(url, key, { auth: { persistSession: false } });
  // Chapter numbers are unique per subject. When the tree renumbers chapters, an upsert could
  // collide with a row that hasn't moved yet, so first park every chapter that already exists
  // at number + 100, then write the final numbers.
  const { data: existing, error: readErr } = await sb
    .from("chapters")
    .select("id, subject_id, number, title_i18n, ncert_ref");
  if (readErr) throw new Error(`reading chapters failed: ${readErr.message}`);
  if (existing?.length) {
    const park = {
      board: payload.board,
      sources: [],
      subjects: [],
      chapters: existing.map((c) => ({
        id: c.id,
        subject_id: c.subject_id,
        number: (c.number % 100) + 100,
        title: c.title_i18n,
        ncert_ref: c.ncert_ref,
      })),
      concepts: [],
      prerequisites: [],
      lessons: [],
      questions: [],
      reviews: [],
      chunks: [],
    };
    const { error: parkErr } = await sb.rpc("content_publish", { p: park });
    if (parkErr) throw new Error(`content_publish (renumber step) failed: ${parkErr.message}`);
  }
  const { data, error } = await sb.rpc("content_publish", { p: payload });
  if (error) throw new Error(`content_publish failed: ${error.message}`);
  console.log(`Published to ${new URL(url).hostname}:`, data);
}

async function pullReviews(dryRun: boolean) {
  const { url, key } = serviceClientEnv();
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const { data: queue, error } = await sb
    .from("review_queue")
    .select("entity_id, state, notes, updated_at, reviewer_id")
    .eq("entity_type", "lesson")
    .in("state", ["approved", "rejected"])
    .not("reviewer_id", "is", null)
    .order("updated_at", { ascending: true });
  if (error) throw error;
  if (!queue?.length) return console.log("No decisions in the review queue.");

  const reviewerIds = [...new Set(queue.map((q) => q.reviewer_id as string))];
  const { data: users, error: uErr } = await sb
    .from("users")
    .select("id, display_name, email")
    .in("id", reviewerIds);
  if (uErr) throw uErr;
  const names = new Map((users ?? []).map((u) => [u.id, u.display_name || u.email || u.id]));
  const lessonIds = queue.map((q) => q.entity_id as string);
  const { data: lessons, error: lErr } = await sb
    .from("lessons")
    .select("id, body")
    .in("id", lessonIds);
  if (lErr) throw lErr;
  const dbBody = new Map((lessons ?? []).map((l) => [l.id, canonicalJson(l.body)]));

  const raw = readRaw();
  const { repo } = validateRepo(raw);
  if (!repo) throw new Error("content files are invalid; run `pnpm content validate`");
  const where = new Map<string, { file: string; slug: string; lang: Locale; body: string }>();
  for (const { file, data } of repo.chapters) {
    for (const c of data.concepts) {
      for (const lang of LOCALES) {
        where.set(ids.lesson(c.slug, lang), {
          file,
          slug: c.slug,
          lang,
          body: canonicalJson(c.lesson[lang]),
        });
      }
    }
  }

  const all: ReviewChange[] = [];
  const touched = new Set<string>();
  for (const q of queue) {
    const at = where.get(q.entity_id);
    if (!at) continue;
    if (dbBody.get(q.entity_id) !== at.body) {
      console.warn(`skip ${at.slug} (${at.lang}): the text was edited after this review`);
      continue;
    }
    const chapter = raw.chapters.find((c) => c.file === at.file)!;
    const changes = applyReview(chapter.json, {
      target: at.slug,
      langs: [at.lang],
      status: q.state === "approved" ? "published" : "rejected",
      by: names.get(q.reviewer_id) ?? "reviewer",
      on: String(q.updated_at).slice(0, 10),
      notes: q.notes ?? undefined,
      overwrite: true,
    });
    if (changes.length) touched.add(at.file);
    all.push(...changes);
  }
  if (!dryRun) {
    for (const file of touched) {
      await writeChapter(join(ROOT, file), raw.chapters.find((c) => c.file === file)!.json);
    }
  }
  printChanges(all, dryRun);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
