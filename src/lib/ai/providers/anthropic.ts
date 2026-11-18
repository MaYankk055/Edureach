import Anthropic from "@anthropic-ai/sdk";
import type { LlmProvider, ProviderRequest, ProviderResult } from "../types";

/** Optional provider (ADR-0005, off unless AI_PROVIDER=anthropic). Default model: Claude Opus 5.5. */
export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

/**
 * Claude via the official SDK. Thinking is always on for this model (adaptive); effort is "low"
 * because replies to children are short and latency matters. Server-side refusal fallbacks are
 * on, and a final `refusal` stop reason is treated as a declined request.
 */
export class AnthropicProvider implements LlmProvider {
  readonly name = "anthropic" as const;
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly model: string = DEFAULT_CLAUDE_MODEL,
    client?: Anthropic,
  ) {
    this.client = client ?? new Anthropic({ apiKey });
  }

  async generate(req: ProviderRequest): Promise<ProviderResult> {
    const messages: Anthropic.Beta.BetaMessageParam[] = req.messages.map((m, i) => {
      const isLast = i === req.messages.length - 1;
      if (isLast && req.image && m.role === "user") {
        return {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: req.image.mediaType, data: req.image.base64 },
            },
            { type: "text", text: m.content },
          ],
        };
      }
      return { role: m.role, content: m.content };
    });
    const response = await this.client.beta.messages.create({
      model: this.model,
      max_tokens: Math.max(req.maxTokens, 4000),
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: req.system,
      messages,
    });
    const refused = response.stop_reason === "refusal";
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return {
      text: refused ? "" : text,
      model: response.model,
      tokensIn: response.usage.input_tokens,
      tokensOut: response.usage.output_tokens,
      refused,
    };
  }
}
