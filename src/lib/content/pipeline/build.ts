import { LOCALES, type Locale } from "@/lib/i18n/config";
import type { Block, ChapterFile, LessonBody, SourceConcept, SourceQuestion } from "../schemas";
import type {
  Catalog,
  CatalogChapter,
  CatalogSubject,
  ChapterPack,
  PackConcept,
  PackQuestion,
} from "../types";
import { ids, shortHash } from "./ids";
import { effectiveStatus, langsOf, needsReview, reviewHash, subjectKey } from "./model";
import type { Repo } from "./validate";

/** Built files, keyed by path relative to the output folder. */
export type Outputs = Map<string, string>;

const json = (v: unknown) => `${JSON.stringify(v)}\n`;

function chapterSort(a: ChapterFile, b: ChapterFile) {
  return a.grade - b.grade || a.subject.localeCompare(b.subject) || a.number - b.number;
}

function packConcept(
  concept: SourceConcept,
  lang: Locale,
  chapter: ChapterFile,
  preview: boolean,
): PackConcept {
  const st = effectiveStatus(chapter, concept, lang);
  return {
    slug: concept.slug,
    id: ids.concept(concept.slug),
    ...(preview ? { status: st.status } : {}),
    lesson: {
      id: ids.lesson(concept.slug, lang),
      body: concept.lesson[lang]!,
      machineTranslated: chapter.translation[lang] === "machine",
      reviewedBy: st.reviewedBy,
      reviewedOn: st.reviewedOn,
    },
    questions: concept.questions.map((q) => packQuestion(concept.slug, q, lang)),
    ...(concept.sources?.length ? { sources: concept.sources } : {}),
  };
}

/** A question as the app sees it. Short answers travel as `fill` (typed answer, no blank). */
export function packQuestion(slug: string, q: SourceQuestion, lang: Locale): PackQuestion {
  return {
    id: ids.question(slug, q.id, lang),
    type: q.type === "short" ? "fill" : q.type,
    ...(q.type === "short" ? { format: "short" } : q.format ? { format: q.format } : {}),
    difficulty: q.difficulty,
    ...(q.level ? { level: q.level } : {}),
    ...(q.cognitive ? { cognitive: q.cognitive } : {}),
    check: q.check,
    body: q.body[lang]!,
  } as PackQuestion;
}

/**
 * Static packs for the app. Learner packs (`preview = false`) contain only published concepts.
 * Preview packs (`preview = true`, local review only, never deployed) contain everything.
 */
export function buildPacks(repo: Repo, { preview = false } = {}): Outputs {
  const out: Outputs = new Map();
  const chapters = repo.chapters.map((c) => c.data).sort(chapterSort);

  const subjects: CatalogSubject[] = repo.curriculum.subjects
    .slice()
    .sort((a, b) => a.grade - b.grade || a.sort - b.sort)
    .map((s) => ({
      key: subjectKey(repo.curriculum.board, s.grade, s.code),
      id: ids.subject(repo.curriculum.board, s.grade, s.code),
      board: repo.curriculum.board,
      grade: s.grade,
      code: s.code,
      name: s.name,
      sort: s.sort,
      chapters: [],
    }));
  const byKey = new Map(subjects.map((s) => [`${s.grade}:${s.code}`, s]));

  for (const ch of chapters) {
    const catChapter: CatalogChapter = {
      key: ch.key,
      id: ids.chapter(ch.key),
      number: ch.number,
      title: ch.title,
      ncertRef: ch.ncert_ref,
      source: ch.source,
      ...(ch.official_url ? { officialUrl: ch.official_url } : {}),
      packBytes: {},
      concepts: ch.concepts.map((c) => ({
        slug: c.slug,
        id: ids.concept(c.slug),
        title: c.title,
        estMinutes: c.est_minutes,
        prerequisites: c.prerequisites,
        published: langsOf(c).filter(
          (l) => preview || effectiveStatus(ch, c, l).status === "published",
        ),
      })),
    };
    byKey.get(`${ch.grade}:${ch.subject}`)!.chapters.push(catChapter);

    for (const lang of LOCALES) {
      const concepts = ch.concepts
        .filter((c) => langsOf(c).includes(lang))
        .filter((c) => preview || effectiveStatus(ch, c, lang).status === "published")
        .map((c) => packConcept(c, lang, ch, preview));
      if (!concepts.length) continue;
      const summary = ch.summary?.[lang];
      const pack: ChapterPack = {
        chapter: ch.key,
        lang,
        concepts,
        ...(summary ? { summary } : {}),
      };
      const body = json(pack);
      out.set(`chapters/${ch.key}.${lang}.json`, body);
      catChapter.packBytes[lang] = Buffer.byteLength(body);
    }
  }

  const used = new Set(chapters.map((c) => c.source));
  const sources: Catalog["sources"] = Object.fromEntries(
    repo.sources
      .filter((s) => used.has(s.key))
      .map((s) => [
        s.key,
        { title: s.title, url: s.url, licence: s.licence, attribution: s.attribution },
      ]),
  );

  const version = shortHash([...out.entries(), subjects, sources]);
  out.set("catalog.json", json({ version, sources, subjects } satisfies Catalog));
  return out;
}

