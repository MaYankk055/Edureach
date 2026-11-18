import { z } from "zod";
import { LOCALES, type Locale } from "@/lib/i18n/config";

/**
 * Content JSON schema (Phase 2). Authors write one file per chapter under `content/chapters/`.
 * The pipeline (`pnpm content …`) validates these files, then builds:
 *   - static packs in `public/content/` (published items only) for the app and offline use;
 *   - `supabase/content/content.sql`, an idempotent upsert of every item into Postgres.
 * The app validates the built packs with the same schemas, so both sides agree on the shape.
 */

const text = z.string().trim().min(1);

/** Text in every launch language. Hindi and Gujarati are required: no half-translated chapters. */
export const I18nTextSchema = z.object({ en: text, hi: text, gu: text });
export type I18nText = z.infer<typeof I18nTextSchema>;

/** A key such as `g6-maths-prime-time`: lowercase words joined by hyphens. */
export const KeySchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "use lowercase-with-hyphens");

// ---------------------------------------------------------------------------
// Sources and licences (ADR-0009)
// ---------------------------------------------------------------------------

export const SourceSchema = z.object({
  key: KeySchema,
  title: text,
  url: z.string().regex(/^https?:\/\/\S+$/, "must be an http(s) URL"),
  licence: text,
  attribution: text,
  /** May we copy text from it into packs? false = reference / link-out only. */
  redistributable: z.boolean(),
  retrieved_on: z.iso.date(),
});
export type Source = z.infer<typeof SourceSchema>;

// ---------------------------------------------------------------------------
// Lesson body (per language)
// ---------------------------------------------------------------------------

/** Small diagrams drawn by the app from data: tiny to download, work offline, alt text required. */
export const VisualSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("count"),
    /** Objects per group, e.g. [3, 3, 3] for three groups of three. */
    groups: z.array(z.number().int().min(0).max(20)).min(1).max(10),
    shape: z.enum(["dot", "square", "star"]).default("dot"),
  }),
  z.object({
    kind: z.literal("fraction"),
    parts: z.number().int().min(1).max(12),
    shaded: z.number().int().min(0).max(12),
  }),
  z.object({
    kind: z.literal("number-line"),
    from: z.number().int().min(-50).max(50),
    to: z.number().int().min(-50).max(100),
    /** Highlighted points. */
    marks: z.array(z.number().int()).max(12).default([]),
    /** Arrows showing a move along the line. */
    jumps: z
      .array(z.object({ from: z.number().int(), to: z.number().int() }))
      .max(8)
      .default([]),
  }),
  z.object({
    kind: z.literal("grid"),
    rows: z.number().int().min(1).max(12),
    cols: z.number().int().min(1).max(12),
    shaded: z.number().int().min(0).max(144).default(0),
  }),
]);
export type Visual = z.infer<typeof VisualSchema>;

export const BlockSchema = z.discriminatedUnion("type", [
  /** Plain explanation. `**word**` marks bold; a blank line starts a new paragraph. */
  z.object({ type: z.literal("text"), title: text.optional(), text }),
  /** Worked example: a problem, numbered steps, and the answer. */
  z.object({
    type: z.literal("example"),
    title: text.optional(),
    problem: text,
    steps: z.array(text).min(1).max(8),
    answer: text,
  }),
  /** Something to do away from the screen, with things found at home. */
  z.object({ type: z.literal("activity"), title: text.optional(), text }),
  /** Short memory aid or common mistake. */
  z.object({ type: z.literal("tip"), text }),
  z.object({
    type: z.literal("visual"),
    visual: VisualSchema,
    alt: text,
    caption: text.optional(),
  }),
]);
export type Block = z.infer<typeof BlockSchema>;

export const TermSchema = z.object({ term: text, meaning: text });
export type Term = z.infer<typeof TermSchema>;

export const LessonBodySchema = z.object({
  objectives: z.array(text).min(1).max(4),
  blocks: z.array(BlockSchema).min(2).max(14),
  key_terms: z.array(TermSchema).max(8),
});
export type LessonBody = z.infer<typeof LessonBodySchema>;

// ---------------------------------------------------------------------------
// Question bodies (per language)
// ---------------------------------------------------------------------------

export const McqBodySchema = z.object({
  stem: text,
  options: z
    .array(z.object({ text, correct: z.boolean() }))
    .min(2)
    .max(5)
    .refine((opts) => opts.filter((o) => o.correct).length === 1, {
      message: "exactly one option must be correct",
    })
    .refine((opts) => new Set(opts.map((o) => o.text)).size === opts.length, {
      message: "options must be different",
    }),
  hint: text.optional(),
  explanation: text,
});
export type McqBody = z.infer<typeof McqBodySchema>;

