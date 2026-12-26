import { describe, expect, it } from "vitest";
import { Battle, type Team } from "../src/game/engine";
import { abilities, type Champion } from "../src/game/champions";
import { ARENA_EDGE_RULES } from "../src/game/match-pacing";
import { perspective, snapshot } from "../src/network/perspective";
import type { CardId } from "../src/game/cards";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

const riders = ["hog-rider", "prince", "dark-prince", "ram-rider"] as const;

function advance(battle: Battle, ticks: number) {
  for (let i = 0; i < ticks; i++) battle.step();
}

function deploy(
  b: Battle,
  team: Team,
  id: Champion | (typeof riders)[number],
  x: number,
) {
  b.players[team].elixir = 10;
  const y = team === "blue" ? 29.5 : 2.5;
  expect(b.play(team, stageCard(b, team, id), x, y).ok).toBe(true);
  return b.entities.filter((e) => e.card === id && e.team === team).at(-1)!;
}

describe("straight approaches behind a friendly tower", () => {
  it.each(riders)("%s gets past each tower on both sides", (id) => {
    for (const team of ["blue", "red"] as const) {
      for (const x of [3.5, 14.5]) {
        const b = new Battle({ ai: false, seed: 1 });
        const unit = deploy(b, team, id, x);
        const tower = b.entities.find(
          (e) => e.kind === "tower" && e.team === team && e.x === x,
        )!;
        let closest = Infinity;
        for (
          let i = 0;
          i < 600 && (team === "blue" ? unit.y > 16 : unit.y < 16);
          i++
        ) {
          b.step();
          closest = Math.min(
            closest,
            Math.hypot(unit.x - tower.x, unit.y - tower.y),
          );
        }
        expect(closest).toBeGreaterThanOrEqual(
          tower.radius + unit.radius - 1e-8,
        );
        expect(team === "blue" ? unit.y <= 16 : unit.y >= 16).toBe(true);
      }
    }
  });

  it("preserves the original stationary position for older recordings", () => {
    const b = archivedBattle(ARENA_EDGE_RULES, { seed: 1, ai: false });
    const rider = deploy(b, "blue", "hog-rider", 3.5);
    advance(b, 360);
    expect(rider.x).toBe(3.5);
    expect(rider.y).toBeCloseTo(27.1);
  });
});

function duplicate(b: Battle, card: Champion, team: Team = "blue") {
  const older = deploy(b, team, card, 3.5);
  advance(b, 60);
  const newer = deploy(b, team, card, 14.5);
  b.players[team].elixir = 10;
  return { older, newer };
}

describe("ownership of a duplicated ability", () => {
  it.each(Object.keys(abilities) as Champion[])(
    "uses the newer %s on either team",
    (card) => {
      for (const team of ["blue", "red"] as const) {
        const b = new Battle({ ai: false, seed: 1 });
        const { older, newer } = duplicate(b, card, team);
        advance(b, 60);
        expect(b.abilityActor(team, card)?.id).toBe(newer.id);
        expect(b.activateAbility(team, card).ok).toBe(true);
        expect(b.actions.at(-1)).toMatchObject({
          team,
          card,
          x: newer.x,
          y: newer.y,
          ability: true,
        });
        expect(newer.abilityUses).toBe(1);
        expect(older.abilityUses).toBeUndefined();
        expect(b.abilityActor(team, card)).toBeUndefined();
      }
    },
  );

  it("does not transfer the button to an older copy while deploying, stunned or spent", () => {
    const b = new Battle({ ai: false, seed: 1 });
    const { older, newer } = duplicate(b, "archer-queen");
    expect(b.activateAbility("blue", "archer-queen").ok).toBe(false);
    advance(b, 60);
    newer.stun = 1;
    expect(b.activateAbility("blue", "archer-queen").ok).toBe(false);
    expect(b.players.blue.elixir).toBe(10);
    newer.stun = 0;
    expect(b.activateAbility("blue", "archer-queen").ok).toBe(true);
    expect(b.activateAbility("blue", "archer-queen").ok).toBe(false);
    newer.hp = 0;
    expect(b.ownsChampionAbility(newer)).toBe(false);
    expect(b.abilityActor("blue", "archer-queen")?.id).toBe(older.id);
  });

  it("ignores a later clone", () => {
    const b = new Battle({ ai: false, seed: 1 });
    const { older, newer } = duplicate(b, "monk");
    newer.clone = true;
    advance(b, 60);
    expect(b.ownsChampionAbility(newer)).toBe(false);
    expect(b.abilityActor("blue", "monk")?.id).toBe(older.id);
  });

  it.each(["older", "clone", "owner"])(
    "only lets the AI act on its owner's target (%s has one)",
    (source) => {
      let decisions = 0;
      const b = new Battle({
        seed: 1,
        think: () => {
          decisions++;
        },
      });
      const { older, newer } = duplicate(b, "monk", "red");
      // Prevent a normal targeting decision from spending the charge during setup.
      for (let i = 0; i < 60; i++) {
        older.target = newer.target = null;
        b.step();
      }
      expect(b.abilityActor("red", "monk")).toBe(newer);
      if (source === "clone") newer.clone = true;
      const target = b.entities.find(
        (e) => e.team === "blue" && e.kind === "tower",
      )!.id;
      const nextDecision = decisions + 1;
      for (let i = 0; i < 120 && decisions < nextDecision; i++) {
        older.target = source === "older" ? target : null;
        newer.target = source !== "older" ? target : null;
        b.step();
      }
      expect(decisions).toBe(nextDecision);
      expect(older.abilityUses).toBeUndefined();
      expect(newer.abilityUses ?? 0).toBe(source === "owner" ? 1 : 0);
    },
  );

  it("keeps the old activation order in previous rules", () => {
    const b = archivedBattle(ARENA_EDGE_RULES, { seed: 1, ai: false });
    const { older } = duplicate(b, "archer-queen");
    advance(b, 60);
    expect(b.abilityActor("blue", "archer-queen")?.id).toBe(older.id);
  });
});

