import { beforeEach, expect, it, vi } from "vitest";
import { STARTER_DECK } from "../src/game/cards";
import { emptyInventory, milestones, recoverInventory, validInventory } from "../src/game/collection";
import { exportProgress, importProgress, loadProfile, PROFILE_STORAGE_KEY, readSavedProfile, repairTimers, saveEmotePreference } from "../src/game/profile";
import { unlockRemaining, unlockSeconds } from "../src/game/progression";

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  });
});
const store = (extra: object) =>
  data.set(PROFILE_STORAGE_KEY, JSON.stringify({ ...loadProfile(), ...extra }));
const claimed = milestones.slice(0, 3).map(m => m.at);

it("keeps the collection when a save contains a card this build does not know", () => {
  store({ inventory: {
    ...emptyInventory(), gems: 5000, bank: 70, claimed: [...claimed, 123456789],
    levels: { knight: 5 }, copies: { archers: 40, "future-card": 3 }, mastery: { "knight/Gone": 2 },
  } });
  expect(readSavedProfile()).toBeNull();
  saveEmotePreference(loadProfile(), true);
  // The next save must be complete, so other tabs accept it.
  const saved = readSavedProfile();
  expect(saved?.emotesMuted).toBe(true);
  expect(saved?.inventory).toMatchObject({
    gems: 5000, bank: 70, claimed, levels: { knight: 5 }, copies: { archers: 40 },
  });
  expect(saved?.inventory?.copies).not.toHaveProperty("future-card");
});

it("limits a count that became too high instead of resetting it", () => {
  const bag = recoverInventory({ ...emptyInventory(), levels: { knight: 999 }, collectionClaimed: 1e9 })!;
  expect(validInventory(bag)).toBe(true);
  expect(bag.levels.knight).toBeGreaterThan(5);
  expect(validInventory({ ...bag, levels: { knight: bag.levels.knight! + 1 } })).toBe(false);
  expect(bag.collectionClaimed).toBeGreaterThan(5);
  expect(validInventory({ ...bag, collectionClaimed: bag.collectionClaimed! + 1 })).toBe(false);
});

it("survives any damaged field and leaves a sound inventory unchanged", () => {
  const sound = { ...emptyInventory(), gems: 12, crystals: 3, claimed, shop: { day: 5, slots: [1] } };
  expect(recoverInventory(sound)).toEqual(sound);
  for (const field of [...Object.keys(sound), "equipped", "roadChoices", "lessonChests", "opponentTower"])
    for (const value of [null, -1, 1.5, "x", [], [null], {}, { x: null }, true]) {
      const bag = recoverInventory({ ...sound, [field]: value });
      expect(validInventory(bag), `${field}: ${JSON.stringify(value)}`).toBe(true);
    }
  for (const value of [undefined, null, 4, []]) expect(recoverInventory(value)).toBeUndefined();
});

it("resets only the deck that holds an unknown card", () => {
  const { decks } = loadProfile();
  const own = [...STARTER_DECK].reverse();
  store({ decks: [["future-card", ...STARTER_DECK.slice(1)], own, decks[2]], activeDeck: 1, deck: own });
  expect(loadProfile()).toMatchObject({ decks: [decks[0], own, decks[2]], activeDeck: 1, deck: own });
  expect(readSavedProfile()).toBeNull();
});

it("clears recordings kept for a newer build when a backup replaces the profile", () => {
  const current = loadProfile();
  const backup = importProgress(exportProgress(current));
  current.deferredHistory = [{} as never];
  Object.assign(current, backup);
  expect(current.deferredHistory).toBeUndefined();
});

it("restarts a timer that a corrected clock left years away", () => {
  const now = Date.UTC(2026, 11, 22), later = Date.UTC(2036, 0, 1);
  const p = loadProfile();
  const slot = { index: 0, arena: 1, roll: 1 };
  while (!unlockSeconds(slot)) slot.index++;
  const wait = unlockSeconds(slot) * 1000;
  p.chests = [{ ...slot, readyAt: later }, { ...slot, readyAt: now + 5000 }, "gold"];
  p.inventory = { ...emptyInventory(), lessonChests: [0, later], shop: { day: later / 86400000, slots: [2] } };
  expect(repairTimers(p, now)).toBe(true);
  expect(p.chests).toEqual([{ ...slot, readyAt: now + wait }, { ...slot, readyAt: now + 5000 }, "gold"]);
  expect(unlockRemaining(p.chests[0], now)).toBe(wait / 1000);
  expect(p.inventory.lessonChests![0]).toBe(0);
  expect(p.inventory.lessonChests![1]).toBeLessThan(later);
  // Today's offers that were taken stay taken.
  expect(p.inventory.shop).toEqual({ day: now / 86400000, slots: [2] });
  expect(readSavedProfile()?.chests).toEqual(p.chests);
  expect(repairTimers(p, now)).toBe(false);
});
