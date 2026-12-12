import { expect, test } from "@playwright/test";

test.use({
  storageState: { cookies: [], origins: [] },
  serviceWorkers: "block",
});

test("viewport and adaptive resolution changes draw the arena before presenting the resized canvas", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
      }),
    );
  });
  await page.goto("/");
  await page.waitForFunction(() => (window as any).__arena?.renderedFrames > 1);
  await page.screenshot({ path: info.outputPath("lobby.png") });
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      "#arena-canvas canvas",
    )!;
    const gl = canvas.getContext("webgl2")!;
    const log: { width: number; height: number; drawn: boolean }[] = [];
    (window as any).__sizeLog = log;
    let drew = false;
    for (const method of [
      "drawElements",
      "drawArrays",
      "drawElementsInstanced",
      "drawArraysInstanced",
    ]) {
      const draw = (gl as any)[method].bind(gl);
      (gl as any)[method] = (...args: number[]) => {
        drew = true;
        return draw(...args);
      };
    }
    // Assigning a WebGL canvas dimension clears its pixels. A redraw in a
    // later task can leave a transparent arena visible for an entire frame.
    const descriptor = Object.getOwnPropertyDescriptor(
      HTMLCanvasElement.prototype,
      "height",
    )!;
    Object.defineProperty(canvas, "height", {
      get: descriptor.get,
      set(value) {
        descriptor.set!.call(canvas, value);
        drew = false;
        queueMicrotask(() =>
          log.push({
            width: canvas.width,
            height: canvas.height,
            drawn: drew,
          }),
        );
      },
    });
    // Limit animation callbacks so even a fast machine requests lower resolution.
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) =>
      request(() => window.setTimeout(() => fn(performance.now()), 100));
  });
  await page.locator("#battle-button").click();
  await page.waitForFunction(
    () => {
      const s = (window as any).__arena.state;
      return s.time > 0 && s.renderPixelRatio < 1;
    },
    null,
    { polling: 100, timeout: 30000 },
  );
  await page.screenshot({ path: info.outputPath("battle.png") });
  await page.locator("#pause-button").click();
  await expect(page.locator("#resume-button")).toBeVisible();
  const count = await page.evaluate(() => (window as any).__sizeLog.length);
  await page.setViewportSize({ width: 740, height: 360 });
  await page.waitForFunction(
    (count) => (window as any).__sizeLog.length > count,
    count,
    { polling: 100 },
  );
  const sizes = await page.evaluate(() => (window as any).__sizeLog);
  console.log("Arena resizes", JSON.stringify(sizes));
  expect(count).toBeGreaterThan(0);
  expect(sizes.filter((s: { drawn: boolean }) => !s.drawn)).toEqual([]);
  await page.locator("#resume-button").click();
  await page.waitForFunction(() => !(window as any).__arena.state.paused);
  await page.screenshot({ path: info.outputPath("landscape.png") });
});
