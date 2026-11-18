import type { ServerEnv } from "@/lib/env";
import type { LlmProvider } from "../types";
import { AnthropicProvider, DEFAULT_CLAUDE_MODEL } from "./anthropic";
import { GeminiProvider } from "./gemini";
import { MockProvider } from "./mock";

/** The provider chosen by AI_PROVIDER (ADR-0005). The env parser already requires the key. */
export function providerFromEnv(env: ServerEnv): LlmProvider {
  switch (env.AI_PROVIDER) {
    case "gemini":
      return new GeminiProvider(
        env.GEMINI_API_KEY!,
        env.AI_MODEL_TEXT,
        env.AI_MODEL_VISION,
        fetch,
        undefined,
        15_000,
        env.AI_MODEL_FALLBACK,
      );
    case "anthropic":
      return new AnthropicProvider(
        env.ANTHROPIC_API_KEY!,
        env.AI_MODEL_TEXT.startsWith("claude-") ? env.AI_MODEL_TEXT : DEFAULT_CLAUDE_MODEL,
      );
    default:
      return new MockProvider();
  }
}

export { AnthropicProvider, GeminiProvider, MockProvider };
