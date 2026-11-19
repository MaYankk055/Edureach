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
  /** A row of flat shapes, e.g. for naming and counting shapes (Classes 1–3). */
  z.object({
    kind: z.literal("shapes"),
    items: z
      .array(z.enum(["circle", "square", "triangle", "rectangle", "star"]))
      .min(1)
      .max(10),
  }),
  /** An analogue clock face showing a time (hour 1–12, minute 0–55 in steps of 5). */
  z.object({
    kind: z.literal("clock"),
    hour: z.number().int().min(1).max(12),
    minute: z.number().int().min(0).max(55).multipleOf(5).default(0),
  }),
  /** Indian coins and notes in rupees, drawn as labelled circles (coins) and rectangles (notes). */
  z.object({
    kind: z.literal("money"),
    items: z
      .array(
        z.union([
          z.literal(1),
          z.literal(2),
          z.literal(5),
          z.literal(10),
          z.literal(20),
          z.literal(50),
          z.literal(100),
        ]),
      )
      .min(1)
      .max(10),
  }),
]);
export type Visual = z.infer<typeof VisualSchema>;

/**
 * A machine check for a worked example or a numeric answer: `expr` is evaluated and must equal
 * `equals` (both arithmetic: + - * / ^ ( ) sqrt pi). The build fails if it doesn't (Phase 6).
 */
export const CalcSchema = z.object({ expr: text, equals: text });
export type Calc = z.infer<typeof CalcSchema>;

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
    /** Checks of the arithmetic (maths and science examples). */
    calc: z.array(CalcSchema).max(8).optional(),
    /** Why this example has no calc (e.g. "conceptual, no arithmetic"). */
    no_calc: text.optional(),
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
  /** A displayed formula in LaTeX, rendered with KaTeX (bundled, works offline). */
  z.object({ type: z.literal("math"), tex: text, caption: text.optional() }),
]);
export type Block = z.infer<typeof BlockSchema>;

export const TermSchema = z.object({ term: text, meaning: text });
export type Term = z.infer<typeof TermSchema>;

export const LessonBodySchema = z.object({
  objectives: z.array(text).min(1).max(4),
  blocks: z.array(BlockSchema).min(2).max(16),
  key_terms: z.array(TermSchema).max(8),
  /** Mistakes learners often make, and how to avoid them (schema v2). */
  common_mistakes: z.array(text).max(5).optional(),
  /** An example from everyday life in rural India: farming, markets, monsoon, transport (v2). */
  local_example: text.optional(),
});
export type LessonBody = z.infer<typeof LessonBodySchema>;

// ---------------------------------------------------------------------------
// Question bodies (per language)
// ---------------------------------------------------------------------------

