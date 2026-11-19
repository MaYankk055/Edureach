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
  test.setTimeout(90_000); // 18 screens, each scanned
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

test("dark mode: switches from the top bar, survives a reload, and every screen passes WCAG AA", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/login");
  // Retry the tap: the first one can land before React has hydrated the button.
  await expect(async () => {
    await page.getByRole("button", { name: "Switch to dark mode" }).click({ timeout: 2000 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark", { timeout: 1000 });
  }).toPass();
  await scan(page);
  await onboardGuest(page);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  for (const path of [
    "/home",
    "/courses",
    "/practice",
    "/tutor",
    "/quiz",
    "/badges",
    "/downloads",
    "/settings",
    "/family",
    "/teach",
    "/privacy",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await scan(page);
  }
  // Settings offers "same as phone" and light; light switches back.
  await page.goto("/settings");
  await page.locator("label", { hasText: /^Light$/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("dark mode follows the phone when no choice is made", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark" });
  const page = await ctx.newPage();
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await ctx.close();
});
