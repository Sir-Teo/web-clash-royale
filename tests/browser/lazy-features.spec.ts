import { expect, test, type Page } from "@playwright/test";
import { expectedCards } from "./native-assets";

test.use({ serviceWorkers: "block" });

const feature = /\/(ai|card-details)(?:\.ts|-[\w-]+\.js)(?:\?.*)?$/;
const battle = (page: Page) => page.locator("#battle-button");
const details = (page: Page) => page.locator("#deck-preview [data-card-info]").first();
async function openLobby(page: Page) {
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1",
    JSON.stringify({ version: 1, name: "Scout", sound: false, music: false, seenTutorial: true })));
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => (window as any).__arena?.state.loadedCards),
    { timeout: 60000 }).toBe(expectedCards);
}

for (const name of ["ai", "card-details"] as const) {
  const action = name === "ai" ? battle : details;
  const label = name === "ai" ? "the opponent" : "card details";

  test(`a delayed ${name} request cannot replace a newer screen`, async ({ page }) => {
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    const requests: string[] = [];
    await page.route(feature, async route => {
      requests.push(route.request().url());
      await hold;
      const response = await route.fetch();
      // Observe evaluation in the application realm. Importing from the test
      // itself would request the module twice on WebKit.
      const body = await response.text() + '\ndocument.body.dataset.featureReady = "true";';
      await route.fulfill({ response, body });
    });
    try {
      await openLobby(page);
      expect(requests).toEqual([]);
      await action(page).click();
      if (name === "ai") {
        await expect(page.getByRole("dialog", { name: "Preparing opponent" })).toBeVisible();
        await page.locator("#cancel-ai").click();
      } else {
        await expect(page.locator("#toast")).toHaveText("Loading " + label + "…");
      }
      await expect.poll(() => requests.length).toBe(1);
      expect(requests[0]).toContain("/" + name);
      await expect(page.locator("body")).not.toHaveClass(/in-battle/);
      await page.getByRole("button", { name: `Cards ${expectedCards}`, exact: true }).click();
      const title = await page.locator("#modal-title").innerText();
      release();
      await expect(page.locator("body")).toHaveAttribute("data-feature-ready", "true");
      await expect(page.locator("#modal-title")).toHaveText(title);
      await expect(page.locator("body")).not.toHaveClass(/in-battle/);
      await page.getByRole("button", { name: "Close dialog", exact: true }).click();
      await action(page).click();
      if (name === "ai") await expect(page.locator("body")).toHaveClass(/in-battle/);
      else await expect(page.locator(".card-detail")).toBeVisible();
      expect(requests).toHaveLength(1);
    } finally {
      release();
    }
  });

  test(`a failed ${name} download keeps the lobby usable`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route(feature, route => route.abort());
    await openLobby(page);
    await action(page).click();
    if (name === "ai") {
      await expect(page.getByRole("dialog", { name: "Opponent unavailable" })).toBeVisible();
      await expect(page.locator("#retry-ai")).toBeEnabled();
      await page.locator("#cancel-ai").click();
    } else {
      await expect(page.locator("#toast")).toContainText("Couldn’t load " + label);
    }
    await expect(page.locator("body")).not.toHaveClass(/in-battle/);
    await page.getByRole("button", { name: `Cards ${expectedCards}`, exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(errors).toEqual([]);
  });
}
