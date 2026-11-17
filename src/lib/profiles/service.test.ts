import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  checkPin,
  createLocalProfile,
  normaliseJoinCode,
  JOIN_CODE_RE,
  setPin,
  updateSettings,
} from "./service";

const base = {
  nickname: " Asha ",
  avatar: "sun",
  gradeLevel: 4,
  board: "CBSE" as const,
  lang: "hi" as const,
};

beforeEach(async () => {
  await db().profiles.clear();
});

describe("local profiles", () => {
  it("creates a guest profile that stays local until consent", async () => {
    const p = await createLocalProfile(base);
    expect(p.nickname).toBe("Asha");
    expect(p.accountId).toBeNull();
    expect(p.consent).toBe("none");
    expect(p.synced).toBe(false);
    expect(await db().profiles.count()).toBe(1);
  });

  it("keeps a valid class code for later and drops an invalid one", async () => {
    expect((await createLocalProfile({ ...base, classCode: " edu7k2 " })).pendingClassCode).toBe(
      "EDU7K2",
    );
    expect((await createLocalProfile({ ...base, classCode: "EDU0" })).pendingClassCode).toBeNull();
  });

  it("rejects empty nicknames", async () => {
    await expect(createLocalProfile({ ...base, nickname: "   " })).rejects.toThrow();
  });

  it("updates settings with a newer last-write-wins timestamp", async () => {
    const p = await createLocalProfile(base);
    await new Promise((r) => setTimeout(r, 2));
    await updateSettings(p.id, { contrast: "high" });
    const after = await db().profiles.get(p.id);
    expect(after?.settings.contrast).toBe("high");
    expect(after?.settings.font).toBe("default");
    expect(after!.settingsUpdatedAt).toBeGreaterThan(p.settingsUpdatedAt);
  });
});

describe("PIN switching", () => {
  it("unlocks without a PIN, and with the right PIN", async () => {
    const p = await createLocalProfile(base);
    expect(await checkPin(p.id, "")).toEqual({ ok: true });
    await setPin(p.id, "2468");
    expect((await checkPin(p.id, "2468")).ok).toBe(true);
  });

  it("locks after 5 wrong tries and resets after the lockout", async () => {
    const p = await createLocalProfile({ ...base, pin: "2468" });
    const t0 = 1_000_000;
    let last;
    for (let i = 0; i < 5; i++) last = await checkPin(p.id, "0000", t0);
    expect(last).toMatchObject({ ok: false, triesLeft: 0 });
    expect((await checkPin(p.id, "2468", t0 + 1000)).ok).toBe(false); // still locked
    expect((await checkPin(p.id, "2468", t0 + 31_000)).ok).toBe(true);
    expect((await db().profiles.get(p.id))?.pinFailures).toBe(0);
  });
});

describe("join codes", () => {
  it("normalises and validates codes without ambiguous characters", () => {
    expect(normaliseJoinCode(" ab c2d3 ")).toBe("ABC2D3");
    expect(JOIN_CODE_RE.test("ABC2D3")).toBe(true);
    expect(JOIN_CODE_RE.test("ABC0D1")).toBe(false); // 0 and 1 are never issued
  });
});
