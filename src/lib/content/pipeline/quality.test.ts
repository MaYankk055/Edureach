import { describe, expect, it } from "vitest";
import { evaluate, numericAnswer, overlap, readingStats, sameNumber, shingles } from "./quality";

describe("evaluate", () => {
  it("does arithmetic with precedence, powers, roots and brackets", () => {
    expect(evaluate("2 + 3 * 4")).toBe(14);
    expect(evaluate("(2 + 3) * 4")).toBe(20);
    expect(evaluate("2^3^2")).toBe(512); // right-associative
    expect(evaluate("-3^2")).toBe(-9);
    expect(evaluate("sqrt(49) + abs(-2)")).toBe(9);
    expect(evaluate("2*(3/2)^2 - 5*(3/2) + 3")).toBe(0);
    expect(sameNumber(evaluate("9e9 * 2e-6 * 2e-6 / 0.3^2"), 0.4)).toBe(true);
    expect(evaluate("6 × 4 ÷ 3 − 1")).toBe(7);
  });

  it("refuses anything that isn't arithmetic", () => {
    expect(() => evaluate("process.exit()")).toThrow();
    expect(() => evaluate("1 / 0")).toThrow(/division by zero/);
    expect(() => evaluate("sqrt(-1)")).toThrow();
    expect(() => evaluate("2 +")).toThrow();
  });

  it("reads numeric answers", () => {
    expect(numericAnswer("1,275")).toBe(1275);
    expect(numericAnswer("−4")).toBe(-4);
    expect(numericAnswer("3/4")).toBe(0.75);
    expect(numericAnswer("x = 3")).toBeNull();
  });
});

describe("reading level and copying", () => {
  it("measures words per sentence", () => {
    expect(readingStats("I am Ravi. I like mangoes.").wordsPerSentence).toBe(3);
  });

  it("flags text that repeats 8-word runs of a reference", () => {
    const ref = shingles(
      "the quick brown fox jumps over the lazy dog and then runs far away into the forest",
    );
    expect(overlap("the quick brown fox jumps over the lazy dog and then runs", ref)).toBe(1);
    expect(
      overlap("a completely different sentence written in our own simple words today", ref),
    ).toBe(0);
  });
});