export const McqBodySchema = z.object({
  /** A short passage or case for case-based questions, shown above the stem. */
  context: text.optional(),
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

const fillFields = {
  context: text.optional(),
  answer: text,
  /** Other accepted spellings or forms. */
  accept: z.array(text).max(8).default([]),
  hint: text.optional(),
  explanation: text,
};

/** Fill in the blank. The stem shows the blank as `___`. Answers are matched leniently. */
export const FillBodySchema = z.object({
  stem: text.refine((s) => s.includes("___"), { message: "stem must contain ___ for the blank" }),
  ...fillFields,
});
export type FillBody = z.infer<typeof FillBodySchema>;

/** Short answer: a typed answer to a question without a blank (`format: "short"`). */
export const ShortBodySchema = z.object({ stem: text, ...fillFields });

export const QuestionTypeSchema = z.enum(["mcq", "fill"]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

/**
 * One body per language. The chapter's `primary_lang` (English unless it is a Hindi-language
 * chapter written in Hindi) is required; the others may be added later (Phase 5).
 * A concept is available in a language only when its lesson and every question have that language.
 */
const perLang = <T extends z.ZodType>(body: T) =>
  z.object({ en: body.optional(), hi: body.optional(), gu: body.optional() });

export const CognitiveSchema = z.enum(["remember", "understand", "apply", "analyse"]);

/** Tags shared by every question (required in schema v2). */
const questionTags = {
  /** 1 easy, 2 medium, 3 hard (the numeric `difficulty` drives the learning engine). */
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  cognitive: CognitiveSchema.optional(),
  /** Higher-order or case-based (Classes 9–12 need two per chapter). */
  hots: z.boolean().optional(),
  /** Machine checks for a numeric answer. */
  calc: z.array(CalcSchema).max(4).optional(),
  /** Why a numeric answer has no calc (e.g. "read off the equation: the coefficient of x"). */
  no_calc: text.optional(),
};

/** A question as authored, with one body per language. `check` questions form the lesson check. */
export const SourceQuestionSchema = z.discriminatedUnion("type", [
  z.object({
    id: KeySchema,
    type: z.literal("mcq"),
    /** true_false: a two-option MCQ (True / False), stored as mcq so the database is unchanged. */
    format: z.enum(["mcq", "true_false"]).optional(),
    difficulty: z.number().min(0).max(1),
    check: z.boolean().default(false),
    ...questionTags,
    body: perLang(McqBodySchema),
  }),
  z.object({
    id: KeySchema,
    type: z.literal("fill"),
    format: z.literal("fill").optional(),
    difficulty: z.number().min(0).max(1),
    check: z.boolean().default(false),
    ...questionTags,
    body: perLang(FillBodySchema),
  }),
  /** Short answer: stored as `fill` in packs and Postgres (the stem has no blank). */
  z.object({
    id: KeySchema,
    type: z.literal("short"),
    difficulty: z.number().min(0).max(1),
    check: z.boolean().default(false),
    ...questionTags,
    body: perLang(ShortBodySchema),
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

/** Where a lesson's facts or images come from (schema v2: required on every lesson). */
export const LessonSourceSchema = z.object({
  title: text,
  url: z.string().regex(/^https?:\/\/\S+$/, "must be an http(s) URL"),
  licence: text,
  author: text,
  attribution: text,
  /** "needs_verification" when a fact could not be checked; the item stays in review. */
  status: z.enum(["checked", "needs_verification"]).default("checked"),
});
export type LessonSource = z.infer<typeof LessonSourceSchema>;

export const SourceConceptSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{3,120}$/),
  title: I18nTextSchema,
  est_minutes: z.number().int().min(2).max(30),
  /** Slugs of concepts that should be learnt first (any chapter). */
  prerequisites: z.array(z.string()).default([]),
  lesson: perLang(LessonBodySchema),
  questions: z.array(SourceQuestionSchema).min(3).max(20),
  /** Sources for this concept's facts, examples and images (schema v2). */
  sources: z.array(LessonSourceSchema).max(8).optional(),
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
  /**
   * 1: the original format. 2: the full template (summary, glossary, flashcards, sources,
   * tagged question bank, common mistakes, local example, calc checks); the validator enforces it.
   */
  schema_version: z.union([z.literal(1), z.literal(2)]).default(1),
  /**
   * The language the chapter is written in first. Language subjects are not translated (Phase 5
   * rule): Hindi chapters are written in Hindi, so their primary language is `hi`.
   */
  primary_lang: z.enum(LOCALES).default("en"),
  /** Content version, raised on each substantive edit. */
  version: z.number().int().min(1).default(1),
  /** Link to the official NCERT chapter page, where learners can read the full text. */
  official_url: z
    .string()
    .regex(/^https?:\/\/\S+$/)
    .optional(),
  /** Chapter summary (key points), glossary and 8–10 flashcards, per language (v2). */
  summary: z
    .object({
      en: z.lazy(() => SummaryBodySchema).optional(),
      hi: z.lazy(() => SummaryBodySchema).optional(),
      gu: z.lazy(() => SummaryBodySchema).optional(),
    })
    .optional(),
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

// ---------------------------------------------------------------------------
// Planned curriculum tree (curriculum/curriculum.json, generated from the owner's list)
// ---------------------------------------------------------------------------

export const TreeEntrySchema = z.object({
  class: z.number().int().min(1).max(12),
  stage: z.enum(["foundational", "preparatory", "middle", "secondary", "senior_secondary"]),
  subject: text,
  subject_code: z.string().regex(/^[a-z_]{2,32}$/),
  strand: text.nullable(),
  chapter_order: z.number().int().min(1).max(40),
  chapter_title: text,
  key: KeySchema,
  slug: KeySchema,
  id: z.uuid(),
  board: z.literal("NCERT/CBSE"),
  origin: z.enum(["owner_list", "edureach_language_unit", "edureach_supplementary"]),
  flags: z.array(text),
  content_file: text.nullable(),
});
export type TreeEntry = z.infer<typeof TreeEntrySchema>;
export const TreeFileSchema = z.object({
  board: z.literal("NCERT/CBSE"),
  chapters: z.array(TreeEntrySchema),
});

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
