import { expect, type Page } from "@playwright/test";
import { CARD_MAP, type CardId } from "../../src/game/cards";

// Double Elixir starts at zero. Wait for the actual hand and meter so
// speed changes, pausing and different openings all use the same input.
export async function deployPracticeTroop(page: Page) {
  const state = () => page.evaluate(() => (window as any).__arena.state);
  let slot = -1;
  let before = 0;
  await expect.poll(async () => {
    const { hand, elixir, actions } = await state();
    before = actions;
    slot = hand.findIndex((id: CardId) =>
      CARD_MAP[id].kind === "troop" && CARD_MAP[id].cost <= elixir);
    return slot;
  }, { timeout: 20000 }).toBeGreaterThanOrEqual(0);
  await page.mouse.move(0, 0);
  await page.keyboard.press(String(slot + 1));
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await state()).actions).toBeGreaterThan(before);
}
