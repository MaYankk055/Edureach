#!/usr/bin/env node
// Phase 1: parse the owner's curriculum list into curriculum/curriculum.json (the planned tree)
// and print / save the Class × Subject coverage table.
//
//   node scripts/curriculum/build-tree.mjs
//
// Inputs:  curriculum/source-list.md (verbatim list), curriculum/language-units.json (EduReach-
//          designed units for language subjects that list only strands), content/chapters/*.json
//          (existing chapters, linked to tree entries or kept as "supplementary").
// Output:  curriculum/curriculum.json, curriculum/tree-coverage.md. Idempotent: same input, same
//          output; keys and ids are derived from class, subject and title.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const read = (p) => readFileSync(join(ROOT, p), "utf8");

export const SUBJECT_CODES = {
  English: "english",
  Hindi: "hindi",
  Sanskrit: "sanskrit",
  Mathematics: "maths",
  "Environmental Studies": "evs",
  Science: "science",
  "Social Science": "social_science",
  Physics: "physics",
  Chemistry: "chemistry",
  Biology: "biology",
  Accountancy: "accountancy",
  "Business Studies": "business_studies",
  Economics: "economics",
  History: "history",
  "Political Science": "political_science",
  Geography: "geography",
};

export const stageOf = (g) =>
  g <= 2
    ? "foundational"
    : g <= 5
      ? "preparatory"
      : g <= 8
        ? "middle"
        : g <= 10
          ? "secondary"
          : "senior_secondary";

