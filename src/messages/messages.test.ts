import { describe, expect, it } from "vitest";
import en from "./en.json";
import hi from "./hi.json";
import gu from "./gu.json";

type Tree = { [k: string]: string | Tree };

function flatten(obj: Tree, prefix = ""): Record<string, string> {
  return Object.entries(obj).reduce<Record<string, string>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") acc[key] = v;
    else Object.assign(acc, flatten(v, key));
    return acc;
  }, {});
}

// ICU arguments only ("{name}", "{count, plural, ...}"), not words inside plural branches.
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\s*[,}]/g)].map((m) => m[1]).sort();
const base = flatten(en as Tree);

describe.each([
  ["hi", hi],
  ["gu", gu],
])("%s catalogue", (_, catalogue) => {
  const flat = flatten(catalogue as Tree);

  it("has exactly the same keys as English", () => {
    expect(Object.keys(flat).sort()).toEqual(Object.keys(base).sort());
  });

  it("uses the same ICU placeholders as English", () => {
    for (const key of Object.keys(base)) {
      expect(placeholders(flat[key] ?? ""), key).toEqual(placeholders(base[key]));
    }
  });

  it("is flagged pending human review (machine-assisted translation)", () => {
    expect(flat["meta.status"]).toBe("pending_review");
  });

  it("has no empty strings", () => {
    expect(Object.entries(flat).filter(([, v]) => v.trim() === "")).toEqual([]);
  });
});
