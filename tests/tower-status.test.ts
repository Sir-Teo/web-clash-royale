import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { cook, cookingRate, tickDaggers } from "../src/game/tower-troops";
import { chefStatus, daggerStatus, towerDetails } from "../src/ui/tower-status";
import { stageCard } from "./fixtures/hand";

it("tracks both dagger stores and pauses a partial refill through stun", () => {
  const b = new Battle({ towerTroop: "duchess", ai: false });
  const [left, right] = b.entities.filter((e) => e.towerTroop === "duchess");
  left.daggers = 0;
  for (let i = 0; i < 9; i++) tickDaggers(left);
  left.stun = 1;
  for (let i = 0; i < 27; i++) tickDaggers(left);
  expect(daggerStatus(left)).toMatchObject({ count: 0, paused: true });
  expect(daggerStatus(left).partial).toBeCloseTo(1 / 3);
  expect(daggerStatus(right)).toMatchObject({
    count: 8,
    paused: false,
    partial: 0,
  });
  left.stun = 0;
  for (let i = 0; i < 18; i++) tickDaggers(left);
  expect(daggerStatus(left)).toMatchObject({
    count: 1,
    paused: false,
    partial: 0,
  });
});

function chefs() {
  const b = new Battle({
    towerTroop: "chef",
    opponentTower: "chef",
    ai: false,
  });
  const king = b.entities.find((e) => e.team === "blue" && e.king)!;
  const [left, right] = b.entities.filter(
    (e) => e.towerTroop === "chef" && e.team === "blue",
  );
  return { b, king, left, right };
}

it("includes the opening delay and counts only friendly living idle towers", () => {
  const { b, king, left, right } = chefs();
  const status = () => chefStatus(king, b.entities, b.time);
  expect(status()).toMatchObject({
    label: "30s",
    fraction: 0,
    phase: "waiting",
  });
  while (b.tick < 210) b.step();
  expect(status()).toMatchObject({ label: "23s", phase: "cooking" });
  expect(cookingRate("blue", b.entities)).toBe(1000);
  left.target = 123;
  expect(status().label).toBe("29s");
  right.hp = 0;
  expect(status().label).toBe("39s");
  expect(cookingRate("red", b.entities)).toBe(1000);
  const before = king.cooking!;
  cook(king, b.entities, b.time);
  expect(king.cooking! - before).toBeCloseTo(600 / 30);
});

it("holds a cooked pancake, waits for deployment and follows the throw through impact", () => {
  const { b, king } = chefs();
  const status = () => chefStatus(king, b.entities, b.time);
  while (b.tick < 930) b.step();
  expect(status()).toMatchObject({ phase: "ready", fraction: 1 });
  b.play("blue", stageCard(b, "blue", "giant"), 4, 22);
  const giant = b.entities.find((e) => e.card === "giant")!;
  for (let i = 0; i < 30; i++) b.step();
  expect(status().phase).toBe("ready");
  b.step();
  expect(status().phase).toBe("serving");
  expect(status().progress).toBeLessThan(0);
  for (let i = 0; i < 21; i++) b.step();
  expect(status().progress).toBeCloseTo(0.5);
  for (let i = 0; i < 14; i++) b.step();
  expect(giant.chefBoosts).toBe(1);
  expect(status()).toMatchObject({
    phase: "cooking",
    fraction: 0,
    label: "23s",
  });
});

it("describes the package timing, threshold and available charges only for special towers", () => {
  expect(towerDetails("chef").join(" ")).toMatch(
    /23s.*28.8s.*38.3s.*7s.*1.15s.*33%/,
  );
  expect(towerDetails("duchess").join(" ")).toMatch(/8 daggers.*0.9s.*Stun/);
  expect(towerDetails("princess")).toEqual([]);
  expect(towerDetails("cannoneer")).toEqual([]);
});

it("stops showing a pending level gain when the recipient dies in flight", () => {
  const { king, b } = chefs();
  king.pancakeTarget = 555;
  king.pancakeAt = 32;
  expect(chefStatus(king, b.entities, 31.5)).toMatchObject({
    phase: "lost",
    fraction: 0,
  });
  expect(cook(king, b.entities, 32)).toBeUndefined();
  expect(chefStatus(king, b.entities, 32).phase).toBe("cooking");
});
