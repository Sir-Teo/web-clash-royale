import { test, expect } from "@playwright/test";
import { expectedEffects } from "./native-assets";

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: "block" });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("browser-royale.profile.v1",
      JSON.stringify({ version: 1, seenTutorial: true, sound: false }));
  });
});

test("shows a visible, focused retry when WebGL creation fails", async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith("webgl") ? null : Reflect.apply(get, this, [type, ...args]);
    } as typeof get;
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("WebGL");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeInViewport();
  await expect(retry).toBeFocused();
  await expect(page.locator("#battle-button")).toHaveCount(0);
});

test("renders past the evolved Inferno Dragon relock after seeking", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator("#replay-file").setInputFiles("tests/fixtures/inferno-relock.json");
  await page.getByRole("button", { name: "Watch shared replay", exact: true }).click();
  await page.getByRole("button", { name: "Pause replay", exact: true }).click();
  await page.waitForFunction(() => (window as any).__arena.state.loadedEffects > 0);
  const slider = page.getByRole("slider", { name: "Replay timeline" });
  await slider.fill("52");
  await expect(slider).not.toHaveAttribute("aria-busy", "true");
  await page.getByRole("button", { name: "Resume replay", exact: true }).click();
  await page.waitForFunction(() => (window as any).__arena.state.time > 22);
  expect(errors).toEqual([]);
});

test("retries missing projectile art without losing the other effects", async ({ page }) => {
  let requests = 0;
  await page.route("**/evo_hunter_net_projectile.png", route => {
    requests++;
    return route.abort();
  });
  await page.goto("/");
  await page.locator("#battle-button").click();
  await expect.poll(() => page.evaluate(() => (window as any).__arena.state.loadedEffects),
    { timeout: 30000 }).toBe(expectedEffects - 1);
  expect(requests).toBe(2);
});
