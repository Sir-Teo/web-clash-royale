import { expect, it } from "vitest";
import { Battle, type Entity } from "../src/game/battle-core";
import type { CardId } from "../src/game/cards";

function board(card: CardId, count = 32) {
  const battle = new Battle({ seed: 971, ai: false });
  battle.entities.length = 0;
  const spawn = (card: CardId, x: number, y: number, team: "blue" | "red") => {
    battle["spawn"](card, team, x, y, false, 0);
    return battle.entities.at(-1)!;
  };
  const actor = spawn(card, 9, 16, "blue");
  const targets = Array.from({ length: count }, (_, i) =>
    spawn("knight", 1 + i % 16, 2, "red"));
  function pick(indexed: boolean) {
    actor.target = null;
    if (!indexed) return battle["acquireTarget"](actor);
    battle["beginStepIndex"]();
    try {
      return battle["acquireTarget"](actor);
    } finally {
      battle["endStepIndex"]();
    }
  }
  return { targets, pick, spawn };
}

it("resolves chained near-ties in roster order even when the last body is closest", () => {
  const { targets, pick } = board("knight");
  // A ties B and B ties C, but A loses to C. The column scan sees B first.
  const [a, b, c] = targets;
  const place = (target: Entity, sign: number, delta: number) => {
    target.x = 9 + sign * Math.sqrt(4_000_000 + delta) / 1000;
    target.y = 16;
  };
  place(a, 1, 0.00015);
  place(b, -1, 0.000075);
  place(c, 1, 0);
  expect(pick(false)).toBe(c);
  expect(pick(true)).toBe(c);
  place(a, 1, 0);
  expect(pick(true)).toBe(a);
  a.hp = 0;
  expect(pick(true)).toBe(b);
});

it("keeps biased, airborne and hidden targets consistent at the dense threshold", () => {
  for (const count of [11, 12, 90]) {
    const { pick, spawn } = board("knight", count);
    const hidden = spawn("tesla", 9, 15, "red");
    const ground = spawn("goblins", 9, 13, "red");
    spawn("minions", 9, 15, "red");
    const rival = spawn("knight", 9, 12.9999, "red");
    const check = (target: Entity) => {
      expect(pick(false)).toBe(target);
      expect(pick(true)).toBe(target);
    };
    check(ground);
    rival.targetScoreBias = 1600;
    check(rival);
    hidden.burrow!.phase = "exposed";
    check(hidden);
  }
});
