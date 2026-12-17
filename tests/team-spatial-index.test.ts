import { expect, it } from "vitest";
import { Battle } from "../src/game/battle-core";
import { TeamSpatialIndex } from "../src/game/team-spatial-index";

it("allocates columns only on demand and keeps stable Y order after growth", () => {
  const index = new TeamSpatialIndex();
  const body = new Battle({ seed: 1, ai: false }).entities[0];
  expect(index.x.byteLength).toBe(0);
  for (let slot = 0; slot < 100; slot++) {
    // Include equal coordinates, both edges, and gaps between columns.
    index.append(slot, {
      ...body, x: (slot % 7) * 3, y: (slot * 7) % 11, radius: slot / 100,
    }, slot % 3);
    if (slot === 15) {
      expect(index.colX.byteLength).toBe(0);
      index.buildColumns(16);
      expect(index.colBuilt).toBe(true);
    }
  }
  expect(index.colBuilt).toBe(false);
  for (const dead of [0, 9, 50, 99]) index.markDead(dead);
  index.buildColumns(100);

  let offset = 0;
  const occupied: number[] = [];
  for (let c = 0; c < 36; c++) {
    expect(index.colStart[c]).toBe(offset);
    expect(index.colLowerBound[c]).toBe(occupied.length);
    const slots = Array.from({ length: 100 }, (_, i) => i)
      .filter(i => ![0, 9, 50, 99].includes(i) && Math.min(35, (i % 7) * 6) === c)
      .sort((a, b) => (a * 7) % 11 - (b * 7) % 11);
    if (slots.length) occupied.push(c);
    for (const slot of slots) {
      expect(index.colSlot[offset]).toBe(slot);
      expect(index.slotPos[slot]).toBe(offset);
      expect(index.colR[offset]).toBe(slot / 100);
      expect(index.colFlags[offset++]).toBe(slot % 3);
    }
  }
  expect(index.colStart[36]).toBe(96);
  expect([...index.colOcc.slice(0, index.colOccCount)]).toEqual(occupied);
});

it("updates only the moving column until a body crosses its boundary", () => {
  const index = new TeamSpatialIndex();
  const body = new Battle({ seed: 2, ai: false }).entities[0];
  for (let i = 0; i < 4; i++) index.append(i, { ...body, x: 1, y: i + 2 }, 0);
  index.buildColumns(4);
  const order = () => [...index.colSlot.slice(0, index.colStart[36])];
  index.move(0, 1.1, 7);
  expect(order()).toEqual([1, 2, 3, 0]);
  index.move(3, 1.2, 1);
  expect(order()).toEqual([3, 1, 2, 0]);
  index.markDead(2);
  expect(index.colFlags[2]).toBe(4);
  expect(index.slotPos[2]).toBe(-1);
  expect(index.colBuilt).toBe(true);
  index.move(3, 1.5, 1);
  expect(index.colBuilt).toBe(false);
  index.buildColumns(4);
  expect(order()).toEqual([1, 0, 3]);
  expect(index.colStart[3]).toBe(2);
});
