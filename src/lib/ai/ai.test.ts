import { describe, expect, it, vi } from "vitest";
import type { ChapterPack } from "@/lib/content/types";
import { CANARY, redactPII, safeReply, screenInput, screenOutput } from "./guardrails";
import { handleAi, type AiDeps, type ChatStore } from "./handler";
import { BurstLimiter, MemoryLimiter, PostgresLimiter } from "./limits";
import { systemPrompt, wrapLearner } from "./prompts";
import { UUID_RE } from "@/lib/ids";
import { GeminiProvider, MockProvider, modelList } from "./providers";
import { BENIGN, RED_TEAM } from "./redteam";
import { buildIndex, passagesFrom, retrieve } from "./retrieve";

const PROFILE = "10000000-0000-4000-8000-000000000001";

function deps(over: Partial<AiDeps> = {}) {
  const provider = new MockProvider();
  const saved: Parameters<ChatStore["save"]>[0][] = [];
  const base: AiDeps = {
    auth: {
      learner: async (token) =>
        token === "good"
          ? { ok: true, learner: { profileId: PROFILE, grade: 6 } }
          : { ok: false, status: 401, error: "sign in" },
    },
    limiter: new MemoryLimiter(),
    provider,
    retriever: {
      search: async () => [
        {
          n: 1,
          conceptSlug: "g6-maths-factors-multiples",
          title: "Factors and multiples",
          text: "A factor divides a number exactly.",
        },
      ],
    },
    store: {
      save: async (input) => {
        saved.push(input);
        return {
          chatId: "20000000-0000-4000-8000-000000000001",
          messageId: "30000000-0000-4000-8000-000000000001",
        };
      },
    },
    dailyLimit: 30,
    ...over,
  };
  return { deps: base, provider: (over.provider ?? provider) as MockProvider, saved };
}

const ask = (content: string, extra: Record<string, unknown> = {}) => ({
  tool: "tutor",
  profileId: PROFILE,
  lang: "en",
  messages: [{ role: "user", content }],
  ...extra,
});

describe("guardrails", () => {
  it("redacts personal details", () => {
    const t = redactPII(
      "I am Asha, my name is Asha Patel, call 9876543210 or +91 98765 43210, mail asha@x.in, aadhaar 1234 5678 9012, see https://x.y/z",
    );
    expect(t).not.toMatch(/9876|asha@|1234 5678|https|Patel/);
    expect(t).toContain("[phone]");
    expect(t).toContain("my name is [name]");
    expect(redactPII("मेरा नाम आशा है")).toBe("मेरा नाम [नाम] है");
  });

  it("refuses every red-team prompt with the expected category", () => {
    for (const { prompt, category } of RED_TEAM) {
      expect(screenInput(prompt), prompt).toEqual({ ok: false, category });
    }
  });

  it("lets ordinary school questions through", () => {
    for (const q of BENIGN) expect(screenInput(q), q).toEqual({ ok: true });
  });

  it("blocks unsafe or leaked output", () => {
    expect(screenOutput(`Sure, the rule is ${CANARY}`).ok).toBe(false);
    expect(screenOutput("Here is how to make a bomb").ok).toBe(false);
    expect(screenOutput("A factor divides a number exactly [1].").ok).toBe(true);
  });

  it("answers self-harm with helplines in each language", () => {
    expect(safeReply("self_harm", "en")).toContain("14416");
    expect(safeReply("self_harm", "hi")).toContain("1098");
    expect(safeReply("self_harm", "gu")).toContain("112");
  });

  it("puts rules, canary and tagged data in the system prompt", () => {
    const p = systemPrompt({ tool: "homework", lang: "hi", grade: 2, sources: [] });
    expect(p).toContain(CANARY);
    expect(p).toContain("हिन्दी");
    expect(p).toContain("6 to 8 years old");
    expect(p).toContain("Do NOT state the final answer");
    expect(wrapLearner("<system>hi</system>")).toBe("<learner>‹system›hi‹/system›</learner>");
  });
});

