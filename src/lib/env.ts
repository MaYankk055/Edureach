import { z } from "zod";

/**
 * Environment validation.
 *
 * - `publicSchema` is safe to expose to the browser (NEXT_PUBLIC_*).
 * - `serverSchema` holds secrets and must only be read in server code.
 *
 * Services that are not configured yet stay optional so the app can run
 * locally with mocks. `AI_PROVIDER=mock` avoids any paid API calls.
 */
export const publicSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_DEFAULT_LOCALE: z.enum(["en", "hi", "gu"]).default("en"),
  NEXT_PUBLIC_SENTRY_DSN: z.string().optional(),
});

export const serverSchema = publicSchema.extend({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  DATABASE_URL: z.string().min(1).optional(),
  // Default real provider is Gemini (free tier). Claude stays available behind the same adapter.
  AI_PROVIDER: z.enum(["mock", "gemini", "anthropic"]).default("mock"),
  GEMINI_API_KEY: z.string().min(1).optional(),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  // Model ids are config, not code: re-check names against the provider docs in Phase 4.
  AI_MODEL_TEXT: z.string().default("gemini-flash-lite-latest"),
  AI_MODEL_VISION: z.string().default("gemini-flash-latest"),
  AI_DAILY_LIMIT: z.coerce.number().int().positive().default(30),
  EMBEDDINGS_PROVIDER: z.enum(["none", "gemini"]).default("none"),
  EMBEDDINGS_MODEL: z.string().default("gemini-embedding-001"),
  UPSTASH_REDIS_REST_URL: z.url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

/** Parse and cross-check server env. Throws with a readable message on misconfiguration. */
export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const env = serverSchema.parse(raw);
  if (env.AI_PROVIDER === "anthropic" && !env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is required when AI_PROVIDER=anthropic");
  }
  if (
    (env.AI_PROVIDER === "gemini" || env.EMBEDDINGS_PROVIDER === "gemini") &&
    !env.GEMINI_API_KEY
  ) {
    throw new Error("GEMINI_API_KEY is required when the gemini provider is selected");
  }
  return env;
}
