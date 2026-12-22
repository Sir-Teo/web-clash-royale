import { expect, test, type Page } from "@playwright/test";
import { STARTER_DECK } from "../../src/game/cards";
import { launchPeerBrowser } from "./peer-browser";

test.use({ serviceWorkers: "block", actionTimeout: 20000 });
const screen = (page: Page) => page.evaluate(() => (window as any).__arena?.state.screen);

test("a friend who connects during a replay is still there afterwards", async ({ page: guest, browser, browserName, baseURL }, info) => {
  test.setTimeout(150000);
  const counterpart = await launchPeerBrowser(browserName);
  const context = await (counterpart ?? browser).newContext({ ...info.project.use, baseURL, serviceWorkers: "block" } as any);
  const host = await context.newPage();
  try {
    for (const [page, name] of [[host, "Blue King"], [guest, "Red King"]] as const) {
      await page.addInitScript(({ name, deck }) => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
        version: 1, name, deck, sound: false, music: false, seenTutorial: true,
        history: [{
          id: 42, date: "2026-11-01T00:00:00Z", mode: "classic", winner: "red", crowns: [0, 0],
          replay: { version: 5, seed: 1, mode: "classic", deck, enemyDeck: deck, actions: [], duration: 3000 },
        }],
      })), { name, deck: STARTER_DECK });
      await page.goto("/");
      await expect.poll(() => screen(page), { timeout: 60000 }).toBe("lobby");
      await page.locator("#friend-button").click();
    }
    await host.locator("#create-peer").click();
    await expect(host.locator("#peer-share")).toHaveValue(/^CR1\./, { timeout: 20000 });
    await guest.locator("#peer-invite").fill(await host.locator("#peer-share").inputValue());
    await guest.locator('#peer-join-form button[type="submit"]').click();
    await expect(guest.locator("#peer-share")).toHaveValue(/^CR1\./, { timeout: 20000 });
    const reply = await guest.locator("#peer-share").inputValue();

    // The guest passes the time with a replay before the host pastes the reply.
    await guest.keyboard.press("Escape");
    await guest.getByRole("button", { name: "Battle log", exact: true }).click();
    await guest.locator("[data-replay]").click();
    await expect.poll(() => screen(guest)).toBe("replay");
    await host.locator("#peer-reply").fill(reply);
    await host.locator('#peer-accept-form button[type="submit"]').click();
    await expect(host.locator("#room-ready")).toBeEnabled({ timeout: 20000 });
    await expect(guest.locator("#toast")).toContainText("Your friend connected");
    expect(await screen(guest)).toBe("replay");

    await guest.locator("#replay-exit").click();
    await expect(guest.locator("#room-ready")).toBeEnabled();
    await expect(guest.locator(".room-player.blue")).toContainText("Blue King");
    await expect(host.locator("#room-ready")).toBeEnabled();
    await guest.locator("#room-ready").click();
    await expect(host.locator(".room-player.red")).toContainText("Ready for battle");
  } finally {
    await context.close();
    await counterpart?.close();
  }
});
