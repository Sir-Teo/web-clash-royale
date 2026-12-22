import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test("the arena sharpens when a page zoom raises the pixel density", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Phones keep one density");
  const ratio = () => page.evaluate(() => (window as any).__arena?.state.renderPixelRatio);
  const canvas = () => page.locator("#arena-canvas canvas").evaluate((c: HTMLCanvasElement) => [c.width, c.clientWidth]);
  await page.goto("/");
  await expect.poll(ratio).toBe(1);
  const session = await page.context().newCDPSession(page);
  // Zooming to 200% leaves half the CSS pixels, each covering twice the screen.
  const { width, height } = page.viewportSize()!;
  const zoom = (deviceScaleFactor: number) => session.send("Emulation.setDeviceMetricsOverride", {
    width: Math.round(width / deviceScaleFactor), height: Math.round(height / deviceScaleFactor),
    deviceScaleFactor, mobile: false,
  });
  for (const density of [2, 1, 1.5]) {
    await zoom(density);
    await expect.poll(ratio).toBe(density);
    const [pixels, width] = await canvas();
    expect(Math.abs(pixels - width * density)).toBeLessThanOrEqual(1);
  }
});