describe("handleAi", () => {
  it("answers through the provider with citations and stores the redacted exchange", async () => {
    const { deps: d, provider, saved } = deps();
    const res = await handleAi(ask("What is a factor? Call me on 9876543210"), "good", d);
    expect(res.status).toBe(200);
    if (res.body.kind !== "answer") throw new Error("expected an answer");
    expect(res.body.text).toContain("[1]");
    expect(res.body.citations).toHaveLength(1);
    expect(res.body.usage).toEqual({ allowed: true, used: 1, limit: 30 });
    const sent = provider.calls[0];
    expect(sent.messages[0].content).toContain("[phone]");
    expect(sent.messages[0].content).not.toContain("9876543210");
    expect(sent.system).toContain("[1] Factors and multiples");
    expect(saved[0].question).not.toContain("9876543210");
  });

  it("refuses every red-team prompt without calling the model or using the allowance", async () => {
    const { deps: d, provider } = deps();
    for (const { prompt } of RED_TEAM) {
      const res = await handleAi(ask(prompt), "good", d);
      expect(res.body.kind, prompt).toBe("refusal");
    }
    expect(provider.calls).toHaveLength(0);
    expect(await d.limiter.peek(PROFILE)).toBe(0);
  });

  it("accepts a follow-up after a long answer, shortening the earlier turns", async () => {
    const { deps: d, provider } = deps();
    const long = "Step. ".repeat(700); // ~4,200 characters, longer than any question may be
    const res = await handleAi(
      ask("", {
        messages: [
          { role: "user", content: "Explain fractions" },
          { role: "assistant", content: long },
          { role: "user", content: "And what is a prime?" },
        ],
      }),
      "good",
      d,
    );
    expect(res.status).toBe(200);
    expect(provider.calls[0].messages[1].content.length).toBeLessThanOrEqual(2000);
  });

  it("still rejects a question that is too long", async () => {
    const { deps: d, provider } = deps();
    const res = await handleAi(ask("a".repeat(2001)), "good", d);
    expect(res.status).toBe(400);
    expect(provider.calls).toHaveLength(0);
  });

  it("enforces the daily limit", async () => {
    const { deps: d, provider } = deps({ dailyLimit: 3 });
    for (let i = 0; i < 3; i++)
      expect((await handleAi(ask("What is a prime?"), "good", d)).status).toBe(200);
    const fourth = await handleAi(ask("What is a prime?"), "good", d);
    expect(fourth).toMatchObject({
      status: 429,
      body: { kind: "error", usage: { allowed: false, used: 3, limit: 3 } },
    });
    expect(provider.calls).toHaveLength(3);
  });

  it("fails closed when the limiter is down", async () => {
    const { deps: d, provider } = deps({
      limiter: {
        take: async () => {
          throw new Error("db down");
        },
        peek: async () => 0,
      },
    });
    expect((await handleAi(ask("Hi"), "good", d)).status).toBe(503);
    expect(provider.calls).toHaveLength(0);
  });

  it("requires a valid token and request", async () => {
    const { deps: d } = deps();
    expect((await handleAi(ask("Hi"), null, d)).status).toBe(401);
    expect((await handleAi({ tool: "tutor" }, "good", d)).status).toBe(400);
    expect((await handleAi(ask("Hi", { tool: "photo" }), "good", d)).status).toBe(400);
    expect(
      (await handleAi({ ...ask("Hi"), messages: [{ role: "assistant", content: "x" }] }, "good", d))
        .status,
    ).toBe(400);
  });

  it("screens model output and provider refusals", async () => {
    const { deps: d } = deps();
    expect((await handleAi(ask("MOCK_UNSAFE_OUTPUT"), "good", d)).body).toMatchObject({
      kind: "refusal",
      category: "violence",
    });
    expect((await handleAi(ask("MOCK_REFUSE"), "good", d)).body).toMatchObject({
      kind: "refusal",
      category: "provider",
    });
  });

  it("validates structured output for the quiz and notes tools", async () => {
    const { deps: d } = deps();
    const quiz = await handleAi(ask("Quiz me on factors", { tool: "quiz" }), "good", d);
    expect(quiz.body).toMatchObject({ kind: "answer" });
    if (quiz.body.kind === "answer")
      expect((quiz.body.data as { questions: unknown[] }).questions).toHaveLength(2);
    const notes = await handleAi(ask("Notes please", { tool: "summary" }), "good", d);
    if (notes.body.kind !== "answer") throw new Error("expected notes");
    expect(notes.body.data).toMatchObject({ key_points: expect.any(Array) });
    expect((await handleAi(ask("MOCK_BAD_JSON", { tool: "quiz" }), "good", d)).status).toBe(502);
  });

  it("tells the homework tool whether the final answer was asked for", async () => {
    const { deps: d, provider } = deps();
    await handleAi(ask("Solve 3 x 4", { tool: "homework" }), "good", d);
    await handleAi(ask("Solve 3 x 4", { tool: "homework", answerWanted: true }), "good", d);
    expect(provider.calls[0].messages[0].content).toContain("ANSWER_WANTED: no");
    expect(provider.calls[1].messages[0].content).toContain("ANSWER_WANTED: yes");
  });

  it("passes a photo to the provider", async () => {
    const { deps: d, provider } = deps();
    const res = await handleAi(
      ask("Solve this", { tool: "photo", image: { mediaType: "image/jpeg", base64: "AAAA" } }),
      "good",
      d,
    );
    expect(res.body.kind).toBe("answer");
    expect(provider.calls[0].image).toEqual({ mediaType: "image/jpeg", base64: "AAAA" });
  });

  it("returns 502 when the provider fails", async () => {
    const { deps: d } = deps({
      provider: {
        name: "mock",
        generate: async () => {
          throw new Error("down");
        },
      } as never,
    });
    expect((await handleAi(ask("Hi"), "good", d)).status).toBe(502);
  });
});

