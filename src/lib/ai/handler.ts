import { z } from "zod";
import { uuidv7 } from "@/lib/ids";
import { FillBodySchema, McqBodySchema, SummaryBodySchema } from "@/lib/content/schemas";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { plainMath, plainMathDeep } from "./math-text";
import { redactPII, safeReply, screenInput, screenOutput, type BlockCategory } from "./guardrails";
import type { Usage, UsageLimiter } from "./limits";
import { systemPrompt, wrapLearner } from "./prompts";
import { AI_TOOLS, type AiTool, type ChatTurn, type Citation, type LlmProvider } from "./types";

// ---------------------------------------------------------------------------
// Request
// ---------------------------------------------------------------------------

/** Longest question a learner can send. */
export const MAX_TEXT = 2000;
/** Earlier turns may be longer (AI answers run to ~900 tokens); they are cut to MAX_TEXT. */
const MAX_HISTORY_TEXT = 20_000;
const MAX_IMAGE_BASE64 = 1_500_000; // about 1.1 MB of JPEG

export const AiRequestSchema = z.object({
  tool: z.enum(AI_TOOLS),
  profileId: z.uuid(),
  chatId: z.uuid().nullish(),
  lang: z.enum(LOCALES),
  /** Last few turns, oldest first; the last one is the learner's new message. */
  messages: z
    .array(
      z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(MAX_HISTORY_TEXT) }),
    )
    .min(1)
    .max(12)
    .refine((m) => m[m.length - 1].role === "user", {
      message: "last message must be the learner's",
    })
    .refine((m) => m[m.length - 1].content.length <= MAX_TEXT, {
      message: "question too long",
    })
    // Earlier turns are context only: a long saved answer is shortened, never a reason to
    // reject the learner's next question (that used to break every follow-up in the chat).
    .transform((m) =>
      m.map((x, i) => (i === m.length - 1 ? x : { ...x, content: x.content.slice(0, MAX_TEXT) })),
    ),
  /** Homework: the learner explicitly asked for the final answer. */
  answerWanted: z.boolean().default(false),
  image: z
    .object({
      mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
      base64: z
        .string()
        .max(MAX_IMAGE_BASE64)
        .regex(/^[A-Za-z0-9+/=]+$/),
    })
    .nullish(),
});
export type AiRequest = z.infer<typeof AiRequestSchema>;

// ---------------------------------------------------------------------------
// Dependencies (injected so every rule can be tested with mocks)
// ---------------------------------------------------------------------------

export interface LearnerContext {
  profileId: string;
  grade: number;
}

export interface AuthCheck {
  /** Resolves the learner if the token's account owns the profile and consent is granted. */
  learner(
    token: string | null,
    profileId: string,
  ): Promise<
    { ok: true; learner: LearnerContext } | { ok: false; status: 401 | 403; error: string }
  >;
}

export interface ChatStore {
  /** Saves the (already redacted) exchange; returns ids. */
  save(input: {
    profileId: string;
    chatId: string | null;
    tool: AiTool;
    question: string;
    answer: string;
    citations: Citation[];
    model: string;
    tokensIn: number | null;
    tokensOut: number | null;
  }): Promise<{ chatId: string; messageId: string }>;
}

export interface Retriever {
  search(query: string, lang: Locale, grade: number): Promise<Citation[]>;
}

export interface AiDeps {
  auth: AuthCheck;
  limiter: UsageLimiter;
  provider: LlmProvider;
  retriever: Retriever;
  store: ChatStore;
  dailyLimit: number;
  /** Called when the exchange could not be stored (the answer is still returned). */
  onSaveError?: (e: unknown) => void;
}

// ---------------------------------------------------------------------------
// Response
// ---------------------------------------------------------------------------

export const QuizSchema = z.object({
  questions: z
    .array(
      z.discriminatedUnion("type", [
        McqBodySchema.extend({ type: z.literal("mcq") }),
        FillBodySchema.extend({ type: z.literal("fill") }),
      ]),
    )
    .min(1)
    .max(10),
});

export type AiResponse =
  | {
      status: 200;
      body: {
        kind: "answer";
        text: string;
        data?: unknown;
        citations: Citation[];
        chatId: string;
        messageId: string;
        usage: Usage;
      };
    }
  | { status: 200; body: { kind: "refusal"; category: BlockCategory | "provider"; text: string } }
  | {
      status: 400 | 401 | 403 | 429 | 502 | 503;
      body: { kind: "error"; error: string; usage?: Usage };
    };

