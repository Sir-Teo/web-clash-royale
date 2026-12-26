import { beforeEach, expect, it, vi } from "vitest";
import { CARDS } from "../src/game/cards";
import {
  collectionTrack,
  inventory,
  milestones,
  shopOffers,
  upgradeInfo,
} from "../src/game/collection";
import {
  loadProfile,
  saveProfile,
  settleInventory,
  type InventoryAction,
  type Profile,
} from "../src/game/profile";
import { goldCap } from "../src/game/progression";
import data from "../src/game/apk-collection.json" with { type: "json" };

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  });
  saveProfile(loadProfile());
});

function claim(p: Profile, action: InventoryAction) {
  const before = structuredClone(inventory(p));
  const gold = p.gold;
  const result = settleInventory(p, action)!;
  const reward = result.chest!;
  expect(reward, JSON.stringify(action)).toBeDefined();
  expect(reward.gold).toBe(p.gold - gold);
  expect(reward.banked).toBe(inventory(p).bank - before.bank);
  expect(reward.gold + reward.banked > 0 || reward.stacks.length > 0).toBe(
    true,
  );
  for (const item of reward.stacks) {
    if (item.kind === "crystals") {
      expect(item.sources.reduce((n, s) => n + s.crystals, 0)).toBe(item.count);
      before.crystals = (before.crystals ?? 0) + item.count;
    } else {
      const counts =
        item.kind === "card"
          ? before.copies
          : item.kind === "wild"
            ? before.wild
            : before.shards;
      counts[item.id] = (counts[item.id] ?? 0) + item.count;
    }
  }
  const after = inventory(p);
  for (const field of ["copies", "wild", "crystals", "shards"] as const)
    expect(after[field]).toEqual(before[field]);
  expect(settleInventory(p, action)).toBeNull();
  expect(loadProfile().inventory).toEqual(after);
  return reward;
}

it.each([false, true])(
  "matches every Trophy Road chest with the durable payout (maxed %s)",
  (maxed) => {
    const p = loadProfile();
    p.best = p.trophies = 14000;
    p.gold = goldCap - 7;
    const bag = inventory(p);
    if (maxed)
      for (const { id } of CARDS)
        bag.levels[id] = 16 - upgradeInfo(bag, id).level;
    saveProfile(p);
    const payouts = milestones.filter(
      (r) => r.kind === "box" || r.kind === "chest",
    );
    expect(payouts.length).toBe(61);
    for (const r of payouts) {
      const reward = claim(p, { type: "claim", at: r.at, choice: r.key });
      expect(reward.key).toBe(r.key);
      if (r.kind === "box") {
        const rules = data.rolls[r.key as keyof typeof data.rolls];
        expect(reward.tiers).toHaveLength(1 + rules.spins);
        expect(reward.tiers![0]).toBe(rules.tiers[0]);
        for (const [i, tier] of reward.tiers!.entries()) {
          if (i === 0) continue;
          const previous = rules.tiers.indexOf(reward.tiers![i - 1]);
          expect([previous, previous + 1]).toContain(rules.tiers.indexOf(tier));
        }
      }
      if (r.at === 2400) {
        expect(reward).toMatchObject({ gold: 7, banked: 4153 });
        if (maxed)
          expect(reward.stacks).toMatchObject([
            {
              kind: "crystals",
              sources: Array.from({ length: 5 }, () => ({ kind: "card" })),
            },
          ]);
      }
      if (r.at === 10325)
        expect(reward.tiers).toEqual(["Common", "Common", "Rare", "Epic"]);
      if (r.at === 12975)
        expect(reward.stacks).toMatchObject([
          { kind: "shards", id: "royal-ghost", count: 6 },
        ]);
    }
  },
);

it("keeps all collection box receipts local and follows the saved cursor", () => {
  const p = loadProfile(),
    bag = inventory(p);
  for (const { id } of CARDS) bag.levels[id] = 16 - upgradeInfo(bag, id).level;
  bag.towerLevels = { princess: 15 };
  let count = 0;
  for (const [index, r] of collectionTrack.entries()) {
    if (r.kind !== "box") continue;
    inventory(p).collectionClaimed = index;
    saveProfile(p);
    expect(claim(p, { type: "collection", at: r.at }).key).toBe(r.key);
    count++;
  }
  expect(count).toBe(47);
});

it("combines repeat silver drops and keeps converted training sources intact", () => {
  const p = loadProfile(),
    bag = inventory(p);
  bag.lessonChests = [0, 0, 1];
  bag.lessonNameConfirmed = true;
  for (const { id } of CARDS) bag.levels[id] = 16 - upgradeInfo(bag, id).level;
  saveProfile(p);
  const reward = claim(p, { type: "lessonChest", id: 3 });
  expect(reward.key).toBe("silver");
  expect(reward.stacks).toHaveLength(1);
  const s = reward.stacks[0];
  if (s.kind !== "crystals") throw Error("missing conversions");
  expect(s.sources.map((source) => source.copies).sort()).toEqual([1, 1, 2]);
});

it("refreshes a stale wallet before pricing a free chest and blocks duplicate claims", () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(21000 * 86400000);
  try {
    const stale = loadProfile(),
      fresh = loadProfile();
    const gift = shopOffers(fresh)[0];
    expect(gift.kind).toBe("chest");
    fresh.gold = goldCap - 1;
    saveProfile(fresh);
    const action = { type: "shop", token: gift.token } as const;
    const result = settleInventory(stale, action)!;
    expect(result.chest).toMatchObject({ key: "wooden", gold: 1 });
    expect(result.chest!.banked).toBeGreaterThan(0);
    expect(settleInventory(fresh, action)).toBeNull();
    expect(fresh.inventory).toEqual(stale.inventory);
  } finally {
    now.mockRestore();
  }
});

it("does not issue a receipt or change progress on a failed write", () => {
  const p = loadProfile();
  inventory(p).lessonChests = [1];
  saveProfile(p);
  const original = structuredClone(p);
  const write = vi.spyOn(localStorage, "setItem").mockImplementation(() => {
    throw Error("quota");
  });
  try {
    expect(settleInventory(p, { type: "lessonChest", id: 1 })).toBeNull();
    expect(p).toEqual(original);
  } finally {
    write.mockRestore();
    saveProfile(p);
  }
});
