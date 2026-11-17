import { describe, expect, it } from "vitest";
import { parseServerEnv } from "./env";

describe("parseServerEnv", () => {
  it("defaults to the mock AI provider so dev and CI never call paid APIs", () => {
    const env = parseServerEnv({});
    expect(env.AI_PROVIDER).toBe("mock");
    expect(env.AI_DAILY_LIMIT).toBe(30);
    expect(env.NEXT_PUBLIC_DEFAULT_LOCALE).toBe("en");
  });

  it("requires an API key when the anthropic provider is selected", () => {
    expect(() => parseServerEnv({ AI_PROVIDER: "anthropic" })).toThrow(/ANTHROPIC_API_KEY/);
  });

  it("requires a Gemini key for gemini text or embeddings", () => {
    expect(() => parseServerEnv({ AI_PROVIDER: "gemini" })).toThrow(/GEMINI_API_KEY/);
    expect(() => parseServerEnv({ EMBEDDINGS_PROVIDER: "gemini" })).toThrow(/GEMINI_API_KEY/);
    expect(parseServerEnv({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k" }).AI_PROVIDER).toBe(
      "gemini",
    );
  });

  it("coerces numeric limits from strings", () => {
    expect(parseServerEnv({ AI_DAILY_LIMIT: "10" }).AI_DAILY_LIMIT).toBe(10);
  });

  it("rejects unsupported locales", () => {
    expect(() => parseServerEnv({ NEXT_PUBLIC_DEFAULT_LOCALE: "fr" })).toThrow();
  });
});
