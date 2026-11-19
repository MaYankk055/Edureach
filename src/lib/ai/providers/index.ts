import type { ServerEnv } from "@/lib/env";
import type { LlmProvider } from "../types";
import { AnthropicProvider, DEFAULT_CLAUDE_MODEL } from "./anthropic";
import { GEMINI_TEXT_MODELS, GEMINI_VISION_MODELS, GeminiProvider } from "./gemini";
import { MockProvider } from "./mock";

/** The provider chosen by AI_PROVIDER (ADR-0005). The env parser already requires the key. */
export function providerFromEnv(env: ServerEnv): LlmProvider {
  switch (env.AI_PROVIDER) {
    case "gemini":
      return new GeminiProvider(
        env.GEMINI_API_KEY!,
        modelList(env.AI_MODELS_TEXT, GEMINI_TEXT_MODELS, env.AI_MODEL_TEXT, env.AI_MODEL_FALLBACK),
        modelList(
          env.AI_MODELS_VISION,
          GEMINI_VISION_MODELS,
          env.AI_MODEL_VISION,
          env.AI_MODEL_FALLBACK,
        ),
      );
    case "anthropic":
      return new AnthropicProvider(
        env.ANTHROPIC_API_KEY!,
        env.AI_MODEL_TEXT?.startsWith("claude-") ? env.AI_MODEL_TEXT : DEFAULT_CLAUDE_MODEL,
      );
    default:
      return new MockProvider();
  }
}

/** The configured list (or the default one), then any single-model settings, without repeats. */
export function modelList(
  list: string | undefined,
  defaults: string[],
  ...extra: (string | undefined)[]
): string[] {
  const main = list
    ?.split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return [
    ...new Set([...(main?.length ? main : defaults), ...extra.filter((m): m is string => !!m)]),
  ];
}

export { AnthropicProvider, GeminiProvider, MockProvider };