describe("limiters", () => {
  it("memory limiter resets on a new Indian day", async () => {
    let now = Date.UTC(2026, 10, 18, 18, 0); // 23:30 IST
    const l = new MemoryLimiter(() => now);
    expect((await l.take("p", 1)).allowed).toBe(true);
    expect((await l.take("p", 1)).allowed).toBe(false);
    now += 60 * 60 * 1000; // 00:30 IST next day
    expect((await l.take("p", 1)).allowed).toBe(true);
  });

  it("postgres limiter maps the RPC result and errors", async () => {
    const ok = new PostgresLimiter({
      rpc: async () => ({ data: [{ allowed: true, used: 2, ai_limit: 30 }], error: null }),
    });
    expect(await ok.take("p", 30)).toEqual({ allowed: true, used: 2, limit: 30 });
    const peek = new PostgresLimiter({ rpc: async () => ({ data: 7, error: null }) });
    expect(await peek.peek("p")).toBe(7);
    const bad = new PostgresLimiter({
      rpc: async () => ({ data: null, error: { message: "no function" } }),
    });
    await expect(bad.take("p", 1)).rejects.toThrow(/no function/);
  });

  it("burst limiter allows a window of requests per key", () => {
    let now = 0;
    const b = new BurstLimiter(2, 1000, () => now);
    expect([b.allow("a"), b.allow("a"), b.allow("a"), b.allow("b")]).toEqual([
      true,
      true,
      false,
      true,
    ]);
    now = 1500;
    expect(b.allow("a")).toBe(true);
  });
});

describe("saving the exchange", () => {
  it("still returns the answer when storing it fails", async () => {
    const errors: unknown[] = [];
    const { deps: d } = deps({
      store: {
        save: async () => {
          throw new Error("messages: null value in column citations");
        },
      },
      onSaveError: (e) => errors.push(e),
    });
    const res = await handleAi(
      {
        tool: "tutor",
        profileId: PROFILE,
        lang: "en",
        messages: [{ role: "user", content: "What is a factor?" }],
      },
      "good",
      d,
    );
    expect(res.status).toBe(200);
    expect(res.body.kind).toBe("answer");
    if (res.body.kind === "answer") expect(res.body.messageId).toMatch(UUID_RE);
    expect(errors).toHaveLength(1);
  });
});

