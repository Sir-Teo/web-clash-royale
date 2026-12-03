import { test, expect } from "@playwright/test";

test("phone shares a usable invite code from a localhost game", async ({
  page,
}, info) => {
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
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        (window as any).__sharedInvite = data;
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 300 });
  await page.goto("/");
  await page.locator("#friend-button").click();
  await page.getByRole("button", { name: "Create an invite" }).click();
  const field = page.locator("#peer-share");
  await expect(field).toHaveValue(/^CR1\./, { timeout: 30000 });
  await expect(page.locator('label[for="peer-share"]')).toHaveText(
    "INVITE CODE",
  );
  await expect(page.locator(".room-note")).toContainText(
    "computer's Wi-Fi address",
  );
  await page.screenshot({ path: info.outputPath("peer-share.png") });
  const code = await field.inputValue();
  await page.getByRole("button", { name: "Share invite" }).click();
  const shared = await page.evaluate(() => (window as any).__sharedInvite);
  expect(shared.text).toBe(code);
  expect(shared.url).toBeUndefined();

  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: () => Promise.reject(new Error("Native sharing failed")),
    });
  });
  const share = page.getByRole("button", { name: "Share invite" });
  const feedback = page.locator("#peer-share-status");
  await share.click();
  await expect(feedback).toHaveText("Could not share. Copy the invite instead.");
  await expect(feedback).toBeInViewport({ ratio: 1 });
  await expect(share).toBeFocused();
  await expect(field).toHaveValue(code);

  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async () => {},
    });
  });
  await share.click();
  await expect(feedback).toBeEmpty();

  const delayedShare = await page.evaluateHandle(() => {
    let rejectShare: () => void;
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: () => new Promise<never>((_, reject) => {
        rejectShare = () => reject(new Error("Native sharing failed"));
      }),
    });
    return () => rejectShare();
  });
  await share.click();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.locator("#arena-settings").click();
  await delayedShare.evaluate((reject) => reject());
  await delayedShare.dispose();
  await expect(page.getByRole("dialog")).toHaveAccessibleName(
    "Make yourself at home",
  );
  await expect(page.locator("#toast")).not.toHaveClass(/visible/);
});

test("Wi-Fi HTTP invite copies without the secure clipboard API", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({ version: 1, seenTutorial: true, sound: false }),
    );
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined,
    });
    document.addEventListener("copy", () => {
      const source = document.activeElement as HTMLTextAreaElement;
      (window as any).__copiedInvite = source.value.slice(
        source.selectionStart,
        source.selectionEnd,
      );
    });
  });
  await page.setViewportSize({ width: 320, height: 300 });
  await page.goto("/");
  await page.locator("#friend-button").click();
  await page.getByRole("button", { name: "Create an invite" }).click();
  const field = page.locator("#peer-share");
  await expect(field).toHaveValue(/^CR1\./, { timeout: 30000 });
  const code = await field.inputValue();
  await expect(page.locator("#share-peer")).toHaveCount(0);
  const copy = page.getByRole("button", { name: "Copy invite" });
  const feedback = page.locator("#peer-share-status");
  await copy.click();
  await expect(feedback).toHaveText("Copied. Send it to your friend.");
  await expect(feedback).toBeInViewport({ ratio: 1 });
  await expect(copy).toBeInViewport({ ratio: 1 });
  await expect(copy).toBeFocused();
  expect(await page.evaluate(() => (window as any).__copiedInvite)).toBe(code);
  await page.evaluate(() => {
    document.execCommand = () => false;
  });
  await copy.click();
  await expect(feedback).toHaveText("Selected. Use your browser’s Copy action.");
  await expect(feedback).toBeInViewport({ ratio: 1 });
  await expect(field).toBeInViewport({ ratio: 1 });
  await expect(field).toBeFocused();
  await expect(page.locator("#toast")).not.toHaveClass(/visible/);
  expect(
    await field.evaluate((element: HTMLTextAreaElement) =>
      element.value.slice(element.selectionStart, element.selectionEnd),
    ),
  ).toBe(code);
  await page.screenshot({ path: info.outputPath("compact-peer-copy.png") });

  const delayedCopy = await page.evaluateHandle(() => {
    let rejectCopy: () => void;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: () =>
          new Promise<never>((_, reject) => {
            rejectCopy = () =>
              reject(new DOMException("Denied", "NotAllowedError"));
          }),
      },
    });
    return () => rejectCopy();
  });
  await copy.click();
  await page.keyboard.press("Tab");
  const reply = page.getByLabel("PASTE THEIR REPLY");
  await expect(reply).toBeFocused();
  await reply.pressSequentially("CR1.draft");
  const scrollBefore = await reply.evaluate(
    (element) => element.closest(".modal")!.scrollTop,
  );
  await delayedCopy.evaluate((reject) => reject());
  await delayedCopy.dispose();
  await expect(feedback).toHaveText("Select and copy the text above.");
  await expect(reply).toBeFocused();
  await expect(reply).toHaveValue("CR1.draft");
  expect(
    await reply.evaluate((element) => element.closest(".modal")!.scrollTop),
  ).toBe(scrollBefore);
});
