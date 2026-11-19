/**
 * Turns LaTeX that a model slips into its answer ($SO_2$, $16 \times 2 = 32$, $\text{ u}$) into
 * plain text with Unicode symbols (SO₂, 16 × 2 = 32, u), which every phone can show without a
 * maths renderer. The prompt asks for Unicode already; this is the safety net.
 */

const SUB: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  h: "ₕ",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  l: "ₗ",
  m: "ₘ",
  n: "ₙ",
  o: "ₒ",
  p: "ₚ",
  r: "ᵣ",
  s: "ₛ",
  t: "ₜ",
  u: "ᵤ",
  v: "ᵥ",
  x: "ₓ",
};

const SUP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "−": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ",
  x: "ˣ",
  y: "ʸ",
  a: "ᵃ",
  b: "ᵇ",
  c: "ᶜ",
  d: "ᵈ",
  e: "ᵉ",
  k: "ᵏ",
  m: "ᵐ",
  o: "ᵒ",
  p: "ᵖ",
  t: "ᵗ",
  u: "ᵘ",
};

const SYMBOLS: [RegExp, string][] = [
  [/\\times\b/g, "×"],
  [/\\div\b/g, "÷"],
  [/\\cdot\b/g, "·"],
  [/\\pm\b/g, "±"],
  [/\\mp\b/g, "∓"],
  [/\\(?:le|leq)\b/g, "≤"],
  [/\\(?:ge|geq)\b/g, "≥"],
  [/\\(?:ne|neq)\b/g, "≠"],
  [/\\approx\b/g, "≈"],
  [/\\(?:to|rightarrow)\b/g, "→"],
  [/\\leftarrow\b/g, "←"],
  [/\\Rightarrow\b/g, "⇒"],
  [/\\(?:rightleftharpoons|leftrightarrow)\b/g, "⇌"],
  [/\\infty\b/g, "∞"],
  [/\\angle\b/g, "∠"],
  [/\\triangle\b/g, "△"],
  [/\\(?:degree|circ)\b/g, "°"],
  [/\\pi\b/g, "π"],
  [/\\theta\b/g, "θ"],
  [/\\alpha\b/g, "α"],
  [/\\beta\b/g, "β"],
  [/\\gamma\b/g, "γ"],
  [/\\lambda\b/g, "λ"],
  [/\\mu\b/g, "μ"],
  [/\\sigma\b/g, "σ"],
  [/\\omega\b/g, "ω"],
  [/\\Omega\b/g, "Ω"],
  [/\\Delta\b/g, "Δ"],
  [/\\%/g, "%"],
  [/\\(?:left|right)\b/g, ""],
  [/\\(?:,|;|:|!|quad|qquad)/g, " "],
];

const isSimple = (s: string) => /^[\w.²³]+$/u.test(s);

/** Superscript or subscript a group; falls back to ^(...) / _(...) if a character has no form. */
function script(group: string, map: Record<string, string>, mark: string): string {
  const chars = [...group];
  return chars.every((c) => map[c])
    ? chars.map((c) => map[c]).join("")
    : `${mark}${group.length > 1 ? `(${group})` : group}`;
}

/** Converts one piece of LaTeX (the inside of $...$) to plain Unicode text. */
export function latexToUnicode(src: string, inMath = true): string {
  let s = src;
  // ^\circ and ^{\circ} → °
  s = s.replace(/\^\s*\{?\s*\\circ\s*\}?/g, "°");
  // \text{...}, \mathrm{...}, \textbf{...} → their contents
  for (let i = 0; i < 3; i++)
    s = s.replace(
      /\\(?:text|textbf|textit|mathrm|mathbf|mathit|operatorname)\s*\{([^{}]*)\}/g,
      "$1",
    );
  // \frac{a}{b} → a/b (brackets when either part is more than one term)
  for (let i = 0; i < 3; i++)
    s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a: string, b: string) => {
      const x = a.trim();
      const y = b.trim();
      return `${isSimple(x) ? x : `(${x})`}/${isSimple(y) ? y : `(${y})`}`;
    });
  // \sqrt{x} → √x or √(x)
  s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, (_, a: string) =>
    isSimple(a.trim()) ? `√${a.trim()}` : `√(${a.trim()})`,
  );
  s = s.replace(/\\sqrt\b/g, "√");
  for (const [re, to] of SYMBOLS) s = s.replace(re, to);
  // Outside $...$ only the commands above are converted; _ ^ { } may be ordinary text there.
  if (!inMath) return s;
  // Subscripts and superscripts.
  s = s.replace(/_\{([^{}]*)\}/g, (_, g: string) => script(g.trim(), SUB, "_"));
  s = s.replace(/_([A-Za-z0-9])/g, (_, g: string) => script(g, SUB, "_"));
  s = s.replace(/\^\{([^{}]*)\}/g, (_, g: string) => script(g.trim(), SUP, "^"));
  s = s.replace(/\^([A-Za-z0-9+-])/g, (_, g: string) => script(g, SUP, "^"));
  // Leftover braces and unknown commands.
  s = s.replace(/[{}]/g, "").replace(/\\([A-Za-z]+)/g, "$1");
  return s.replace(/[ \t]{2,}/g, " ");
}

/**
 * Finds maths written as LaTeX ($...$, $$...$$, \(...\), \[...\]) and rewrites it as plain text.
 * A pair of $ is only treated as maths when the text inside doesn't start or end with a space,
 * so "costs $5 and $10" is left alone.
 */
export function plainMath(text: string): string {
  let s = text;
  s = s.replace(/\$\$([\s\S]{1,400}?)\$\$/g, (_, m: string) => latexToUnicode(m.trim()));
  s = s.replace(/\\\[([\s\S]{1,400}?)\\\]/g, (_, m: string) => latexToUnicode(m.trim()));
  s = s.replace(/\\\(([\s\S]{1,400}?)\\\)/g, (_, m: string) => latexToUnicode(m.trim()));
  s = s.replace(/\$(\S(?:[^$\n]{0,300}\S)?)\$/g, (_, m: string) => latexToUnicode(m));
  // Bare commands outside $...$ (\times, \text{...}) are converted too.
  if (/\\[A-Za-z]/.test(s)) s = latexToUnicode(s, false);
  return s;
}

/** Applies plainMath to every string inside a JSON value (quiz questions, chapter notes). */
export function plainMathDeep<T>(value: T): T {
  if (typeof value === "string") return plainMath(value) as T;
  if (Array.isArray(value)) return value.map((v) => plainMathDeep(v)) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plainMathDeep(v)])) as T;
  return value;
}
