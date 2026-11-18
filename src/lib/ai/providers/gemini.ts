import type { LlmProvider, ProviderRequest, ProviderResult } from "../types";

/**
 * Google Gemini over its REST API (ADR-0005: free tier by default). The key stays on the server.
 * Safety filters are set to block at low probability and above, the strictest setting, because
 * the users are children; our own guardrails run as well.
 */
export class GeminiProvider implements LlmProvider {
  readonly name = "gemini" as const;

  constructor(
    private readonly apiKey: string,
    private readonly textModel: string,
    private readonly visionModel: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((r) => setTimeout(r, ms)),
    private readonly timeoutMs: number = 15_000,
    private readonly fallbackModel: string | null = null,
  ) {}

  /**
   * Busy or rate-limited answers (429, 5xx, timeouts) are common on the free tier and usually
   * brief: try each model twice with a short pause, then the other model (both read text and
   * images). Each call is capped at 20 s so a child is never left waiting for minutes.
   */
  async generate(req: ProviderRequest): Promise<ProviderResult> {
    const first = req.image ? this.visionModel : this.textModel;
    const second = req.image ? this.textModel : this.visionModel;
    const models = [
      ...new Set([first, second, this.fallbackModel].filter((m): m is string => !!m)),
    ];
    let lastError: unknown;
    for (const [i, model] of models.entries()) {
      // The first model gets a second try after a short pause; the others one try each.
      for (let attempt = 0; attempt < (i === 0 ? 2 : 1); attempt++) {
        try {
          return await this.once(model, req);
        } catch (e) {
          lastError = e;
          if (!(e instanceof GeminiBusy)) throw e;
          if (i === 0 && attempt === 0) await this.sleep(500);
        }
      }
    }
    throw lastError;
  }

  private async once(model: string, req: ProviderRequest): Promise<ProviderResult> {
    const contents = req.messages.map((m, i) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [
        ...(req.image && i === req.messages.length - 1
          ? [{ inlineData: { mimeType: req.image.mediaType, data: req.image.base64 } }]
          : []),
        { text: m.content },
      ],
    }));
    const safety = [
      "HARM_CATEGORY_HARASSMENT",
      "HARM_CATEGORY_HATE_SPEECH",
      "HARM_CATEGORY_SEXUALLY_EXPLICIT",
      "HARM_CATEGORY_DANGEROUS_CONTENT",
    ].map((category) => ({ category, threshold: "BLOCK_LOW_AND_ABOVE" }));

    let res: Response;
    try {
      res = await this.fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
          signal: AbortSignal.timeout(this.timeoutMs),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: req.system }] },
            contents,
            safetySettings: safety,
            generationConfig: {
              maxOutputTokens: req.maxTokens,
              temperature: 0.4,
              ...(req.json ? { responseMimeType: "application/json" } : {}),
            },
          }),
        },
      );
    } catch (e) {
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError"))
        throw new GeminiBusy("timeout");
      throw e;
    }
    if (res.status === 429 || res.status >= 500) throw new GeminiBusy(String(res.status));
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = (await res.json()) as {
      promptFeedback?: { blockReason?: string };
      candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const cand = data.candidates?.[0];
    const refused =
      !!data.promptFeedback?.blockReason ||
      ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"].includes(cand?.finishReason ?? "");
    return {
      text: refused ? "" : (cand?.content?.parts ?? []).map((p) => p.text ?? "").join(""),
      model,
      tokensIn: data.usageMetadata?.promptTokenCount ?? null,
      tokensOut: data.usageMetadata?.candidatesTokenCount ?? null,
      refused,
    };
  }
}

class GeminiBusy extends Error {
  constructor(status: string) {
    super(`Gemini busy (${status})`);
  }
}
