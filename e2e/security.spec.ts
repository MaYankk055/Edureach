import { expect, test } from "@playwright/test";
import { onboardGuest } from "./helpers";

/** Phase 7: security headers are sent and no page breaks the Content-Security-Policy. */
test("security headers are present", async ({ request }) => {
  const res = await request.get("/login");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("default-src 'self'");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["content-security-policy"]).toContain("object-src 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["cross-origin-opener-policy"]).toBe("same-origin");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("no Content-Security-Policy violations across the main screens", async ({ page }) => {
  test.setTimeout(90_000);
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) =>
      console.error(`Refused to load (CSP): ${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  await onboardGuest(page, { grade: "Class 6" });
  for (const path of [
    "/home",
    "/courses",
    "/tutor",
    "/quiz",
    "/summary",
    "/downloads",
    "/badges",
    "/class-board",
    "/settings",
    "/family",
    "/teach",
    "/admin",
    "/review",
    "/privacy",
  ]) {
    await page.goto(path);
    // Pages keep background work going (sync timers), so "network idle" never comes; give each
    // screen a moment to load its data instead.
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await page.waitForTimeout(400);
  }
  expect(violations).toEqual([]);
});

test("API routes refuse oversized bodies before parsing them", async ({ request }) => {
  const big = JSON.stringify({ tool: "tutor", pad: "x".repeat(1_700_000) });
  const ai = await request.post("/api/ai", {
    data: big,
    headers: { "content-type": "application/json" },
  });
  expect(ai.status()).toBe(413);
  const sync = await request.post("/api/sync/mastery", {
    data: JSON.stringify({ profileId: "x".repeat(5000) }),
    headers: { "content-type": "application/json" },
  });
  expect(sync.status()).toBe(400);
});
