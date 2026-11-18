import { readRawRepo } from "./fs";
import type { RawRepo } from "./validate";

/**
 * The content repository as if nothing had been reviewed yet. Tests use it so they don't depend
 * on which lessons a reviewer has approved in content/ so far.
 */
export function unreviewedRepo(root = process.cwd()): RawRepo {
  const raw = structuredClone(readRawRepo(root));
  for (const c of raw.chapters) {
    for (const concept of (c.json as { concepts: { review?: unknown }[] }).concepts)
      concept.review = {};
  }
  return raw;
}
