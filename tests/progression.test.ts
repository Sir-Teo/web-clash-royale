import { beforeEach, expect, it, vi } from "vitest";
import { Battle } from "../src/game/engine";
import {
  claimSavedChest,
  openChest,
  loadProfile,
  recordBattle,
  saveProfile,
} from "../src/game/profile";
import {
  arenaAt,
  arenas,
  chestGold,
  chestName,
  unlockRemaining,
  chestSpeedUp,
  nextChestPriceChange,
  creditGold,
  cycleLength,
  goldCap,
  ladderResult,
  road,
  trophyCap,
  validChest,
} from "../src/game/progression";

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
});

function win() {
  const b = new Battle({ seed: 1, ai: false });
  b.finish("blue", "Victory");
  return b;
}

it("honors all arena gates, draw protection and the ladder ceiling", () => {
  expect(arenas).toHaveLength(32);
  for (const a of arenas) {
    expect(arenaAt(a.floor)).toBe(a);
    expect(arenaAt(a.upper - 1)).toBe(a);
    expect(ladderResult(a.floor, a.floor, "red").trophies).toBe(0);
    expect(ladderResult(a.floor, a.floor, "draw")).toEqual({
      trophies: 0,
      gold: 0,
    });
  }
  expect(ladderResult(304, 304, "red").trophies).toBe(-4);
  expect(ladderResult(450, 450, "red").trophies).toBe(-15);
  expect(ladderResult(trophyCap - 2, trophyCap, "blue").trophies).toBe(2);
  expect(ladderResult(trophyCap, trophyCap, "blue").trophies).toBe(0);
});

it("pays each road milestone only on its first crossing", () => {
  expect(road).toHaveLength(56);
  for (const r of road) {
    expect(ladderResult(r.trophies - 1, r.trophies - 1, "blue").gold).toBe(
      r.gold,
    );
    expect(ladderResult(r.trophies - 1, r.trophies, "blue").gold).toBe(0);
  }
  const p = loadProfile();
  const b = win();
  for (let i = 0; i < 3; i++) recordBattle(p, b);
  expect(loadProfile()).toMatchObject({ gold: 500, trophies: 90, best: 90 });
});

it("captures the earning arena and pauses the rotation while all slots are full", () => {
  const p = loadProfile();
  p.trophies = 290;
  const b = win();
  for (let i = 0; i < 5; i++) recordBattle(p, b);
  const saved = loadProfile();
  expect(saved.chestCursor).toBe(4);
  expect(saved.chests).toHaveLength(4);
  expect(saved.chests[0]).toEqual({ index: 0, arena: 1, roll: 1 });
  expect(claimSavedChest(saved, 0).reward?.gold).toBe(22);
  expect(claimSavedChest(p, 0).status).toBe("changed");
  expect(recordBattle(p, b).chest).toBe("silver");
  expect(loadProfile().chests[3]).toEqual({ index: 4, arena: 2, roll: 1 });
});

it("resolves the entire cycle at every arena and wraps after the last chest", () => {
  expect(cycleLength).toBe(262);
  for (const arena of arenas) {
    const slots = Array.from({ length: cycleLength }, (_, index) => ({
      index,
      arena: arena.number,
      roll: 0xffffffff,
    }));
    expect(
      slots.every(
        (slot) =>
          validChest(slot) &&
          chestName(slot) &&
          Number.isInteger(chestGold(slot)) &&
          chestGold(slot) > 0,
      ),
    ).toBe(true);
  }
  const p = loadProfile();
  p.chestCursor = cycleLength - 1;
  recordBattle(p, win());
  expect(loadProfile().chestCursor).toBe(0);
  expect(validChest({ index: cycleLength, arena: 1, roll: 1 })).toBe(false);
  expect(validChest({ index: 0, arena: 0, roll: 1 })).toBe(false);
});

