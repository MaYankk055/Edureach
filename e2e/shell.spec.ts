import { expect, test } from "@playwright/test";
import { onboardGuest } from "./helpers";

test("phone: drawer opens, navigates, and the bottom tabs are shown", async ({ page }, info) => {
  test.skip(info.project.name !== "android", "phone layout only");
  await onboardGuest(page);
  await expect(page.getByRole("navigation", { name: "Quick menu" })).toBeVisible();
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Chapter Notes" }).click();
  await expect(page).toHaveURL(/\/summary$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Chapter Notes is being built");
});

test("desktop: sidebar and tutor history column are shown", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop layout only");
  await onboardGuest(page);
  await page.getByRole("complementary").getByRole("link", { name: "Ask Tutor" }).click();
  await expect(page).toHaveURL(/\/tutor$/);
  await expect(page.getByRole("region", { name: "Ask Tutor" })).toBeVisible();
  await expect(page.getByText("Your questions will show here")).toBeVisible();
});

test("the app reopens offline after the first visit (airplane mode)", async ({ page, context }) => {
  await onboardGuest(page);
  // Wait until the service worker controls the page and has precached the shell.
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r));
    }
    return reg.active?.state;
  });
  await page.reload();
  await context.setOffline(true);
  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Namaste, Asha!");
  await expect(page.getByRole("status").filter({ hasText: "You are offline" })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
  await context.setOffline(false);
});
