import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function guestOnboard(
  page: Page,
  opts: { name: string; lang: "English" | "हिन्दी" | "ગુજરાતી"; pin?: string },
) {
  await page.goto("/");
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByText(opts.lang, { exact: true }).click();
  await page.locator('a[href="/onboarding"]').click();
  await page.getByRole("textbox").fill(opts.name);
  await page.locator('button[type="submit"]').click();
  await page.getByRole("radio").first().click(); // avatar
  await page.getByRole("radio").nth(4).click(); // Class 4 (index 0 = Basics)
  await page.getByRole("radio").first().click(); // CBSE
  if (opts.pin) {
    for (const round of [0, 1]) {
      for (const d of opts.pin) await page.getByRole("button", { name: d, exact: true }).click();
      // Wait until the keypad has cleared and moved to the confirm round.
      if (round === 0)
        await expect(page.locator('[role="status"][aria-label$=": 0/4"]')).toBeVisible();
    }
  } else {
    await page.getByTestId("pin-skip").click();
  }
  await page.getByTestId("class-skip").click();
  await expect(page).toHaveURL(/\/home$/);
}

test("guest onboarding in Hindi lands on a Hindi home screen with the name label", async ({
  page,
}) => {
  await guestOnboard(page, { name: "Asha", lang: "हिन्दी" });
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.getByText("आप क्या करना चाहते हैं?")).toBeVisible();
  await expect(page.getByText("Asha")).toBeVisible();
  await expect(page.getByText("अपनी प्रगति ऑनलाइन सेव करें")).toBeVisible();
});

test("Gujarati onboarding uses Gujarati UI", async ({ page }) => {
  await guestOnboard(page, { name: "Meera", lang: "ગુજરાતી" });
  await expect(page.locator("html")).toHaveAttribute("lang", "gu");
  await expect(page.getByText("તમે શું કરવા માંગો છો?")).toBeVisible();
});

test("a profile PIN is required after switching, and a wrong PIN is refused", async ({ page }) => {
  await guestOnboard(page, { name: "Ravi", lang: "English", pin: "2468" });
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Switch learner" }).click();
  await expect(page).toHaveURL(/\/profiles$/);
  await page.getByRole("button", { name: /Ravi/ }).click();
  for (const d of "1111") await page.getByRole("button", { name: d, exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Wrong PIN" })).toHaveText(
    "Wrong PIN. 4 tries left.",
  );
  for (const d of "2468") await page.getByRole("button", { name: d, exact: true }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test("the app shell reopens in airplane mode after the first visit", async ({ page, context }) => {
  await guestOnboard(page, { name: "Asha", lang: "English" });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Give the service worker time to finish precaching the shell.
  await page.waitForFunction(async () => (await caches.keys()).length > 0);
  await page.reload(); // let the SW control the page
  await context.setOffline(true);
  await page.goto("/home");
  await expect(page.getByText("What do you want to do?")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Offline" })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await context.setOffline(false);
});

test("key screens have no automatically detectable WCAG 2.1 AA violations", async ({ page }) => {
  await page.goto("/welcome");
  const scan = async () =>
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze()
    ).violations;
  expect(await scan()).toEqual([]);
  await guestOnboard(page, { name: "Asha", lang: "English" });
  expect(await scan()).toEqual([]);
  await page.goto("/settings");
  expect(await scan()).toEqual([]);
});