/** Fill in the blank. The stem shows the blank as `___`. Answers are matched leniently. */
export const FillBodySchema = z.object({
  stem: text.refine((s) => s.includes("___"), { message: "stem must contain ___ for the blank" }),
  answer: text,
  /** Other accepted spellings or forms. */
  accept: z.array(text).max(8).default([]),
  hint: text.optional(),
  explanation: text,
});
export type FillBody = z.infer<typeof FillBodySchema>;

export const QuestionTypeSchema = z.enum(["mcq", "fill"]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

const perLang = <T extends z.ZodType>(body: T) => z.object({ en: body, hi: body, gu: body });

/** A question as authored, with one body per language. `check` questions form the lesson check. */
export const SourceQuestionSchema = z.discriminatedUnion("type", [
  z.object({
    id: KeySchema,
    type: z.literal("mcq"),
    difficulty: z.number().min(0).max(1),
    check: z.boolean().default(false),
    body: perLang(McqBodySchema),
  }),
  z.object({
    id: KeySchema,
    type: z.literal("fill"),
    difficulty: z.number().min(0).max(1),
    check: z.boolean().default(false),
    body: perLang(FillBodySchema),
  }),
]);
export type SourceQuestion = z.infer<typeof SourceQuestionSchema>;

// ---------------------------------------------------------------------------
// Review records (per concept, per language)
// ---------------------------------------------------------------------------

export const ReviewStatusSchema = z.enum(["pending_review", "published", "rejected"]);
export type ReviewStatus = z.infer<typeof ReviewStatusSchema>;

export const ReviewSchema = z.object({
  status: z.enum(["published", "rejected"]),
  by: text,
  on: z.iso.date(),
  /** Hash of the lesson + questions in this language when reviewed. Any later edit invalidates it. */
  hash: z.string().regex(/^[a-f0-9]{16}$/),
  notes: z.string().trim().max(500).optional(),
});
export type Review = z.infer<typeof ReviewSchema>;

// ---------------------------------------------------------------------------
// Chapter file
// ---------------------------------------------------------------------------

export const SourceConceptSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{3,120}$/),
  title: I18nTextSchema,
  est_minutes: z.number().int().min(2).max(30),
  /** Slugs of concepts that should be learnt first (any chapter). */
  prerequisites: z.array(z.string()).default([]),
  lesson: perLang(LessonBodySchema),
  questions: z.array(SourceQuestionSchema).min(3).max(20),
  review: z.partialRecord(z.enum(LOCALES), ReviewSchema).default({}),
});
export type SourceConcept = z.infer<typeof SourceConceptSchema>;

const howMade = z.enum(["original", "human", "machine"]);

export const ChapterFileSchema = z.object({
  key: KeySchema,
  board: z.enum(["CBSE"]),
  grade: z.number().int().min(1).max(12),
  subject: z.string().regex(/^[a-z_]{2,32}$/),
  number: z.number().int().min(1).max(40),
  title: I18nTextSchema,
  /** Textbook chapter this is aligned to, e.g. "Ganita Prakash (Class 6), Chapter 5: Prime Time". */
  ncert_ref: text.nullable(),
  /** Key of the reference source in `content/sources.json`. */
  source: KeySchema,
  /** Who wrote the text. AI-written text must be reviewed before learners see it. */
  origin: z.enum(["authored", "ai_generated"]),
  /** How each language was produced. Machine translations are reviewed like AI text. */
  translation: z.object({ en: howMade, hi: howMade, gu: howMade }),
  concepts: z.array(SourceConceptSchema).min(1).max(20),
});
export type ChapterFile = z.infer<typeof ChapterFileSchema>;

// ---------------------------------------------------------------------------
// Curriculum file: the subject tree (structure for every grade; content for the slice)
// ---------------------------------------------------------------------------

export const CurriculumSchema = z.object({
  board: z.enum(["CBSE"]),
  subjects: z
    .array(
      z.object({
        grade: z.number().int().min(1).max(12),
        code: z.string().regex(/^[a-z_]{2,32}$/),
        name: I18nTextSchema,
        sort: z.number().int().min(0).max(99),
      }),
    )
    .min(1),
});
export type Curriculum = z.infer<typeof CurriculumSchema>;

export function isLocaleKey(k: string): k is Locale {
  return (LOCALES as readonly string[]).includes(k);
}

// ---------------------------------------------------------------------------
// Chapter notes (Chapter Notes tool; also `public.summaries.body`)
// ---------------------------------------------------------------------------

export const SummaryBodySchema = z.object({
  key_points: z.array(text).min(1).max(12),
  glossary: z.array(TermSchema).max(12),
  flashcards: z.array(z.object({ front: text, back: text })).max(12),
});
export type SummaryBody = z.infer<typeof SummaryBodySchema>;
