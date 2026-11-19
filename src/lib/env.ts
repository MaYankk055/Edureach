import { z } from "zod";

/**
 * Server-side environment, validated once at startup.
 * Every variable has a safe default so the app runs locally with no keys
 * (guest mode + mock AI provider). Real values come from `.env.local` or Vercel.
 */
const serverSchema = z.object({
  AI_PROVIDER: z.enum(["mock", "gemini", "anthropic"]).default("mock"),
  GEMINI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  /**
   * Gemini models to try in order, comma-separated. Unset uses the measured list in
   * providers/gemini.ts. The single-model AI_MODEL_* variables below, if set, are tried after them.
   */
  AI_MODELS_TEXT: z.string().optional(),
  AI_MODELS_VISION: z.string().optional(),
  AI_MODEL_TEXT: z.string().optional(),
  AI_MODEL_VISION: z.string().optional(),
  AI_MODEL_FALLBACK: z.string().optional(),
  AI_DAILY_LIMIT: z.coerce.number().int().min(0).max(1000).default(30),
  /** Where the daily AI allowance is counted: Postgres (default with a service key) or memory (dev). */
  AI_LIMITER: z.enum(["postgres", "memory"]).optional(),
  EMBEDDINGS_PROVIDER: z.enum(["none", "gemini"]).default("none"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  UPSTASH_REDIS_REST_URL: z.url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

/** Parses an env-like object. Throws with a readable message if a value is invalid. */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  // Treat empty strings (common in .env files) as "not set".
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ""));
  const result = serverSchema.safeParse(cleaned);
  if (!result.success) {
    throw new Error(`Invalid environment: ${z.prettifyError(result.error)}`);
  }
  const env = result.data;
  if (env.AI_PROVIDER === "gemini" && !env.GEMINI_API_KEY) {
    throw new Error("Invalid environment: AI_PROVIDER=gemini needs GEMINI_API_KEY");
  }
  if (env.AI_PROVIDER === "anthropic" && !env.ANTHROPIC_API_KEY) {
    throw new Error("Invalid environment: AI_PROVIDER=anthropic needs ANTHROPIC_API_KEY");
  }
  return env;
}
