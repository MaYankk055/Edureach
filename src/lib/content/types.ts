import type { Locale } from "@/lib/i18n/config";
import type {
  FillBody,
  I18nText,
  LessonBody,
  LessonSource,
  McqBody,
  QuestionType,
  SummaryBody,
} from "./schemas";

export type { I18nText } from "./schemas";

/** Review status shared by lessons, questions and summaries (matches the Postgres check). */
export type ContentStatus = "draft" | "pending_review" | "published" | "rejected";

// ---------------------------------------------------------------------------
// Built packs (public/content/**): what the app downloads and caches
// ---------------------------------------------------------------------------

/** `catalog.json`: the whole curriculum tree, small enough to fetch on first open. */
export interface Catalog {
  /** Changes whenever any built file changes; used to bust caches. */
  version: string;
  sources: Record<string, CatalogSource>;
  subjects: CatalogSubject[];
}

export interface CatalogSource {
  title: string;
  url: string;
  licence: string;
  attribution: string;
}

export interface CatalogSubject {
  key: string; // e.g. "cbse-6-maths"
  id: string;
  board: "CBSE";
  grade: number;
  code: string;
  name: I18nText;
  sort: number;
  chapters: CatalogChapter[];
}

export interface CatalogChapter {
  key: string;
  id: string;
  number: number;
  title: I18nText;
  ncertRef: string | null;
  source: string; // key into Catalog.sources
  /** "Official NCERT chapter" link, where learners can read the full textbook text. */
  officialUrl?: string;
  /** Size in bytes of each published language pack (for the Downloads screen). */
  packBytes: Partial<Record<Locale, number>>;
  concepts: CatalogConcept[];
}

export interface CatalogConcept {
  slug: string;
  id: string;
  title: I18nText;
  estMinutes: number;
  prerequisites: string[];
  /** Languages in which this concept's lesson is reviewed and published. */
  published: Locale[];
}

/** `chapters/<chapterKey>.<lang>.json`: published lessons and questions for one language. */
export interface ChapterPack {
  chapter: string;
  lang: Locale;
  concepts: PackConcept[];
  /** Stored chapter summary, glossary and flashcards (schema v2), when written. */
  summary?: SummaryBody;
}

export interface PackConcept {
  slug: string;
  id: string;
  /** Where the lesson's facts and images come from (schema v2). */
  sources?: LessonSource[];
  /** Review state; only present in local preview packs. */
  status?: "pending_review" | "published" | "rejected";
  lesson: PackLesson;
  questions: PackQuestion[];
}

export interface PackLesson {
  id: string;
  body: LessonBody;
  machineTranslated: boolean;
  reviewedBy: string | null;
  reviewedOn: string | null;
}

/** Tags carried into packs (schema v2); absent on older content. */
interface QuestionMeta {
  level?: 1 | 2 | 3;
  cognitive?: "remember" | "understand" | "apply" | "analyse";
}

export type PackQuestion =
  | ({
      id: string;
      type: "mcq";
      /** true_false: two options, True and False. */
      format?: "mcq" | "true_false";
      difficulty: number;
      check: boolean;
      body: McqBody;
    } & QuestionMeta)
  | ({
      id: string;
      type: "fill";
      /** short: a typed answer to a question without a ___ blank. */
      format?: "fill" | "short";
      difficulty: number;
      check: boolean;
      body: FillBody;
    } & QuestionMeta);

// ---------------------------------------------------------------------------
// Postgres rows (read by the reviewer screen through supabase-js, RLS applies)
// ---------------------------------------------------------------------------

export interface LessonRow {
  id: string;
  concept_id: string;
  lang: Locale;
  status: ContentStatus;
  body: LessonBody;
  est_minutes: number;
  source_id: string;
  origin: "authored" | "ai_generated" | "imported";
  machine_translated: boolean;
  version: number;
}

export interface QuestionRow {
  id: string;
  concept_id: string;
  lang: Locale;
  type: QuestionType;
  body: McqBody | FillBody;
  difficulty: number;
  status: ContentStatus;
}

export interface ConceptRowLite {
  id: string;
  slug: string;
  title_i18n: I18nText;
}

export interface ReviewQueueRow {
  id: string;
  entity_type: "lesson" | "question" | "summary" | "message";
  entity_id: string;
  reason: "ai_generated" | "machine_translated" | "reported";
  state: "open" | "approved" | "rejected" | "edited";
  notes: string | null;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Learner activity stored on the device (Dexie). Synced from Phase 5 (ADR-0010).
// ---------------------------------------------------------------------------

export type AttemptContext = "lesson_check" | "practice" | "quiz" | "placement";

export interface LocalAttempt {
  id: string; // uuidv7, the server idempotency key
  profileId: string;
  questionId: string;
  conceptId: string;
  context: AttemptContext;
  correct: boolean;
  response: unknown;
  timeMs: number | null;
  answeredAt: number; // epoch ms
  /** 0 = waiting to sync, 1 = on the server, 2 = deferred (server lacks the question yet). */
  synced?: 0 | 1 | 2;
}

/** One row per learner per concept: the best lesson-check result so far. */
export interface LessonProgress {
  id: string; // `${profileId}:${conceptSlug}`
  profileId: string;
  conceptSlug: string;
  completedAt: number;
  bestScore: number; // correct answers in the lesson check
  total: number;
}