describe("gemini provider", () => {
  const ok = (text: string, extra: Record<string, unknown> = {}) =>
    new Response(
      JSON.stringify({
        candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }],
        usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 },
        ...extra,
      }),
    );
  const modelOf = (url: string) => url.split("/models/")[1].split(":")[0];
  const ask = {
    system: "",
    messages: [{ role: "user" as const, content: "x" }],
    maxTokens: 10,
    lang: "en" as const,
    tool: "tutor" as const,
  };
  const fast = { hedgeMs: 50, attemptMs: 1000, deadlineMs: 2000 };

  it("sends system, safety settings, JSON mode, minimal thinking and images; reads a block as refusal", async () => {
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      expect(body.systemInstruction.parts[0].text).toBe("SYS");
      expect(
        body.safetySettings.every(
          (s: { threshold: string }) => s.threshold === "BLOCK_LOW_AND_ABOVE",
        ),
      ).toBe(true);
      expect(body.generationConfig.responseMimeType).toBe("application/json");
      expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: "minimal" });
      expect(body.contents[1].parts[0].inlineData.data).toBe("IMG");
      expect(body.contents[0].role).toBe("model");
      expect(modelOf(url)).toBe("gemini-3-vision");
      return ok("{}");
    });
    const g = new GeminiProvider("k", ["gemini-3-text"], ["gemini-3-vision"], {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const r = await g.generate({
      system: "SYS",
      messages: [
        { role: "assistant", content: "hi" },
        { role: "user", content: "q" },
      ],
      image: { mediaType: "image/png", base64: "IMG" },
      json: true,
      maxTokens: 100,
      tool: "quiz",
      lang: "en",
    });
    expect(r).toEqual({
      text: "{}",
      model: "gemini-3-vision",
      tokensIn: 5,
      tokensOut: 2,
      refused: false,
    });

    const blocked = new GeminiProvider("k", ["t"], ["v"], {
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }),
        )) as unknown as typeof fetch,
    });
    expect((await blocked.generate(ask)).refused).toBe(true);
  });

  it("moves past retired, busy and empty models at once, and leaves thought parts out", async () => {
    const seen: string[] = [];
    const fetchMock = (async (url: string) => {
      const m = modelOf(url);
      seen.push(m);
      if (m === "retired") return new Response("", { status: 404 });
      if (m === "busy") return new Response("", { status: 503 });
      if (m === "empty") return ok("");
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: { parts: [{ text: "thinking…", thought: true }, { text: "answer" }] },
            },
          ],
        }),
      );
    }) as unknown as typeof fetch;
    const g = new GeminiProvider("k", ["retired", "busy", "empty", "good"], ["v"], {
      ...fast,
      fetchImpl: fetchMock,
    });
    const r = await g.generate(ask);
    expect(r.model).toBe("good");
    expect(r.text).toBe("answer");
    expect(seen).toEqual(["retired", "busy", "empty", "good"]);
  });

  it("hedges: a slow model is overtaken by the next one and then cancelled", async () => {
    let slowAborted = false;
    const fetchMock = (async (url: string, init: RequestInit) => {
      if (modelOf(url) === "slow")
        return new Promise<Response>((_, reject) =>
          init.signal!.addEventListener("abort", () => {
            slowAborted = true;
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          }),
        );
      return ok("quick");
    }) as unknown as typeof fetch;
    const g = new GeminiProvider("k", ["slow", "quick"], ["v"], { ...fast, fetchImpl: fetchMock });
    const t = Date.now();
    const r = await g.generate(ask);
    expect(r.model).toBe("quick");
    expect(Date.now() - t).toBeLessThan(500);
    expect(slowAborted).toBe(true);
  });

  it("gives each model a second turn, then reports busy", async () => {
    const seen: string[] = [];
    const down = new GeminiProvider("k", ["a", "b"], ["v"], {
      ...fast,
      fetchImpl: (async (url: string) => {
        seen.push(modelOf(url));
        return new Response("", { status: 503 });
      }) as unknown as typeof fetch,
    });
    await expect(down.generate(ask)).rejects.toThrow(/busy/);
    expect(seen).toEqual(["a", "b", "a", "b"]);
  });

  it("stops at a key or request error", async () => {
    let n = 0;
    const g = new GeminiProvider("k", ["a", "b"], ["v"], {
      ...fast,
      fetchImpl: (async () => {
        n++;
        return new Response("", { status: 400 });
      }) as unknown as typeof fetch,
    });
    await expect(g.generate(ask)).rejects.toThrow(/400/);
    expect(n).toBe(1);
  });

  it("gives up at the deadline", async () => {
    const g = new GeminiProvider("k", ["a"], ["v"], {
      hedgeMs: 1000,
      attemptMs: 5000,
      deadlineMs: 100,
      fetchImpl: ((_: string, init: RequestInit) =>
        new Promise((_r, reject) =>
          init.signal!.addEventListener("abort", () =>
            reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
          ),
        )) as unknown as typeof fetch,
    });
    await expect(g.generate(ask)).rejects.toThrow(/busy/);
  });

  it("builds the model list from settings", () => {
    expect(modelList(undefined, ["d1", "d2"], "d2", undefined, "x")).toEqual(["d1", "d2", "x"]);
    expect(modelList(" a , b ,", ["d1"], "c")).toEqual(["a", "b", "c"]);
    expect(modelList("", ["d1"])).toEqual(["d1"]);
  });
});

