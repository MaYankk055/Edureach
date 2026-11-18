import { expect, test } from "@playwright/test";
import { onboardGuest, typePin } from "./helpers";

test("guest onboarding in Hindi shows a Hindi home that survives a reload", async ({ page }) => {
  await onboardGuest(page, { lang: "हिन्दी", name: "आशा", grade: "कक्षा 4" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("नमस्ते, आशा!");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("नमस्ते, आशा!");
});

test("guest onboarding in Gujarati", async ({ page }) => {
  await onboardGuest(page, { lang: "ગુજરાતી", name: "મીરા", grade: "ધોરણ 6" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("નમસ્તે, મીરા!");
});

test("a malformed class code is rejected on the sign-in screen", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: /Class code/ }).fill("AB1");
  await page.getByRole("button", { name: /Start without an account/ }).click();
  await expect(page.getByText(/Class codes have 6 letters/)).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("siblings: a PIN protects a profile and a wrong PIN is counted once", async ({ page }) => {
  await onboardGuest(page, { name: "Ravi", pin: "2468" });
  await page.getByRole("button", { name: /Learner menu/ }).click();
  await page.getByRole("menuitem", { name: "Switch learner" }).click();
  await expect(page).toHaveURL(/\/profiles$/);

  await page.getByRole("button", { name: /Ravi/ }).click();
  await typePin(page, "1111");
  await expect(page.getByText("Wrong PIN. 4 tries left.")).toBeVisible();
  await typePin(page, "2468");
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Namaste, Ravi!");
});

test("changing the language on Home switches the whole interface", async ({ page }) => {
  await onboardGuest(page);
  await page
    .getByRole("combobox", { name: /Language/ })
    .last()
    .selectOption("gu");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("નમસ્તે, Asha!");
});

test("settings: high contrast applies to the page", async ({ page }) => {
  await onboardGuest(page);
  await page.goto("/settings");
  await page.getByText("High contrast").click();
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
});

test("the start page signs in a first-time visitor and sends a returning learner to Home", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Start without an account/ })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  await onboardGuest(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { name: /Namaste, Asha/ })).toBeVisible();
});
