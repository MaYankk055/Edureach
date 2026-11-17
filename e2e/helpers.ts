import { expect, type Page } from "@playwright/test";

const NEXT = /^(Next|आगे|આગળ)$/;

/** Guest onboarding through every step. Returns once the home screen is shown. */
export async function onboardGuest(
  page: Page,
  opts: { lang?: string; name?: string; grade?: string; pin?: string | null } = {},
) {
  const { lang = "English", name = "Asha", grade = "Class 7", pin = null } = opts;
  await page.goto("/login");
  await page.getByRole("button", { name: /Start without an account/ }).click();
  await page.getByRole("radio", { name: lang }).click();
  await page.getByRole("button", { name: NEXT }).click();
  await page.getByRole("textbox").fill(name);
  await page.getByRole("button", { name: NEXT }).click();
  await page.getByRole("radio").first().click(); // picture
  await page.getByRole("radio", { name: grade }).click();
  await page.getByRole("button", { name: /CBSE/ }).click();
  if (pin) {
    await typePin(page, pin);
    await typePin(page, pin);
  } else {
    await page.getByRole("button", { name: /No PIN|अभी PIN नहीं|હમણાં PIN નહીં/ }).click();
  }
  await page.getByRole("button", { name: /don't have one|कोड नहीं है|કોડ નથી/ }).click();
  await expect(page).toHaveURL(/\/home$/);
}

export async function typePin(page: Page, pin: string) {
  const pad = page.getByRole("group").last();
  for (const d of pin) await pad.getByRole("button", { name: d, exact: true }).click();
}
