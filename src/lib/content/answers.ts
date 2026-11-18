import type { FillBody, McqBody } from "./schemas";

const DEVANAGARI_ZERO = 0x0966;
const GUJARATI_ZERO = 0x0ae6;

/**
 * Normalises a typed answer so that harmless differences don't mark it wrong:
 * Hindi and Gujarati digits become 0-9, the various minus and dash signs become "-",
 * case, punctuation (including the danda) and extra spaces are ignored.
 */
export function normaliseAnswer(input: string): string {
  return input
    .normalize("NFC")
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - DEVANAGARI_ZERO))
    .replace(/[૦-૯]/g, (d) => String(d.charCodeAt(0) - GUJARATI_ZERO))
    .replace(/[−‐-―﹣－]/g, "-")
    .toLowerCase()
    .replace(/[.,!?;:'"`।॥()]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^- /, "-");
}

const NUMBER_RE = /^-?\d+(\.\d+)?$/;

function same(a: string, b: string): boolean {
  if (a === b) return true;
  // "08" and "8", or "2.50" and "2.5", are the same number.
  return NUMBER_RE.test(a) && NUMBER_RE.test(b) && Number(a) === Number(b);
}

/** True when a typed answer matches the answer or one of the accepted alternatives. */
export function checkFill(body: Pick<FillBody, "answer" | "accept">, input: string): boolean {
  const given = normaliseAnswer(input);
  if (!given) return false;
  return [body.answer, ...(body.accept ?? [])].some((a) => same(normaliseAnswer(a), given));
}

export function checkMcq(body: Pick<McqBody, "options">, choice: number): boolean {
  return body.options[choice]?.correct === true;
}

export function correctOption(body: Pick<McqBody, "options">): string {
  return body.options.find((o) => o.correct)?.text ?? "";
}

/** 32-bit FNV-1a hash of a string, used as a seed. */
function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * A fixed shuffle of option positions for one question. Authors tend to put the right answer
 * first; showing options in a seeded order removes that pattern while keeping the order the
 * same every time the question is shown (so reviewers and tests see what learners see).
 */
export function optionOrder(questionId: string, count: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  let seed = hash32(questionId) || 1;
  const next = () => {
    // mulberry32
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
