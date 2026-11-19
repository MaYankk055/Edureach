import type { LlmProvider, ProviderRequest, ProviderResult } from "../types";

/**
 * Models tried in order (ADR-0005, free tier). Measured on 2026-11-19 with a new key: the 2.5
 * models answer 404 ("no longer available to new users"), `gemini-flash-latest` was 503 on every
 * try, `gemini-flash-lite-latest` took 9–10 s, and `gemini-3.1-flash-lite` / `gemini-3-flash-preview`
 * answered in 2–5 s. Every model sometimes stalls for 10–30 s or answers 429/503, so one model at a
 * time can't be reliable; see `generate`.
 */
export const GEMINI_TEXT_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
];
export const GEMINI_VISION_MODELS = [
  "gemini-3-flash-preview",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
];

export interface GeminiOptions {
  fetchImpl?: typeof fetch;
  /** Start the next model if the current ones haven't answered after this long. */
  hedgeMs?: number;
  /** Give up on one call after this long. */
  attemptMs?: number;
  /** Give up on the whole request after this long. */
  deadlineMs?: number;
}

/**
 * Google Gemini over its REST API. The key stays on the server. Safety filters block at low
 * probability and above, the strictest setting, because the users are children; our own
 * guardrails run as well.
 */
export class GeminiProvider implements LlmProvider {
  readonly name = "gemini" as const;
  private readonly fetchImpl: typeof fetch;
  private readonly hedgeMs: number;
  private readonly attemptMs: number;
  private readonly deadlineMs: number;

  constructor(
    private readonly apiKey: string,
    private readonly textModels: string[] = GEMINI_TEXT_MODELS,
    private readonly visionModels: string[] = GEMINI_VISION_MODELS,
    opts: GeminiOptions = {},
  ) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.hedgeMs = opts.hedgeMs ?? 3_500;
    this.attemptMs = opts.attemptMs ?? 20_000;
    this.deadlineMs = opts.deadlineMs ?? 28_000;
  }

  /**
   * Hedged requests: start the first model; if it hasn't answered after `hedgeMs` (twice that for
   * long JSON answers), start the next one as well, and take whichever answers first. A busy,
   * rate-limited, retired or empty answer starts the next model at once. Each model gets a second
   * turn after the list runs out. Bad requests and key problems (400/401/403) stop at once.
   */
  generate(req: ProviderRequest): Promise<ProviderResult> {
    const chain = [...new Set(req.image ? this.visionModels : this.textModels)];
    const queue = [...chain, ...chain];
    const hedge = req.json ? this.hedgeMs * 2 : this.hedgeMs;
    const losers = new AbortController();

    return new Promise<ProviderResult>((resolve, reject) => {
      let running = 0;
      let done = false;
      let lastError: unknown = new GeminiBusy("no model");
      let timer: ReturnType<typeof setTimeout> | undefined;

      const finish = (r: ProviderResult | null, e?: unknown) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearTimeout(deadline);
        losers.abort();
        if (r) resolve(r);
        else reject(e);
      };
      const deadline = setTimeout(() => finish(null, lastError), this.deadlineMs);

      const launch = () => {
        clearTimeout(timer);
        if (done) return;
        const model = queue.shift();
        if (!model) {
          if (running === 0) finish(null, lastError);
          return;
        }
        running++;
        this.once(model, req, losers.signal).then(
          (r) => finish(r),
          (e) => {
            running--;
            lastError = e;
            if (!(e instanceof GeminiBusy)) return finish(null, e);
            // Next model now; a model's second turn after a short pause (it was just busy).
            clearTimeout(timer);
            timer = setTimeout(launch, queue.length < chain.length ? 600 : 0);
          },
        );
        timer = setTimeout(launch, hedge);
      };
      launch();
    });
  }

  private async once(
    model: string,
    req: ProviderRequest,
    losers: AbortSignal,
  ): Promise<ProviderResult> {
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
    // Gemini 3 models think by default, and thinking tokens count against maxOutputTokens, which
    // cut answers short. Minimal thinking keeps replies fast and whole.
    const thinks = /^gemini-[3-9]/.test(model);

    let res: Response;
    try {
      res = await this.fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
          signal: AbortSignal.any([losers, AbortSignal.timeout(this.attemptMs)]),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: req.system }] },
            contents,
            safetySettings: safety,
            generationConfig: {
              maxOutputTokens: req.maxTokens,
              temperature: 0.4,
              ...(thinks ? { thinkingConfig: { thinkingLevel: "minimal" } } : {}),
              ...(req.json ? { responseMimeType: "application/json" } : {}),
            },
          }),
        },
      );
    } catch (e) {
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError"))
        throw new GeminiBusy(`${model} timeout`);
      throw new GeminiBusy(`${model} network`);
    }
    // 404: the model was retired or isn't offered to this key; another one may be.
    if (res.status === 404 || res.status === 429 || res.status >= 500)
      throw new GeminiBusy(`${model} ${res.status}`);
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = (await res.json()) as {
      promptFeedback?: { blockReason?: string };
      candidates?: {
        finishReason?: string;
        content?: { parts?: { text?: string; thought?: boolean }[] };
      }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const cand = data.candidates?.[0];
    const refused =
      !!data.promptFeedback?.blockReason ||
      ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"].includes(cand?.finishReason ?? "");
    const text = (cand?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("");
    // An empty or cut-off answer is worth another model's try, not a broken reply.
    if (!refused && (!text.trim() || (req.json && cand?.finishReason === "MAX_TOKENS")))
      throw new GeminiBusy(`${model} empty (${cand?.finishReason ?? "none"})`);
    return {
      text: refused ? "" : text,
      model,
      tokensIn: data.usageMetadata?.promptTokenCount ?? null,
      tokensOut: data.usageMetadata?.candidatesTokenCount ?? null,
      refused,
    };
  }
}

export class GeminiBusy extends Error {
  constructor(status: string) {
    super(`Gemini busy (${status})`);
  }
}
