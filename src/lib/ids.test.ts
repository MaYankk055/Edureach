import { describe, expect, it } from "vitest";
import { UUID_RE, uuidv7 } from "./ids";

describe("uuidv7", () => {
  it("produces RFC 9562 version-7 UUIDs", () => {
    const id = uuidv7();
    expect(id).toMatch(UUID_RE);
    expect(id[14]).toBe("7");
  });

  it("sorts by creation time", () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(a < b).toBe(true);
  });

  it("is unique within the same millisecond", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => uuidv7(42)));
    expect(ids.size).toBe(1000);
  });
});
