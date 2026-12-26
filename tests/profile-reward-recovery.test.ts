import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  emptyInventory,
  finishLesson,
  recoverInventory,
  shopOffers,
  validInventory,
} from "../src/game/collection";
import {
  exportProgress,
  importProgress,
  loadProfile,
  readSavedProfile,
  saveProfile,
  updateInventory,
} from "../src/game/profile";

let stored: string | null;
beforeEach(() => {
  stored = null;
  vi.stubGlobal("localStorage", {
    getItem: () => stored,
    setItem: (_: string, value: string) => {
      stored = value;
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

it("keeps known purchases when a daily shop contains a duplicate or unknown slot", () => {
  const p = loadProfile();
  const free = shopOffers(p).find((o) => o.slot === 0)!;
  const day = free.day;
  p.inventory = {
    ...emptyInventory(),
    shop: { day, slots: [0, 0, 9, -1, 2] },
  };
  saveProfile(p);
  expect(readSavedProfile()).toBeNull();
  expect(() => importProgress(exportProgress(p))).toThrow(/invalid progress/);

  const recovered = loadProfile();
  expect(recovered.inventory?.shop).toEqual({ day, slots: [0, 2] });
  expect(
    updateInventory(recovered, { type: "shop", token: free.token }),
  ).toBeNull();
  expect(shopOffers(recovered, day + 1).find((o) => o.slot === 0)?.sold).toBe(
    false,
  );
  saveProfile(recovered);
  expect(readSavedProfile()?.inventory?.shop).toEqual(
    recovered.inventory?.shop,
  );
});

it("keeps earned lesson rewards if a later build adds another lesson", () => {
  const p = loadProfile();
  p.inventory = {
    ...emptyInventory(),
    lessonChests: [0, 0, 123456, 789123],
    lessonNameConfirmed: true,
    levels: { knight: 1 },
  };
  saveProfile(p);
  expect(readSavedProfile()).toBeNull();
  expect(() => importProgress(exportProgress(p))).toThrow(/invalid progress/);
  const recovered = loadProfile();
  expect(recovered.inventory?.lessonChests).toEqual([0, 0, 123456]);
  expect(finishLesson(recovered, 1)).toBeUndefined();
  expect(
    updateInventory(recovered, { type: "lessonChest", id: 3 }),
  ).toBeTruthy();
  expect(readSavedProfile()?.inventory?.lessonChests).toEqual([0, 0, 0]);
});

it("does not reassign a later lesson timer to an earlier damaged entry", () => {
  const recovered = recoverInventory({
    ...emptyInventory(),
    lessonChests: [0, null, 567],
  });
  expect(validInventory(recovered)).toBe(true);
  expect(recovered?.lessonChests).toEqual([0]);
});

it.each([
  { rankedWins: -1 },
  { rankedWins: 1.5 },
  { rankedWins: 4 },
  { expandedHistory: "true" },
  { deferredHistory: null },
])(
  "rejects incomplete progress instead of discarding a malformed field %j",
  (fields) => {
    const profile = { ...loadProfile(), wins: 3, battles: 3 };
    const backup = JSON.parse(exportProgress(profile));
    Object.assign(backup.profile, fields);
    stored = JSON.stringify(backup.profile);
    expect(() => importProgress(JSON.stringify(backup))).toThrow(
      /invalid progress/,
    );
    expect(readSavedProfile()).toBeNull();
    expect(loadProfile().wins).toBe(3);
  },
);

it("preserves an explicit standard history setting and the ranked win count", () => {
  const p = {
    ...loadProfile(),
    expandedHistory: false,
    battles: 3,
    wins: 2,
    rankedWins: 0,
  };
  expect(importProgress(exportProgress(p))).toEqual(p);
  saveProfile(p);
  expect(readSavedProfile()).toEqual(p);
});
