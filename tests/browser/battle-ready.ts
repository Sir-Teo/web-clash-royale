import { expect, type Page } from "@playwright/test";

// Both an idle lobby and a finished intro report blocking=false. Wait for
// the requested screen too, including when the AI is still downloading.
export async function waitForOpening(
  page: Page,
  timeout = 60000,
  screen: "battle" | "replay" = "battle",
) {
  await expect
    .poll(
      () => page.evaluate(() => {
        const state = (window as any).__arena?.state;
        return { screen: state?.screen, blocking: state?.intro.blocking };
      }),
      { timeout },
    )
    .toEqual({ screen, blocking: false });
}

// Practice tests can inspect the initial deal during the intro.
export async function waitForBattle(page: Page) {
  await expect(page.locator("body")).toHaveClass(/in-battle/);
}
