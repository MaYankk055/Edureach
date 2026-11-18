import { describe, expect, it } from "vitest";
import { BadJson, BodyTooLarge, readJsonLimited } from "./http";

const req = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request("http://x/api", { method: "POST", body, headers, duplex: "half" } as RequestInit);

describe("readJsonLimited", () => {
  it("parses a small body", async () => {
    await expect(readJsonLimited(req('{"a":1}'), 100)).resolves.toEqual({ a: 1 });
  });
  it("refuses a declared size over the cap", async () => {
    await expect(
      readJsonLimited(req("{}", { "content-length": "999" }), 100),
    ).rejects.toBeInstanceOf(BodyTooLarge);
  });
  it("refuses a streamed body over the cap even without Content-Length", async () => {
    const big = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < 10; i++) c.enqueue(new TextEncoder().encode("x".repeat(50)));
        c.close();
      },
    });
    await expect(readJsonLimited(req(big), 100)).rejects.toBeInstanceOf(BodyTooLarge);
  });
  it("reports bad JSON and empty bodies", async () => {
    await expect(readJsonLimited(req("{nope"), 100)).rejects.toBeInstanceOf(BadJson);
    await expect(readJsonLimited(req(null), 100)).rejects.toBeInstanceOf(BadJson);
  });
});
