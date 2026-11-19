#!/usr/bin/env node
// After each content batch (Phase 4): rebuilds curriculum/curriculum.json, writes
// curriculum/progress.json (done / pending / failed, so work can resume) and prints the
// Class × Subject coverage table.
//
//   node scripts/curriculum/progress.mjs [--batch "Class 1 English"] [--failed key,key]
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

console.log(
  execFileSync("node", ["scripts/curriculum/build-tree.mjs"], { encoding: "utf8" })
    .split("\n")
    .at(-2) ?? "",
);
const tree = JSON.parse(readFileSync(join(ROOT, "curriculum/curriculum.json"), "utf8")).chapters;
const progressPath = join(ROOT, "curriculum/progress.json");
const previous = JSON.parse(readFileSync(progressPath, "utf8"));

const chapterInfo = (e) => {
  if (!e.content_file) return null;
  const c = JSON.parse(readFileSync(join(ROOT, e.content_file), "utf8"));
  return {
    key: e.key,
    schema_version: c.schema_version ?? 1,
    languages: [...new Set(c.concepts.flatMap((k) => Object.keys(k.lesson)))],
    concepts: c.concepts.length,
    questions: c.concepts.reduce((n, k) => n + k.questions.length, 0),
  };
};

const done = [];
const legacy = [];
const pending = [];
for (const e of tree) {
  const info = chapterInfo(e);
  if (!info) pending.push(e.key);
  else if (info.schema_version === 2) done.push(info);
  else legacy.push(info);
}
const failed = (opt("--failed") ?? "").split(",").filter(Boolean);
const batches = [...(previous.batches ?? [])];
if (opt("--batch"))
  batches.push({ batch: opt("--batch"), date: new Date().toISOString().slice(0, 10) });

writeFileSync(
  progressPath,
  `${JSON.stringify(
    {
      _note:
        "Resume file for content batches (Phase 4). 'done' = full-template (schema v2) chapters as AI drafts pending review; 'legacy' = older short chapters still to be upgraded; 'pending' = not written yet.",
      updated: new Date().toISOString().slice(0, 10),
      order: "Classes 1–2, then 3–5, 6–8, 9–10, 11–12; one class + one subject per batch",
      planned_chapters: tree.length,
      done_count: done.length,
      legacy_count: legacy.length,
      pending_count: pending.length,
      batches,
      pilot: previous.pilot,
      done,
      legacy: legacy.map((l) => l.key),
      pending,
      failed,
    },
    null,
    2,
  )}\n`,
);

// Coverage table: planned, v2 drafted, legacy, pending, per class and subject.
const rows = new Map();
for (const e of tree) {
  const k = `${e.class}|${e.subject}`;
  const r = rows.get(k) ?? { planned: 0, v2: 0, legacy: 0 };
  r.planned++;
  if (done.some((d) => d.key === e.key)) r.v2++;
  if (legacy.some((d) => d.key === e.key)) r.legacy++;
  rows.set(k, r);
}
console.log("| Class | Subject | Planned | Drafted (v2) | Older format | Not started |");
console.log("| ----: | ------- | ------: | -----------: | -----------: | ----------: |");
for (const [k, r] of rows) {
  const [g, s] = k.split("|");
  console.log(
    `| ${g} | ${s} | ${r.planned} | ${r.v2} | ${r.legacy} | ${r.planned - r.v2 - r.legacy} |`,
  );
}
console.log(
  `\nTotal: ${tree.length} planned, ${done.length} drafted (v2), ${legacy.length} older format, ${pending.length} not started.`,
);
