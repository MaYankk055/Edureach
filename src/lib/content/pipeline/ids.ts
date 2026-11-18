import { createHash } from "node:crypto";

/**
 * Deterministic ids for pipeline rows (RFC 4122 UUID version 5, SHA-1, in our own namespace).
 * The same key always gives the same id, so re-running the pipeline updates rows in place and
 * the ids in the static packs match the ids in Postgres (attempts reference question ids).
 */
const NAMESPACE = "6f1c2a52-3b0e-4d8e-9a8f-2c7e5b1d9e40"; // EduReach content namespace

function uuidBytes(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ""), "hex");
}

export function uuidv5(name: string, namespace = NAMESPACE): string {
  const hash = createHash("sha1")
    .update(Buffer.concat([uuidBytes(namespace), Buffer.from(name, "utf8")]))
    .digest();
  const b = Buffer.from(hash.subarray(0, 16));
  b[6] = (b[6] & 0x0f) | 0x50; // version 5
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const ids = {
  source: (key: string) => uuidv5(`source:${key}`),
  subject: (board: string, grade: number, code: string) =>
    uuidv5(`subject:${board}:${grade}:${code}`),
  chapter: (key: string) => uuidv5(`chapter:${key}`),
  concept: (slug: string) => uuidv5(`concept:${slug}`),
  lesson: (slug: string, lang: string) => uuidv5(`lesson:${slug}:${lang}`),
  question: (slug: string, qid: string, lang: string) => uuidv5(`question:${slug}:${qid}:${lang}`),
  reviewItem: (lessonId: string, hash: string) => uuidv5(`review:${lessonId}:${hash}`),
};

/** Stable JSON: object keys sorted, so hashes don't depend on key order in the file. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function shortHash(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex").slice(0, 16);
}
