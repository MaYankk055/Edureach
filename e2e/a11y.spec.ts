import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { onboardGuest } from "./helpers";

async function scan(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

test("sign-in screen has no WCAG 2.1 AA violations", async ({ page }) => {
  await page.goto("/login");
  await scan(page);
});

test("onboarding and every screen (in Hindi) have no WCAG 2.1 AA violations", async ({ page }) => {
  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await scan(page);
  await onboardGuest(page, { lang: "हिन्दी", name: "आशा", grade: "कक्षा 4" });
  await scan(page);
  for (const path of [
    "/home",
    "/tutor",
    "/homework",
    "/quiz",
    "/summary",
    "/photo",
    "/downloads",
    "/badges",
    "/class-board",
    "/settings",
    "/profiles",
    "/courses",
    "/review",
    "/family",
    "/teach",
    "/admin",
    "/privacy",
    "/terms",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await scan(page);
  }
});