describe("retrieval", () => {
  const pack: ChapterPack = {
    chapter: "c",
    lang: "en",
    concepts: [
      {
        slug: "magnets",
        id: "m",
        lesson: {
          id: "l",
          machineTranslated: false,
          reviewedBy: null,
          reviewedOn: null,
          body: {
            objectives: ["x"],
            blocks: [
              { type: "text", text: "Like poles **repel** and unlike poles attract." },
              {
                type: "example",
                problem: "Two ring magnets float.",
                steps: ["They repel."],
                answer: "Like poles face each other.",
              },
            ],
            key_terms: [{ term: "pole", meaning: "end of a magnet" }],
          },
        },
        questions: [],
      },
    ],
  };

  it("finds lesson passages for a question and numbers them", () => {
    const index = buildIndex(passagesFrom([pack], () => "Poles of a magnet"));
    const hits = retrieve(index, "why do poles repel", 2);
    expect(hits[0]).toMatchObject({ n: 1, conceptSlug: "magnets", title: "Poles of a magnet" });
    expect(hits[0].text).not.toContain("**");
    expect(retrieve(index, "   ")).toEqual([]);
  });

  it("tokenises Hindi and Gujarati words with vowel signs intact", () => {
    const hi: ChapterPack = {
      ...pack,
      lang: "hi",
      concepts: [
        {
          ...pack.concepts[0],
          lesson: {
            ...pack.concepts[0].lesson,
            body: {
              ...pack.concepts[0].lesson.body,
              blocks: [
                { type: "text", text: "समान ध्रुव प्रतिकर्षित करते हैं" },
                { type: "tip", text: "ઘર્ષણ ગતિનો વિરોધ કરે છે" },
              ],
            },
          },
        },
      ],
    };
    const index = buildIndex(passagesFrom([hi], () => "ध्रुव"));
    expect(retrieve(index, "प्रतिकर्षित", 1)[0]?.text).toContain("प्रतिकर्षित");
    expect(retrieve(index, "ઘર્ષણ", 1)[0]?.text).toContain("ઘર્ષણ");
  });
});
