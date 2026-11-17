import { describe, expect, it } from "vitest";
import { parseServerEnv } from "./env";

describe("parseServerEnv", () => {
  it("runs with no keys: mock provider and a 30/day AI limit", () => {
    const env = parseServerEnv({});
    expect(env.AI_PROVIDER).toBe("mock");
    expect(env.AI_DAILY_LIMIT).toBe(30);
    expect(env.EMBEDDINGS_PROVIDER).toBe("none");
  });

  it("treats empty strings as unset", () => {
    expect(parseServerEnv({ AI_PROVIDER: "", GEMINI_API_KEY: "" }).AI_PROVIDER).toBe("mock");
  });

  it("coerces the daily limit from a string", () => {
    expect(parseServerEnv({ AI_DAILY_LIMIT: "12" }).AI_DAILY_LIMIT).toBe(12);
  });

  it("rejects an unknown provider", () => {
    expect(() => parseServerEnv({ AI_PROVIDER: "openai" })).toThrow(/Invalid environment/);
  });

  it("requires a key for a real provider", () => {
    expect(() => parseServerEnv({ AI_PROVIDER: "gemini" })).toThrow(/GEMINI_API_KEY/);
    expect(parseServerEnv({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k" }).AI_PROVIDER).toBe(
      "gemini",
    );
  });

  it("rejects a negative limit", () => {
    expect(() => parseServerEnv({ AI_DAILY_LIMIT: "-1" })).toThrow();
  });
});