export const slugify = (s) =>
  s
    .normalize("NFKD")
    .replace(/[’'`]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Same UUIDv5 scheme as src/lib/content/pipeline/ids.ts, so tree ids equal pipeline chapter ids. */
const NAMESPACE = "6f1c2a52-3b0e-4d8e-9a8f-2c7e5b1d9e40";
export function chapterId(key) {
  const ns = Buffer.from(NAMESPACE.replace(/-/g, ""), "hex");
  const h = createHash("sha1")
    .update(Buffer.concat([ns, Buffer.from(`chapter:${key}`)]))
    .digest();
  const b = Buffer.from(h.subarray(0, 16));
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const x = b.toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/**
 * Existing chapter files that cover a chapter in the owner's list. Matched by hand (titles
 * differ). Files not listed here and not used by a language unit become "supplementary".
 */
const EXISTING = {
  "g3-maths-multiplication": [3, "maths", "Multiplication"],
  "g4-maths-fractions": [4, "maths", "Fractions"],
  "g6-maths-prime-time": [6, "maths", "Prime Time"],
  "g7-maths-integers": [7, "maths", "Integers"],
  "g8-maths-squares-and-cubes": [8, "maths", "Squares and Square Roots"],
  "g9-maths-number-systems": [9, "maths", "Number Systems"],
  "g10-maths-arithmetic-progressions": [10, "maths", "Arithmetic Progressions"],
  "g11-maths-sets": [11, "maths", "Sets"],
  "g12-maths-matrices": [12, "maths", "Matrices"],
  "g3-evs-water": [3, "evs", "Food and Water"],
  "g4-evs-food": [4, "evs", "Food and Water"],
  "g5-evs-water-on-the-move": [5, "evs", "Food and Water"],
  "g6-science-exploring-magnets": [6, "science", "Exploring Magnets"],
  "g7-science-acids-bases": [7, "science", "Acids Bases and Salts"],
  "g9-science-motion": [9, "science", "Motion"],
  "g10-science-electricity": [10, "science", "Electricity"],
  "g11-physics-laws-of-motion": [11, "physics", "Laws of Motion"],
  "g12-physics-electric-charges-fields": [12, "physics", "Electric Charges and Fields"],
  "g6-social-science-globe": [6, "social_science", "Locating Places on Earth"],
  "g7-social-science-air": [7, "social_science", "Air"],
  "g8-social-science-resources": [8, "social_science", "Resources"],
  "g9-social-science-india-location": [9, "social_science", "India Size and Location"],
  "g10-social-science-economic-sectors": [10, "social_science", "Sectors of the Indian Economy"],
  "g11-chemistry-mole-concept": [11, "chemistry", "Basic Concepts of Chemistry"],
  "g12-chemistry-solutions": [12, "chemistry", "Solutions"],
  "g11-biology-cell": [11, "biology", "Cell Unit of Life"],
  "g12-biology-inheritance": [12, "biology", "Principles of Inheritance and Variation"],
  "g11-economics-central-tendency": [11, "economics", "Measures of Central Tendency"],
};

/** Parses the fenced list in curriculum/source-list.md. */
export function parseList(md) {
  const block = md.split("```text")[1].split("```")[0];
  const rows = [];
  let grade = null;
  let subject = null; // current subject for strand lines
  for (const raw of block.split("\n")) {
    const line = raw.replace(/\t/g, "  ");
    if (!line.trim()) continue;
    const cls = /^Class (\d+)\s*$/.exec(line.trim());
    if (cls) {
      grade = Number(cls[1]);
      continue;
    }
    const m = /^(\s*)•\s*([^:]+):\s*(.*)$/.exec(line);
    if (!m || grade === null) throw new Error(`unparsed line: ${raw}`);
    const [, indent, name, rest] = m;
    const nested = indent.length > 0;
    if (!nested) {
      subject = name.trim();
      if (!SUBJECT_CODES[subject]) throw new Error(`unknown subject ${subject}`);
      if (rest.trim()) rows.push({ grade, subject, strand: null, items: split(rest) });
    } else {
      rows.push({ grade, subject, strand: name.trim(), items: split(rest) });
    }
  }
  return rows;
}

const split = (s) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

const STRANDS = ["Prose", "Poetry", "Grammar", "Comprehension"];

export function buildTree() {
  const rows = parseList(read("curriculum/source-list.md"));
  const units = JSON.parse(read("curriculum/language-units.json"));
  const files = existsSync(join(ROOT, "content/chapters"))
    ? readdirSync(join(ROOT, "content/chapters")).filter((f) => f.endsWith(".json"))
    : [];
  const existing = new Map(
    files.map((f) => {
      const j = JSON.parse(read(`content/chapters/${f}`));
      return [j.key, j];
    }),
  );
  const used = new Set();
  const out = [];
  const bySubject = new Map(); // `${grade}:${code}` → running order

  const push = (e) => {
    const k = `${e.class}:${e.subject_code}`;
    const order = (bySubject.get(k) ?? 0) + 1;
    bySubject.set(k, order);
    out.push({ ...e, chapter_order: order });
  };

  for (const r of rows) {
    const code = SUBJECT_CODES[r.subject];
    const strandsOnly = !r.strand && r.items.length && r.items.every((i) => STRANDS.includes(i));
    if (strandsOnly) {
      const list = units[code]?.[String(r.grade)];
      if (!list) throw new Error(`no language units for ${code} class ${r.grade}`);
      list.forEach(([strand, title, key], i) => {
        const k =
          key ??
          (slugify(title)
            ? `g${r.grade}-${code.replace(/_/g, "-")}-${slugify(title)}`
            : `g${r.grade}-${code.replace(/_/g, "-")}-${strand.toLowerCase()}-${i + 1}`);
        if (key) used.add(key);
        push({
          class: r.grade,
          stage: stageOf(r.grade),
          subject: r.subject,
          subject_code: code,
          strand,
          chapter_title: title,
          key: k,
          origin: "edureach_language_unit",
          flags: ["designed by EduReach, not NCERT chapter names"],
        });
      });
      continue;
    }
    for (const title of r.items) {
      const match = Object.entries(EXISTING).find(
        ([key, [g, c, t]]) => g === r.grade && c === code && t === title && !used.has(key),
      );
      const key = match ? match[0] : `g${r.grade}-${code.replace(/_/g, "-")}-${slugify(title)}`;
      if (match) used.add(match[0]);
      push({
        class: r.grade,
        stage: stageOf(r.grade),
        subject: r.subject,
        subject_code: code,
        strand: r.strand,
        chapter_title: title,
        key,
        origin: "owner_list",
        flags: [],
      });
    }
  }

  // Existing chapters with no place in the list: kept, numbered from 31 in their subject.
  for (const [key, j] of [...existing].sort()) {
    if (out.some((e) => e.key === key)) continue;
    const k = `${j.grade}:${j.subject}`;
    const order = Math.max(30, bySubject.get(k) ?? 0) + 1;
    bySubject.set(k, order);
    const subject =
      Object.entries(SUBJECT_CODES).find(([, c]) => c === j.subject)?.[0] ?? j.subject;
    out.push({
      class: j.grade,
      stage: stageOf(j.grade),
      subject,
      subject_code: j.subject,
      strand: null,
      chapter_title: j.title.en,
      key,
      origin: "edureach_supplementary",
      flags: ["not in the owner's list; existing EduReach chapter kept"],
      chapter_order: order,
    });
  }

  const seen = new Set();
  for (const e of out) {
    if (seen.has(e.key)) throw new Error(`duplicate key ${e.key}`);
    seen.add(e.key);
    e.id = chapterId(e.key);
    e.slug = e.key;
    e.board = "NCERT/CBSE";
    e.content_file = existing.has(e.key) ? `content/chapters/${e.key}.json` : null;
  }
  out.sort(
    (a, b) =>
      a.class - b.class ||
      a.subject_code.localeCompare(b.subject_code) ||
      a.chapter_order - b.chapter_order,
  );
  return out;
}

function coverage(tree) {
  const grades = [...new Set(tree.map((e) => e.class))].sort((a, b) => a - b);
  const subjects = [...new Set(tree.map((e) => e.subject))];
  const lines = [
    "| Class | Subject | Chapters planned | From owner's list | EduReach language units | Supplementary | With content |",
    "| ----: | ------- | ---------------: | ----------------: | ----------------------: | ------------: | -----------: |",
  ];
  let tot = [0, 0, 0, 0, 0];
  for (const g of grades)
    for (const s of subjects) {
      const rows = tree.filter((e) => e.class === g && e.subject === s);
      if (!rows.length) continue;
      const c = [
        rows.length,
        rows.filter((e) => e.origin === "owner_list").length,
        rows.filter((e) => e.origin === "edureach_language_unit").length,
        rows.filter((e) => e.origin === "edureach_supplementary").length,
        rows.filter((e) => e.content_file).length,
      ];
      tot = tot.map((t, i) => t + c[i]);
      lines.push(`| ${g} | ${s} | ${c.join(" | ")} |`);
    }
  lines.push(`| **All** | | **${tot.join("** | **")}** |`);
  return lines.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const tree = buildTree();
  writeFileSync(
    join(ROOT, "curriculum/curriculum.json"),
    `${JSON.stringify({ _note: "Generated by scripts/curriculum/build-tree.mjs from curriculum/source-list.md. Do not edit by hand.", board: "NCERT/CBSE", chapters: tree }, null, 2)}\n`,
  );
  const table = coverage(tree);
  writeFileSync(
    join(ROOT, "curriculum/tree-coverage.md"),
    `# Curriculum tree coverage\n\nGenerated by \`scripts/curriculum/build-tree.mjs\`. "With content" counts chapters that have a lesson file in any state (draft or published); see docs/content/coverage.md for review and translation status.\n\n${table}\n`,
  );
  console.log(table);
}
