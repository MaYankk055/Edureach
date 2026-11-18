import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { RawRepo } from "./validate";

const readJson = (p: string): unknown => JSON.parse(readFileSync(p, "utf8"));

/** Reads `content/` (sources, curriculum, one file per chapter) as raw JSON. */
export function readRawRepo(root: string): RawRepo {
  const content = join(root, "content");
  const dir = join(content, "chapters");
  const files = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .sort()
    : [];
  return {
    sources: readJson(join(content, "sources.json")),
    curriculum: readJson(join(content, "curriculum.json")),
    chapters: files.map((f) => ({ file: `content/chapters/${f}`, json: readJson(join(dir, f)) })),
  };
}
