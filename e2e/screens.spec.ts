// Review screenshots, skipped unless SHOTS_DIR is set:
//   SHOTS_DIR=./shots pnpm exec playwright test e2e/screens.spec.ts
import { test } from "@playwright/test";

const OUT = process.env.SHOTS_DIR ?? "";
test.skip(!OUT, "set SHOTS_DIR to capture screenshots");

test("capture key screens", async ({ page }) => {
  await page.goto("/welcome");
  await page.getByText("हिन्दी", { exact: true }).click();
  await page.screenshot({ path: `${OUT}/1-welcome-hi.png` });
  await page.locator('a[href="/onboarding"]').click();
  await page.getByRole("textbox").fill("Asha");
  await page.locator('button[type="submit"]').click();
  await page.getByRole("radio").nth(5).click();
  await page.screenshot({ path: `${OUT}/2-grade-hi.png` });
  await page.getByRole("radio").nth(4).click();
  await page.getByRole("radio").first().click();
  await page.screenshot({ path: `${OUT}/3-pin-hi.png` });
  await page.getByTestId("pin-skip").click();
  await page.getByTestId("class-skip").click();
  await page.waitForURL(/home/);
  await page.screenshot({ path: `${OUT}/4-home-hi.png`, fullPage: true });
  await page.getByRole("button", { name: "मेन्यू" }).click();
  await page.screenshot({ path: `${OUT}/5-drawer-hi.png` });
  await page.keyboard.press("Escape");
  await page.goto("/onboarding");
  await page.getByRole("textbox").fill("Ravi");
  await page.locator('button[type="submit"]').click();
  await page.getByRole("radio").nth(2).click();
  await page.getByRole("radio").nth(8).click();
  await page.getByRole("radio").nth(1).click();
  await page.getByTestId("pin-skip").click();
  await page.getByTestId("class-skip").click();
  await page.waitForURL(/home/);
  await page.goto("/profiles");
  await page.screenshot({ path: `${OUT}/6-profiles.png` });
  await page.goto("/login");
  await page.screenshot({ path: `${OUT}/7-login.png` });
});