it("preserves older rewards and credits only available wallet space", () => {
  const p = loadProfile();
  p.chests = ["magical", "silver"];
  p.gold = goldCap - 751;
  saveProfile(p);
  expect(claimSavedChest(p, 0).reward?.gold).toBe(750);
  expect(claimSavedChest(p, 0).reward?.gold).toBe(1);
  expect(loadProfile().gold).toBe(goldCap);
  p.gold++;
  expect(creditGold(p, 100)).toBe(0);
  expect(p.gold).toBe(goldCap + 1);
});

it("locks only the 16 Star positions and protects the timer across tabs", () => {
  const timed = Array.from({ length: cycleLength }, (_, index) => ({
    index,
    arena: 1,
    roll: 5,
  })).filter((c) => unlockRemaining(c));
  expect(timed).toHaveLength(16);
  expect(
    timed.every((c) => chestName(c) === "star" && unlockRemaining(c) === 86400),
  ).toBe(true);
  const p = loadProfile();
  p.chests = timed.slice(0, 2);
  saveProfile(p);
  const stale = loadProfile();
  const now = vi.spyOn(Date, "now").mockReturnValue(100000);
  try {
    expect(openChest(p, 0)).toBeNull();
    expect(claimSavedChest(p, 0).status).toBe("started");
    expect(claimSavedChest(stale, 0).status).toBe("changed");
    expect(claimSavedChest(stale, 1).status).toBe("busy");
    now.mockReturnValue(86499999);
    expect(claimSavedChest(loadProfile(), 0).status).toBe("waiting");
    now.mockReturnValue(86500000);
    expect(claimSavedChest(p, 0).reward?.type).toBe("star");
    expect(claimSavedChest(stale, 0).status).toBe("changed");
    expect(claimSavedChest(stale, 0).status).toBe("started");
    expect(loadProfile().chests).toHaveLength(1);
    expect(validChest({ ...timed[0], readyAt: -1 })).toBe(false);
  } finally {
    now.mockRestore();
  }
});

it("quotes remaining time at six gems per hour and never charges an expired timer", () => {
  const slot = {index:7,arena:1,roll:5,readyAt:86400000};
  for(const [seconds,gems] of [[86400,144],[3600,6],[601,2],[600,1],[1,1],[0,0]]) {
    expect(chestSpeedUp(slot,slot.readyAt-seconds*1000)?.gems).toBe(gems);
    if (seconds) expect(nextChestPriceChange(seconds)).toBe((gems - 1) * 600);
  }
  const p=loadProfile();
  p.chests=[slot];
  saveProfile(p);
  const quote=chestSpeedUp(slot,0)!;
  expect(claimSavedChest(p,0,{...quote,quotedBalance:99}).status).toBe("opened");
  expect(loadProfile().inventory?.gems).toBe(100);
});

it("settles the current chest and wallet once, declining stale quotes or failed saves", () => {
  const p=loadProfile();
  const slot={index:7,arena:1,roll:5,readyAt:Date.now()+3600000};
  p.chests=[slot];
  saveProfile(p);
  const quote=chestSpeedUp(slot)!;
  const other=loadProfile();
  expect(claimSavedChest(p,0,{...quote,gems:1}).status).toBe("changed");
  expect(claimSavedChest(p,0,{...quote,token:"stale"}).status).toBe("changed");
  const fail=vi.spyOn(localStorage,"setItem").mockImplementationOnce(()=>{throw Error("quota")});
  expect(claimSavedChest(p,0,quote).status).toBe("unsaved");
  expect(p.inventory).toBeUndefined();
  expect(p.chests).toHaveLength(1);
  fail.mockRestore();
  saveProfile(p);
  expect(claimSavedChest(p,0,quote).status).toBe("opened");
  expect(loadProfile().inventory?.gems).toBe(94);
  expect(claimSavedChest(other,0,quote).status).toBe("changed");
  expect(loadProfile().inventory?.gems).toBe(94);
  expect(loadProfile().chests).toEqual([]);
});