const cycleCards: CardId[] = [
  "ice-spirit",
  "skeletons",
  "electro-spirit",
  "heal",
  "bats",
  "goblins",
  "spear-goblins",
];

describe("ordinary hands and replay playback", () => {
  it("routes a centerline deployment identically on playback and in the guest view", () => {
    const deck: CardId[] = ["hog-rider", ...cycleCards];
    const b = new Battle({ ai: false, mode: "seven", seed: 1, deck });
    advance(b, 120);
    expect(
      b.play("blue", b.players.blue.hand.indexOf("hog-rider"), 3.5, 29.5).ok,
    ).toBe(true);
    advance(b, 300);
    const replay = new Battle({ replay: b.exportReplay() });
    advance(replay, b.tick);
    const unit = b.entities.find((e) => e.card === "hog-rider")!;
    expect(unit.y).toBeLessThan(16);
    expect(replay.entities.find((e) => e.id === unit.id)).toMatchObject({
      x: unit.x,
      y: unit.y,
    });
    const guest = perspective(snapshot(b), "red");
    expect(guest.entities.find((e) => e.id === unit.id)).toMatchObject({
      team: "red",
      x: 18 - unit.x,
      y: 32 - unit.y,
    });
  });

  it("replays an activation in the newer lane after a real hand cycle", () => {
    const deck: CardId[] = ["archer-queen", ...cycleCards];
    const b = new Battle({ ai: false, mode: "seven", seed: 1, deck });
    function play(card: CardId, x: number, y: number, wait: number) {
      advance(b, wait);
      const slot = b.players.blue.hand.indexOf(card);
      expect(slot).toBeGreaterThanOrEqual(0);
      expect(b.play("blue", slot, x, y).ok).toBe(true);
    }
    play("archer-queen", 3.5, 29.5, 120);
    for (const card of [
      "heal",
      "electro-spirit",
      "skeletons",
      "ice-spirit",
    ] as const)
      play(card, 14.5, 29.5, 42);
    play("archer-queen", 14.5, 27.5, 90);
    advance(b, 60);
    expect(b.activateAbility("blue", "archer-queen").ok).toBe(true);
    advance(b, 12);
    const replay = new Battle({ replay: b.exportReplay() });
    advance(replay, b.tick);
    for (const match of [b, replay]) {
      const copies = match.entities.filter((e) => e.card === "archer-queen");
      expect(copies).toHaveLength(2);
      expect(copies.map((e) => e.abilityUses ?? 0)).toEqual([0, 1]);
      expect(match.actions.at(-1)!.x).toBeGreaterThan(9);
    }
    expect(replay.actions).toEqual(b.actions);
  });
});
