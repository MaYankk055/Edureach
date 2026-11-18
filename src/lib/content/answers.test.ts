import { describe, expect, it } from "vitest";
import { checkFill, checkMcq, normaliseAnswer, optionOrder } from "./answers";

describe("normaliseAnswer", () => {
  it("turns Hindi and Gujarati digits into 0-9", () => {
    expect(normaliseAnswer("४२")).toBe("42");
    expect(normaliseAnswer("૪૨")).toBe("42");
  });

  it("treats the Unicode minus and dashes as a hyphen", () => {
    expect(normaliseAnswer("−8")).toBe("-8");
    expect(normaliseAnswer("– 8")).toBe("-8");
  });

  it("ignores case, punctuation, the danda and extra spaces", () => {
    expect(normaliseAnswer("  Sun Light. ")).toBe("sun light");
    expect(normaliseAnswer("धूप।")).toBe("धूप");
  });
});

describe("checkFill", () => {
  const body = { answer: "sunlight", accept: ["sun", "sunshine"] };

  it("accepts the answer and the listed alternatives", () => {
    expect(checkFill(body, "Sunlight")).toBe(true);
    expect(checkFill(body, "sunshine!")).toBe(true);
    expect(checkFill(body, "water")).toBe(false);
  });

  it("rejects an empty answer", () => {
    expect(checkFill(body, "   ")).toBe(false);
  });

  it("compares numbers by value", () => {
    expect(checkFill({ answer: "8", accept: [] }, "08")).toBe(true);
    expect(checkFill({ answer: "-8", accept: [] }, "−8")).toBe(true);
    expect(checkFill({ answer: "-8", accept: [] }, "8")).toBe(false);
    expect(checkFill({ answer: "24", accept: [] }, "૨૪")).toBe(true);
  });
});

describe("checkMcq", () => {
  const body = {
    options: [
      { text: "4", correct: false },
      { text: "5", correct: true },
    ],
  };
  it("is true only for the correct option", () => {
    expect(checkMcq(body, 1)).toBe(true);
    expect(checkMcq(body, 0)).toBe(false);
    expect(checkMcq(body, 7)).toBe(false);
  });
});

describe("optionOrder", () => {
  it("is a stable permutation", () => {
    const a = optionOrder("q-123", 4);
    expect([...a].sort()).toEqual([0, 1, 2, 3]);
    expect(optionOrder("q-123", 4)).toEqual(a);
  });

  it("spreads the first option across positions", () => {
    const positions = new Set(
      Array.from({ length: 60 }, (_, i) => optionOrder(`question-${i}`, 3).indexOf(0)),
    );
    expect(positions).toEqual(new Set([0, 1, 2]));
  });
});