// ---------------------------------------------------------------------------
// SQL
// ---------------------------------------------------------------------------

/** SQL string literal. standard_conforming_strings is on, so only quotes need doubling. */
export function lit(value: string | number | boolean | null): string {
  if (value === null) return "null";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`not a finite number: ${value}`);
    return String(value);
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  return `'${value.replace(/'/g, "''")}'`;
}

/** Plain text of a lesson for full-text search and RAG (Phase 4 adds embeddings). */
export function lessonChunks(body: LessonBody): string[] {
  const blockText = (b: Block): string | null => {
    switch (b.type) {
      case "text":
      case "activity":
        return [b.title, b.text].filter(Boolean).join("\n");
      case "tip":
        return b.text;
      case "example":
        return [b.title, b.problem, ...b.steps, b.answer].filter(Boolean).join("\n");
      case "visual":
        return [b.alt, b.caption].filter(Boolean).join("\n");
      case "math":
        return [b.caption, b.tex].filter(Boolean).join("\n");
    }
  };
  const chunks = body.blocks.map(blockText).filter((t): t is string => !!t);
  if (body.key_terms.length) {
    chunks.push(body.key_terms.map((t) => `${t.term}: ${t.meaning}`).join("\n"));
  }
  if (body.common_mistakes?.length) chunks.push(body.common_mistakes.join("\n"));
  if (body.local_example) chunks.push(body.local_example);
  return chunks;
}

/** The rows `public.content_publish()` upserts (see supabase/migrations/20261120000000_content_publish.sql). */
export interface PublishPayload {
  board: string;
  sources: Record<string, unknown>[];
  subjects: Record<string, unknown>[];
  chapters: Record<string, unknown>[];
  concepts: Record<string, unknown>[];
  prerequisites: { concept_id: string; prerequisite_id: string }[];
  lessons: Record<string, unknown>[];
  questions: Record<string, unknown>[];
  reviews: Record<string, unknown>[];
  chunks: Record<string, unknown>[];
}

/**
 * Every pipeline row, ready for `public.content_publish()`. Review rules live in that function:
 * file decisions are applied, in-app decisions survive unchanged text, edits go back to review,
 * and AI-written rows are inserted as pending_review and promoted afterwards.
 */
/** Tree entries with no chapter file yet. */
export function plannedChapters(repo: Repo) {
  const have = new Set(repo.chapters.map((c) => c.data.key));
  return repo.tree.filter((e) => !have.has(e.key));
}

