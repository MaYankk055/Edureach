import { describe, expect, it } from "vitest";
import { hashPin, lockoutRemaining, LOCKOUT_MS, verifyPin } from "./pin";

describe("PIN hashing", () => {
  it("verifies the right PIN and rejects a wrong one", async () => {
    const h = await hashPin("4821");
    expect(h.hash).not.toContain("4821");
    expect(await verifyPin("4821", h)).toBe(true);
    expect(await verifyPin("4822", h)).toBe(false);
  });

  it("salts each hash", async () => {
    const [a, b] = await Promise.all([hashPin("1111"), hashPin("1111")]);
    expect(a.hash).not.toBe(b.hash);
  });

  it("rejects malformed PINs", async () => {
    await expect(hashPin("12a4")).rejects.toThrow();
    expect(await verifyPin("123", await hashPin("1234"))).toBe(false);
  });
});

describe("lockout", () => {
  it("locks only after 5 failures, for 30 seconds", () => {
    expect(lockoutRemaining(4, 1000, 1000)).toBe(0);
    expect(lockoutRemaining(5, 1000, 1000)).toBe(LOCKOUT_MS);
    expect(lockoutRemaining(5, 1000, 1000 + LOCKOUT_MS)).toBe(0);
  });
});
