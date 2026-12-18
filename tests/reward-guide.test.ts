import { expect, it } from "vitest";
import { arenas, cycleLength, chestGold, chestName, victoryCycle } from "../src/game/progression";
import { towerChances, victoryCardInfo, victoryCards, type ChestStack } from "../src/game/collection";
import { loadProfile } from "../src/game/profile";

it("shows the first upcoming chest of each type across cycle rollover", () => {
  for (let cursor = 0; cursor < cycleLength; cursor++) {
    const rows = victoryCycle(1, cursor);
    expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(cycleLength);
    expect(rows[0].distance).toBe(0);
    const upcoming = Array.from({ length: cycleLength }, (_, offset) =>
      chestName({ arena: 1, roll: 0, index: (cursor + offset) % cycleLength }));
    for (const row of rows) {
      expect(row.distance).toBe(upcoming.indexOf(row.name));
      expect(row.count).toBe(upcoming.filter(name => name === row.name).length);
    }
  }
});

it("matches actual chest grants, tower pools and gold ranges at every arena", () => {
  const profile = loadProfile();
  for (const { number: arena } of arenas) {
    const chances = towerChances(arena);
    expect(chances.reduce((sum, t) => sum + t.percent, 0)).toBeCloseTo(100);
    for (const row of victoryCycle(arena, 0)) {
      const info = victoryCardInfo(row.name, arena);
      for (const roll of [0, 1, 1234, 0xffffffff]) {
        const slot = { arena, roll, index: row.distance };
        expect(chestGold(slot)).toBeGreaterThanOrEqual(row.gold[0]);
        expect(chestGold(slot)).toBeLessThanOrEqual(row.gold[1]);
        const stacks: ChestStack[] = [];
        victoryCards(profile, slot, stacks);
        if (row.name === "tower") {
          const tower = chances.find(t => t.id === stacks[0].id)!;
          expect(stacks[0].count).toBeGreaterThanOrEqual(tower.min);
          expect(stacks[0].count).toBeLessThanOrEqual(tower.max);
        } else {
          expect(stacks.reduce((sum, s) => sum + s.count, 0)).toBe(info!.count);
        }
      }
    }
  }
  expect(towerChances(20).map(t => t.percent).sort((a,b) => b-a)).toEqual([40,35,12.5,12.5]);
});
