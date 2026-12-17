import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import body from "../src/game/apk-body-settings.json";
import { deploymentRadius } from "../src/game/deployment";
import type { CardId } from "../src/game/cards";
import { TroopSeparation } from "../src/game/troop-separation";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";
import { Battle, type Entity } from "../src/game/engine";
import {
  separationCases,
  separationScene,
  separationPositions,
} from "./fixtures/separation-scenes";
import golden from "./fixtures/separation-golden.json";

it.each(separationCases)(
  "preserves committed separation positions exactly: $name",
  (spec) => {
    expect(golden.sourceCommit).toBe("eccdaa5");
    const battle = separationScene(Battle, spec);
    const original = JSON.stringify(
      battle.entities.map(({ x, y, ...rest }) => rest),
    );
    const expected = golden.cases.find((row) => row.name === spec.name)!;
    let step = 0;
    for (const checkpoint of expected.checkpoints) {
      while (step < checkpoint.step) {
        (battle as any).separate();
        step++;
      }
      expect(
        createHash("sha256")
          .update(JSON.stringify(separationPositions(battle.entities)))
          .digest("hex"),
        `step ${step}`,
      ).toBe(checkpoint.digest);
      expect(
        JSON.stringify(battle.entities.map(({ x, y, ...rest }) => rest)),
      ).toBe(original);
    }
  },
);

const contact = (b: Battle, first: CardId, second: CardId, distance = 0.4) => {
  const units = [first, second].map((card, i) => {
    const team = i ? "red" : "blue";
    b.players[team].elixir = 10;
    expect(b.play(team, stageCard(b, team, card), 5, i ? 10 : 22).ok).toBe(true);
    return b.entities.find(e => e.team === team && e.kind === "troop")!;
  });
  b.entities = units;
  units.forEach((e, i) => Object.assign(e, { x: 5 + i * distance, y: 9, deploy: 0 }));
  (b as any).separate();
  return units;
};

it.each([
  ["giant", "knight", 18, 6],
  ["knight", "giant", 6, 18],
  ["golem", "skeletons", 20, 1],
  ["giant", "pekka", 18, 18],
  ["mega-minion", "bats", 6, 1],
] as const)("splits %s and %s contact by inverse mass without increasing total movement", (left, right, ma, mb) => {
  const options = { seed: 11, ai: false };
  const [a, b] = contact(new Battle(options), left, right);
  const [oldA, oldB] = contact(archivedBattle(91, options), left, right);
  expect(5 - oldA.x).toBeCloseTo(oldB.x - 5.4, 12);
  expect(b.x - a.x).toBeCloseTo(oldB.x - oldA.x, 12);
  expect(5 - a.x).toBeGreaterThan(0);
  expect((5 - a.x) * ma).toBeCloseTo((b.x - 5.4) * mb, 12);
});

it("separates coincident bodies deterministically and keeps air independent", () => {
  const [a, b] = contact(new Battle({ ai: false }), "knight", "giant", 0);
  const moved = (e: Entity) => Math.hypot(e.x - 5, e.y - 9);
  expect(moved(b)).toBeGreaterThan(0);
  expect(moved(a)).toBeCloseTo(3 * moved(b), 12);
  const airGround = contact(new Battle({ ai: false }), "bats", "golem", 0);
  expect(airGround.map(moved)).toEqual([0, 0]);
});

// O(n²) oracle deliberately skips masks, caches and all broad-phase checks.
function allPairs(units: Entity[]) {
  const mass: Record<string, number> = body.mass;
  for (let i = 0; i < units.length; i++) {
    const a = units[i];
    for (let j = i + 1; j < units.length; j++) {
      const b = units[j];
      const dx = a.x - b.x, dy = a.y - b.y;
      const d = Math.hypot(dx, dy);
      const overlap = (a.radius + b.radius) * 0.86 - d;
      if (overlap <= 0) continue;
      const axis = (a.id ^ b.id) & 1;
      const x = d > 0.001 ? dx / d : axis;
      const y = d > 0.001 ? dy / d : 1 - axis;
      const move = (e: Entity, scale: number) => {
        e.x = Math.max(0.5, Math.min(17.5, e.x + x * scale));
        e.y = Math.max(0.6, Math.min(31.4, e.y + y * scale));
      };
      const k = overlap * 0.36 / (mass[a.card] + mass[b.card]);
      move(a, k * mass[b.card]);
      move(b, -k * mass[a.card]);
    }
  }
}

it("agrees with every-pair separation across search thresholds, mask words and scratch reuse", () => {
  const solver = new TroopSeparation();
  const cards = ["giant", "knight", "goblins", "skeletons", "ice-golem"] as const;
  let seed = 3401;
  const roll = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
  for (const n of [19, 20, 31, 32, 33, 63, 64, 65, 129, 8, 21]) {
    const units = Array.from({ length: n }, (_, i) => {
      const card = cards[i % cards.length];
      const x = i % 3 ? 4 + roll() * 3 : 0.5 + roll() * 17;
      const y = i % 3 ? 9 + roll() * 3 : 0.6 + roll() * 30.8;
      return { id: i + 1, card, radius: deploymentRadius(card), x, y } as Entity;
    });
    const expected = units.map(e => ({ ...e }));
    for (let step = 0; step < 3; step++) {
      allPairs(expected);
      solver.resolve(units, n, true, true);
      units.forEach((unit, i) => {
        expect(unit.x).toBeCloseTo(expected[i].x, 9);
        expect(unit.y).toBeCloseTo(expected[i].y, 9);
      });
    }
  }
});
