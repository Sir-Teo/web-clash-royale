import { expect, it } from "vitest";
import { rulesTable } from "../src/game/rules-table";
import { CURRENT_RULES } from "../src/game/match-pacing";

it("reconstructs only the requested release and reuses it across an unchanged span", () => {
  const original = { left: 0, right: 0 };
  const initial = { left: 1, right: 1 };
  const table = rulesTable(original);
  table.set(6, "left", initial.left);
  table.set(6, "right", initial.right);
  table.set(12, "left", 2);
  table.set(20, "left", 3);
  table.set(20, "left", 4);
  table.set(20, "right", 5);
  table.set(34, "left", 6);
  const get = table.lookup();
  expect(get(CURRENT_RULES)).toBe(table.live);
  expect(get(34)).toEqual({ left: 6, right: 5 });
  expect(get(16)).toEqual({ left: 2, right: 1 });
  expect(get(6)).toEqual(initial);
  expect(get(5)).toBe(original);
  expect(get(33)).toEqual({ left: 4, right: 5 });
  expect(get(20)).toBe(get(33));
  expect(get(12)).toBe(get(19));
  expect(get(11)).toBe(get(6));
  expect(original).toEqual({ left: 0, right: 0 });
  for (const v of [-1, NaN, 13.5, CURRENT_RULES + 1]) expect(get(v)).toBe(table.live);
});

it("rejects a patch inserted behind a newer rules change", () => {
  const table = rulesTable({ speed: 1 });
  table.set(14, "speed", 2);
  expect(() => table.set(13, "speed", 3)).toThrow(/order/);
  expect(table.live.speed).toBe(2);
});
