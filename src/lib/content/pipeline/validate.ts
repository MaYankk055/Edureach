import type { z } from "zod";
import { LOCALES } from "@/lib/i18n/config";
import {
  ChapterFileSchema,
  CurriculumSchema,
  SourceSchema,
  type ChapterFile,
  type Curriculum,
  type Source,
} from "../schemas";
import { effectiveStatus } from "./model";

/** Raw JSON as read from `content/`, before validation. */
export interface RawRepo {
  sources: unknown;
  curriculum: unknown;
  chapters: { file: string; json: unknown }[];
}

/** A validated content repository. */
export interface Repo {
  sources: Source[];
  curriculum: Curriculum;
  chapters: { file: string; data: ChapterFile }[];
}

export interface Issue {
  file: string;
  message: string;
}

export interface ValidationResult {
  repo: Repo | null;
  errors: Issue[];
  warnings: Issue[];
}

function zodIssues(file: string, error: z.ZodError): Issue[] {
  return error.issues.map((i) => ({
    file,
    message: `${i.path.length ? i.path.join(".") + ": " : ""}${i.message}`,
  }));
}

/** Number of lesson-check questions per concept (FR-CUR-3: a 3-question check). */
export const CHECK_SIZE = 3;

/**
 * Validates every content file and the links between them. Errors block the build; warnings
 * (for example a review that no longer matches edited text) are printed but don't.
 */
export function validateRepo(raw: RawRepo): ValidationResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];

  const sources = SourceSchema.array().safeParse(raw.sources);
  if (!sources.success) errors.push(...zodIssues("content/sources.json", sources.error));
  const curriculum = CurriculumSchema.safeParse(raw.curriculum);
  if (!curriculum.success) errors.push(...zodIssues("content/curriculum.json", curriculum.error));

  const chapters: Repo["chapters"] = [];
  for (const { file, json } of raw.chapters) {
    const parsed = ChapterFileSchema.safeParse(json);
    if (parsed.success) chapters.push({ file, data: parsed.data });
    else errors.push(...zodIssues(file, parsed.error));
  }
  if (!sources.success || !curriculum.success || errors.length) {
    return { repo: null, errors, warnings };
  }

  // Sources: unique keys.
  const sourceKeys = new Set<string>();
  for (const s of sources.data) {
    if (sourceKeys.has(s.key))
      errors.push({ file: "content/sources.json", message: `duplicate key ${s.key}` });
    sourceKeys.add(s.key);
  }

  // Curriculum: unique grade + subject.
  const subjects = new Set<string>();
  for (const s of curriculum.data.subjects) {
    const k = `${s.grade}:${s.code}`;
    if (subjects.has(k))
      errors.push({ file: "content/curriculum.json", message: `duplicate subject ${k}` });
    subjects.add(k);
  }

  const chapterKeys = new Set<string>();
  const chapterNumbers = new Set<string>();
  const slugs = new Map<string, string>(); // slug -> file
  for (const { file, data: ch } of chapters) {
    const at = (message: string) => errors.push({ file, message });
    if (!file.endsWith(`/${ch.key}.json`)) at(`file name must be ${ch.key}.json`);
    if (chapterKeys.has(ch.key)) at(`duplicate chapter key ${ch.key}`);
    chapterKeys.add(ch.key);
    const numberKey = `${ch.grade}:${ch.subject}:${ch.number}`;
    if (chapterNumbers.has(numberKey))
      at(`chapter number ${ch.number} is already used in class ${ch.grade} ${ch.subject}`);
    chapterNumbers.add(numberKey);
    if (!subjects.has(`${ch.grade}:${ch.subject}`))
      at(`subject ${ch.subject} for class ${ch.grade} is not in content/curriculum.json`);
    if (!sourceKeys.has(ch.source)) at(`source ${ch.source} is not in content/sources.json`);

    for (const c of ch.concepts) {
      if (slugs.has(c.slug)) at(`concept slug ${c.slug} is also used in ${slugs.get(c.slug)}`);
      slugs.set(c.slug, file);
      const qids = new Set<string>();
      for (const q of c.questions) {
        if (qids.has(q.id)) at(`${c.slug}: duplicate question id ${q.id}`);
        qids.add(q.id);
      }
      const checks = c.questions.filter((q) => q.check).length;
      if (checks !== CHECK_SIZE)
        at(`${c.slug}: mark exactly ${CHECK_SIZE} questions as check (found ${checks})`);
      for (const lang of LOCALES) {
        for (const q of c.questions) {
          if (q.type === "fill" && q.body[lang].hint === q.body[lang].answer)
            at(`${c.slug}/${q.id}/${lang}: the hint gives away the answer`);
        }
        const st = effectiveStatus(ch, c, lang);
        if (st.stale)
          warnings.push({
            file,
            message: `${c.slug} (${lang}) changed after review; it is back in the review queue`,
          });
      }
    }
  }

  // Review commands take a chapter key or a concept slug, so the two must never clash.
  for (const { file, data } of chapters) {
    if (slugs.has(data.key))
      errors.push({ file, message: `chapter key ${data.key} is also a concept slug; rename one` });
  }

  // Prerequisites must exist and must not form a cycle.
  const prereqs = new Map<string, string[]>();
  for (const { file, data } of chapters) {
    for (const c of data.concepts) {
      for (const p of c.prerequisites) {
        if (!slugs.has(p)) errors.push({ file, message: `${c.slug}: unknown prerequisite ${p}` });
        if (p === c.slug)
          errors.push({ file, message: `${c.slug} lists itself as a prerequisite` });
      }
      prereqs.set(c.slug, c.prerequisites);
    }
  }
  const visiting = new Set<string>();
  const done = new Set<string>();
  const visit = (slug: string, path: string[]): void => {
    if (done.has(slug)) return;
    if (visiting.has(slug)) {
      errors.push({
        file: slugs.get(slug) ?? "content",
        message: `prerequisite cycle: ${[...path, slug].join(" → ")}`,
      });
      return;
    }
    visiting.add(slug);
    for (const p of prereqs.get(slug) ?? []) visit(p, [...path, slug]);
    visiting.delete(slug);
    done.add(slug);
  };
  for (const slug of prereqs.keys()) visit(slug, []);

  return {
    repo: errors.length ? null : { sources: sources.data, curriculum: curriculum.data, chapters },
    errors,
    warnings,
  };
}
