import type { ChapterFile, LessonBody, SourceConcept } from "../schemas";

/**
 * Quality gates for content (Phase 6). Every chapter: arithmetic in `calc` checks must recompute.
 * Schema v2 chapters: the full template (objectives, worked examples, quick check, a tagged
 * 3-easy / 3-medium / 3-hard bank, sources and licences, summary and flashcards), reading level
 * for the grade band, and higher-order questions for Classes 9–12.
 */

// ---------------------------------------------------------------------------
// Arithmetic: a small, safe evaluator (no eval). Numbers, + - * / ^, brackets, unary minus,
// sqrt(), abs(), pi. Scientific notation (1.6e-19) is allowed.
// ---------------------------------------------------------------------------

export function evaluate(expr: string): number {
  const src = expr.replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  let i = 0;
  const peek = () => src[i];
  const fail = (msg: string): never => {
    throw new Error(`${msg} at ${i} in "${expr}"`);
  };
  const number = (): number => {
    const m = /^(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
    if (!m) return fail("expected a number");
    i += m[0].length;
    return Number(m[0]);
  };
  const primary = (): number => {
    if (peek() === "(") {
      i++;
      const v = sum();
      if (peek() !== ")") fail("missing )");
      i++;
      return v;
    }
    const fn = /^(sqrt|abs)\(/.exec(src.slice(i));
    if (fn) {
      i += fn[0].length;
      const v = sum();
      if (peek() !== ")") fail("missing )");
      i++;
      if (fn[1] === "sqrt") {
        if (v < 0) fail("square root of a negative number");
        return Math.sqrt(v);
      }
      return Math.abs(v);
    }
    if (src.startsWith("pi", i)) {
      i += 2;
      return Math.PI;
    }
    return number();
  };
  const unary = (): number => {
    if (peek() === "-") {
      i++;
      return -unary();
    }
    if (peek() === "+") {
      i++;
      return unary();
    }
    return power();
  };
  const power = (): number => {
    const base = primary();
    if (peek() === "^") {
      i++;
      return base ** unary(); // right-associative
    }
    return base;
  };
  const product = (): number => {
    let v = unary();
    while (peek() === "*" || peek() === "/") {
      const op = src[i++];
      const r = unary();
      if (op === "/" && r === 0) fail("division by zero");
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (peek() === "+" || peek() === "-") {
      const op = src[i++];
      const r = product();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  const v = sum();
  if (i !== src.length) fail("unexpected character");
  if (!Number.isFinite(v)) fail("result is not a finite number");
  return v;
}

/** Equal within a relative tolerance of 1e-6 (answers are often rounded to a few digits). */
export function sameNumber(a: number, b: number, rel = 1e-6): boolean {
  return Math.abs(a - b) <= Math.max(1e-9, rel * Math.max(Math.abs(a), Math.abs(b)));
}

/**
 * Does a computed value match a typed answer? A rounded answer (1.236) is compared to its own
 * number of decimal places; whole numbers and fractions must match exactly (within 1e-6).
 */
export function matchesAnswer(value: number, answer: string): boolean {
  const n = numericAnswer(answer);
  if (n === null) return false;
  const decimals = /\.(\d+)$/.exec(answer.replace(/,/g, "").trim())?.[1].length ?? 0;
  if (decimals >= 2) return Math.abs(value - n) <= 0.5 * 10 ** -decimals + 1e-12;
  return sameNumber(value, n);
}

/** A typed answer as a number, if it is one ("1,275", "0.5", "-4", "3/4"). */
export function numericAnswer(answer: string): number | null {
  const s = answer.replace(/,/g, "").replace(/−/g, "-").trim();
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (/^-?\d+\/\d+$/.test(s)) {
    const [p, q] = s.split("/").map(Number);
    return q ? p / q : null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Reading level: average sentence length and share of long words in the English lesson text.
// ---------------------------------------------------------------------------

export const READING_BANDS: { maxGrade: number; maxWordsPerSentence: number; label: string }[] = [
  { maxGrade: 2, maxWordsPerSentence: 11, label: "Classes 1–2: very short sentences" },
  { maxGrade: 5, maxWordsPerSentence: 15, label: "Classes 3–5: simple" },
  { maxGrade: 8, maxWordsPerSentence: 20, label: "Classes 6–8: clear" },
  { maxGrade: 12, maxWordsPerSentence: 26, label: "Classes 9–12: precise" },
];

export function lessonProse(body: LessonBody): string {
  return body.blocks
    .map((b) => {
      if (b.type === "text" || b.type === "activity" || b.type === "tip") return b.text;
      if (b.type === "example") return [b.problem, ...b.steps].join(" ");
      return "";
    })
    .join(" ")
    .replace(/\*\*/g, "")
    .replace(/\$[^$]*\$/g, "x"); // formulas count as one word
}

export function readingStats(text: string) {
  const sentences = text
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => /[A-Za-zऀ-૿]/.test(s));
  const words = sentences.flatMap((s) => s.split(/\s+/).filter(Boolean));
  return {
    sentences: sentences.length,
    wordsPerSentence: sentences.length ? words.length / sentences.length : 0,
  };
}

// ---------------------------------------------------------------------------
// Copying: overlap of 8-word shingles with known source text (content/reference/*.txt).
// ---------------------------------------------------------------------------

const SHINGLE = 8;
export function shingles(text: string): Set<string> {
  const w = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + SHINGLE <= w.length; i++) out.add(w.slice(i, i + SHINGLE).join(" "));
  return out;
}

/** Share of this text's 8-word runs that also appear in the reference text (0..1). */
export function overlap(text: string, reference: Set<string>): number {
  const s = shingles(text);
  if (!s.size) return 0;
  let hit = 0;
  for (const x of s) if (reference.has(x)) hit++;
  return hit / s.size;
}

export const COPY_THRESHOLD = 0.15;

// ---------------------------------------------------------------------------
// The checks
// ---------------------------------------------------------------------------

const NUMERIC_SUBJECTS = new Set(["maths", "physics", "chemistry", "accountancy"]);

export interface QualityIssue {
  level: "error" | "warning";
  message: string;
}

function checkCalcs(where: string, calcs: { expr: string; equals: string }[], out: QualityIssue[]) {
  for (const c of calcs) {
    try {
      const got = evaluate(c.expr);
      const want = evaluate(c.equals);
      if (!sameNumber(got, want))
        out.push({ level: "error", message: `${where}: ${c.expr} = ${got}, not ${c.equals}` });
    } catch (e) {
      out.push({ level: "error", message: `${where}: cannot compute: ${(e as Error).message}` });
    }
  }
}

/** Calc checks apply to every chapter, any schema version. */
export function calcIssues(ch: ChapterFile): QualityIssue[] {
  const out: QualityIssue[] = [];
  for (const c of ch.concepts) {
    c.lesson[ch.primary_lang]!.blocks.forEach((b, i) => {
      if (b.type === "example" && b.calc) checkCalcs(`${c.slug} example ${i + 1}`, b.calc, out);
    });
    for (const q of c.questions) {
      if (q.calc) checkCalcs(`${c.slug}/${q.id}`, q.calc, out);
      // A numeric typed answer must match its calc.
      if ((q.type === "fill" || q.type === "short") && q.calc?.length) {
        const n = numericAnswer(q.body[ch.primary_lang]!.answer);
        if (n !== null) {
          try {
            if (
              !q.calc.some((k) => matchesAnswer(evaluate(k.expr), q.body[ch.primary_lang]!.answer))
            )
              out.push({
                level: "error",
                message: `${c.slug}/${q.id}: answer ${q.body[ch.primary_lang]!.answer} does not match its calc`,
              });
          } catch {
            /* reported by checkCalcs */
          }
        }
      }
    }
  }
  return out;
}

function band(grade: number) {
  return READING_BANDS.find((b) => grade <= b.maxGrade)!;
}

function conceptIssues(ch: ChapterFile, c: SourceConcept, out: QualityIssue[]) {
  const at = (m: string, level: QualityIssue["level"] = "error") =>
    out.push({ level, message: `${c.slug}: ${m}` });
  const L = c.lesson[ch.primary_lang]!;
  if (L.objectives.length < 2) at("needs 2–4 learning objectives");
  if (!L.blocks.some((b) => b.type === "text")) at("needs an explanation (a text block)");
  const examples = L.blocks.filter((b) => b.type === "example");
  if (examples.length < 2) at(`needs at least 2 worked examples (has ${examples.length})`);
  if (NUMERIC_SUBJECTS.has(ch.subject))
    examples.forEach((b, i) => {
      if (b.type === "example" && !b.calc?.length && !b.no_calc)
        at(`example ${i + 1} needs a calc check (or no_calc with a reason)`);
    });
  if (!L.key_terms.length) at("needs key terms");
  if (!L.common_mistakes?.length) at("needs a common-mistakes note");
  if (!L.local_example) at("has no local (rural India) example", "warning");
  if (!c.sources?.length) at("needs source / licence metadata");
  for (const s of c.sources ?? [])
    if (s.status === "needs_verification") at(`source "${s.title}" needs verification`, "warning");

  const bank = c.questions.filter((q) => !q.check);
  const quick = c.questions.filter((q) => q.check);
  if (quick.length !== 3) at("needs a 3-question quick check");
  if (bank.length < 9) at(`question bank needs at least 9 questions (has ${bank.length})`);
  for (const lvl of [1, 2, 3] as const) {
    const n = bank.filter((q) => q.level === lvl).length;
    if (n < 3) at(`question bank needs 3 at level ${lvl} (has ${n})`);
  }
  const formats = new Set(
    c.questions.map((q) => (q.type === "mcq" ? (q.format ?? "mcq") : q.type)),
  );
  if (formats.size < 3) at(`mix question types (has ${[...formats].join(", ")})`);
  for (const q of c.questions) {
    const b = q.body[ch.primary_lang]!;
    if (!q.level || !q.cognitive) at(`${q.id}: needs level (1–3) and cognitive level`);
    if (!b.hint) at(`${q.id}: needs a hint`);
    if (
      q.type === "mcq" &&
      q.format === "true_false" &&
      b &&
      "options" in b &&
      b.options.length !== 2
    )
      at(`${q.id}: true/false needs exactly 2 options`);
    if (NUMERIC_SUBJECTS.has(ch.subject) && (q.type === "fill" || q.type === "short")) {
      const ans = "answer" in b ? b.answer : "";
      if (numericAnswer(ans) !== null && !q.calc?.length && !q.no_calc)
        at(`${q.id}: numeric answer ${ans} needs a calc check`);
    }
  }

  const stats = readingStats(lessonProse(L));
  const b = band(ch.grade);
  if (stats.wordsPerSentence > b.maxWordsPerSentence)
    at(
      `reading level: ${stats.wordsPerSentence.toFixed(1)} words per sentence; ${b.label} allows ${b.maxWordsPerSentence}`,
    );
}

export function v2Issues(ch: ChapterFile, reference?: Set<string>): QualityIssue[] {
  const out: QualityIssue[] = [];
  const at = (m: string, level: QualityIssue["level"] = "error") => out.push({ level, message: m });
  if (ch.concepts.length < 3 || ch.concepts.length > 6)
    at(`needs 3–6 concepts (has ${ch.concepts.length})`);
  if (!ch.official_url) at("needs official_url (the official NCERT chapter link)");
  const s = ch.summary?.[ch.primary_lang];
  if (!s) at("needs a chapter summary");
  else {
    if (s.key_points.length < 4) at("summary needs at least 4 key points");
    if (s.glossary.length < 3) at("glossary needs at least 3 terms");
    if (s.flashcards.length < 8 || s.flashcards.length > 10)
      at(`needs 8–10 flashcards (has ${s.flashcards.length})`);
  }
  if (ch.grade >= 9) {
    const hots = ch.concepts.flatMap((c) => c.questions).filter((q) => q.hots).length;
    if (hots < 2) at(`Classes 9–12 need 2 higher-order or case-based questions (has ${hots})`);
  }
  for (const c of ch.concepts) conceptIssues(ch, c, out);
  if (reference?.size)
    for (const c of ch.concepts) {
      const o = overlap(lessonProse(c.lesson[ch.primary_lang]!), reference);
      if (o > COPY_THRESHOLD)
        at(
          `${c.slug}: ${Math.round(o * 100)}% of 8-word runs match reference text (possible copying)`,
        );
    }
  return out;
}