export function buildPayload(repo: Repo): PublishPayload {
  const chapters = repo.chapters.map((c) => c.data).sort(chapterSort);
  const board = repo.curriculum.board;
  const sourceIds = new Map(repo.sources.map((s) => [s.key, ids.source(s.key)]));
  const concepts = chapters.flatMap((ch) => ch.concepts.map((c, i) => ({ ch, c, sort: i + 1 })));

  const payload: PublishPayload = {
    board,
    sources: repo.sources.map((s) => ({
      id: sourceIds.get(s.key),
      title: s.title,
      url: s.url,
      licence: s.licence,
      attribution: s.attribution,
      redistributable: s.redistributable,
      retrieved_on: s.retrieved_on,
    })),
    subjects: repo.curriculum.subjects.map((s) => ({
      id: ids.subject(board, s.grade, s.code),
      grade: s.grade,
      code: s.code,
      name: s.name,
      sort: s.sort,
    })),
    chapters: [
      ...chapters.map((ch) => ({
        id: ids.chapter(ch.key),
        subject_id: ids.subject(board, ch.grade, ch.subject),
        number: ch.number,
        title: ch.title as Record<string, string>,
        ncert_ref: ch.ncert_ref,
      })),
      // Planned chapters without content yet: rows only (English title), so the tree is in
      // Postgres. The app's catalog lists only chapters that have lessons.
      ...plannedChapters(repo).map((e) => ({
        id: ids.chapter(e.key),
        subject_id: ids.subject(board, e.class, e.subject_code),
        number: e.chapter_order,
        title: { en: e.chapter_title } as Record<string, string>,
        ncert_ref: null,
      })),
    ],
    concepts: concepts.map(({ ch, c, sort }) => ({
      id: ids.concept(c.slug),
      chapter_id: ids.chapter(ch.key),
      slug: c.slug,
      title: c.title,
      sort,
    })),
    prerequisites: concepts.flatMap(({ c }) =>
      c.prerequisites.map((p) => ({
        concept_id: ids.concept(c.slug),
        prerequisite_id: ids.concept(p),
      })),
    ),
    lessons: [],
    questions: [],
    reviews: [],
    chunks: [],
  };

  for (const { ch, c } of concepts) {
    for (const lang of langsOf(c)) {
      const st = effectiveStatus(ch, c, lang);
      const aiText = needsReview(ch, lang);
      const insertStatus = aiText ? "pending_review" : st.status;
      const lessonId = ids.lesson(c.slug, lang);
      const machine = ch.translation[lang] === "machine";
      payload.lessons.push({
        id: lessonId,
        concept_id: ids.concept(c.slug),
        lang,
        status: insertStatus,
        body: c.lesson[lang]!,
        est_minutes: c.est_minutes,
        source_id: sourceIds.get(ch.source),
        origin: ch.origin,
        machine_translated: machine,
      });
      for (const q of c.questions) {
        payload.questions.push({
          id: ids.question(c.slug, q.id, lang),
          concept_id: ids.concept(c.slug),
          lang,
          type: q.type,
          body: { ...q.body[lang]!, ...(q.type === "mcq" && q.format ? { format: q.format } : {}) },
          difficulty: q.difficulty,
          status: insertStatus,
          origin: ch.origin === "ai_generated" || machine ? "ai_generated" : "authored",
          source_id: sourceIds.get(ch.source),
        });
      }
      const decided = st.status !== "pending_review" && aiText;
      payload.reviews.push({
        lesson_id: lessonId,
        concept_id: ids.concept(c.slug),
        lang,
        file_status: decided ? st.status : "pending_review",
        reason: machine ? "machine_translated" : "ai_generated",
        queue_id: ids.reviewItem(lessonId, reviewHash(c, lang)),
        note: decided
          ? `Reviewed in the content repository by ${st.reviewedBy} on ${st.reviewedOn}` +
            (c.review[lang]?.notes ? `: ${c.review[lang]!.notes}` : "")
          : null,
        needs_review: aiText,
      });
      for (const text of lessonChunks(c.lesson[lang]!)) {
        payload.chunks.push({
          lesson_id: lessonId,
          lang,
          grade_level: ch.grade,
          subject_code: ch.subject,
          text,
        });
      }
    }
  }
  return payload;
}

/** The same upsert as SQL, for psql, the Supabase SQL editor, CI and PGlite. Safe to re-run. */
export function buildSql(repo: Repo): string {
  return [
    "-- Generated by `pnpm content build`. Do not edit: change the files in content/ instead.",
    "-- Needs the migrations (content_publish). Safe to re-run. Or use `pnpm content publish`.",
    "begin;",
    `select public.content_publish(${lit(JSON.stringify(buildPayload(repo)))}::jsonb);`,
    "commit;",
    "",
  ].join("\n");
}
