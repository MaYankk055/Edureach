import { describe, expect, it } from "vitest";
import { latexToUnicode, plainMath, plainMathDeep } from "./math-text";

describe("plainMath", () => {
  it("rewrites the LaTeX from a real Photo Solve answer", () => {
    expect(plainMath("Sulphur Dioxide ($SO_2$).")).toBe("Sulphur Dioxide (SO₂).");
    expect(plainMath("is given as $32\\text{ u}$.")).toBe("is given as 32 u.");
    expect(plainMath("the total is $16 \\times 2 = 32$.")).toBe("the total is 16 × 2 = 32.");
    expect(plainMath("$\\text{Mass of Sulphur} : \\text{Mass of Oxygen}$")).toBe(
      "Mass of Sulphur : Mass of Oxygen",
    );
    expect(plainMath("simplify $32:32$")).toBe("simplify 32:32");
  });

  it("handles fractions, roots, powers, degrees and arrows", () => {
    expect(latexToUnicode("\\frac{3}{4}")).toBe("3/4");
    expect(latexToUnicode("\\frac{a+b}{2}")).toBe("(a+b)/2");
    expect(latexToUnicode("\\sqrt{49} = 7")).toBe("√49 = 7");
    expect(latexToUnicode("x^2 + y^{3}")).toBe("x² + y³");
    expect(latexToUnicode("10^{-19}")).toBe("10⁻¹⁹");
    expect(latexToUnicode("90^\\circ")).toBe("90°");
    expect(latexToUnicode("2H_2 + O_2 \\rightarrow 2H_2O")).toBe("2H₂ + O₂ → 2H₂O");
    expect(latexToUnicode("a \\div b \\neq c")).toBe("a ÷ b ≠ c");
  });

  it("leaves money and ordinary text alone", () => {
    expect(plainMath("It costs $5 and $10.")).toBe("It costs $5 and $10.");
    expect(plainMath("file_name {draft}")).toBe("file_name {draft}");
    expect(plainMath("Use **bold** for [1].")).toBe("Use **bold** for [1].");
  });

  it("converts every string in quiz JSON", () => {
    expect(
      plainMathDeep({ questions: [{ stem: "$x^2 = 9$, x = ___", answer: "3", n: 1 }] }),
    ).toEqual({ questions: [{ stem: "x² = 9, x = ___", answer: "3", n: 1 }] });
  });
});