const MAX_TOKENS: Record<AiTool, number> = {
  tutor: 600,
  homework: 900,
  quiz: 1500,
  summary: 1500,
  photo: 900,
};

/**
 * One AI request, end to end: validate → authorise → screen input → take from the daily
 * allowance → redact → retrieve lesson passages → call the model → screen output → validate
 * structured output → store the redacted exchange.
 * Refusals by our screens are free (they don't use the allowance) and never reach the model.
 */
export async function handleAi(
  raw: unknown,
  token: string | null,
  deps: AiDeps,
): Promise<AiResponse> {
  const parsed = AiRequestSchema.safeParse(raw);
  if (!parsed.success) return { status: 400, body: { kind: "error", error: "invalid request" } };
  const req = parsed.data;
  if (req.tool === "photo" && !req.image)
    return { status: 400, body: { kind: "error", error: "photo missing" } };

  const auth = await deps.auth.learner(token, req.profileId);
  if (!auth.ok) return { status: auth.status, body: { kind: "error", error: auth.error } };
  const { learner } = auth;

  const latest = req.messages[req.messages.length - 1].content;
  const screen = screenInput(latest);
  if (!screen.ok) {
    return {
      status: 200,
      body: {
        kind: "refusal",
        category: screen.category!,
        text: safeReply(screen.category!, req.lang),
      },
    };
  }

  let usage: Usage;
  try {
    usage = await deps.limiter.take(learner.profileId, deps.dailyLimit);
  } catch {
    // Fail closed: without a working limit we don't call the model.
    return { status: 503, body: { kind: "error", error: "AI is unavailable right now" } };
  }
  if (!usage.allowed)
    return { status: 429, body: { kind: "error", error: "daily limit reached", usage } };

  const turns: ChatTurn[] = req.messages.map((m) => ({
    role: m.role,
    content: m.role === "user" ? wrapLearner(redactPII(m.content)) : redactPII(m.content),
  }));
  if (req.tool === "homework") {
    turns[turns.length - 1].content += `\nANSWER_WANTED: ${req.answerWanted ? "yes" : "no"}`;
  }
  const question = redactPII(latest);

  const sources = await deps.retriever.search(question, req.lang, learner.grade).catch(() => []);
  const system = systemPrompt({ tool: req.tool, lang: req.lang, grade: learner.grade, sources });
  const structured = req.tool === "quiz" || req.tool === "summary";

  let result;
  try {
    result = await deps.provider.generate({
      system,
      messages: turns,
      image: req.image ?? undefined,
      json: structured,
      maxTokens: MAX_TOKENS[req.tool],
      tool: req.tool,
      lang: req.lang,
    });
  } catch {
    return { status: 502, body: { kind: "error", error: "the AI service did not answer", usage } };
  }
  if (result.refused) {
    return {
      status: 200,
      body: { kind: "refusal", category: "provider", text: safeReply("violence", req.lang) },
    };
  }
  const out = screenOutput(result.text);
  if (!out.ok) {
    return {
      status: 200,
      body: { kind: "refusal", category: out.category!, text: safeReply(out.category!, req.lang) },
    };
  }

  let data: unknown;
  if (structured) {
    try {
      const json = JSON.parse(result.text.replace(/^```(json)?\s*|\s*```$/g, ""));
      const check = (req.tool === "quiz" ? QuizSchema : SummaryBodySchema).safeParse(json);
      if (!check.success) throw new Error("schema");
      data = plainMathDeep(check.data);
    } catch {
      return {
        status: 502,
        body: { kind: "error", error: "the AI answer was not usable; try again", usage },
      };
    }
  }

  const answer = plainMath(redactPII(result.text));
  const usedSources = sources.filter((s) => structured || answer.includes(`[${s.n}]`));
  // Saving the history must never cost the learner a good answer: if it fails, answer anyway
  // with fresh ids (a later request with an unknown chatId simply starts a new chat).
  const saved = await deps.store
    .save({
      profileId: learner.profileId,
      chatId: req.chatId ?? null,
      tool: req.tool,
      question,
      answer: structured ? JSON.stringify(data) : answer,
      citations: usedSources,
      model: result.model,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
    })
    .catch((e: unknown) => {
      deps.onSaveError?.(e);
      return { chatId: req.chatId ?? uuidv7(), messageId: uuidv7() };
    });
  return {
    status: 200,
    body: {
      kind: "answer",
      text: structured ? "" : answer,
      data,
      citations: usedSources,
      ...saved,
      usage,
    },
  };
}
