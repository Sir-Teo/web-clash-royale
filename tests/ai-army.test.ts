import { archivedBattle } from "./helpers/archived-battle";
import { expect, it, vi } from "vitest";
import { Battle, type Entity, type Projectile } from "../src/game/engine";
import { CARD_MAP, type CardId } from "../src/game/cards";
import { armyPlan } from "../src/game/army-targeting";
import { SOLO_OPPONENTS } from "../src/game/opponents";
import { perspective, snapshot } from "../src/network/perspective";

function setup(card: CardId = "golem", elixir = 6, archived = false) {
  const options = { seed: 12, ai: false };
  const b = archived ? archivedBattle(71, options) : new Battle(options);
  b.players.red.hand = [card, "knight", "skeletons", "archers"];
  b.players.red.elixir = elixir;
  return b;
}
const think = (b: Battle) => (b as any).think();
const crown = (b: Battle, lane = "left") =>
  b.entities.find((e) => e.team === "blue" && e.lane === lane)!;
const king = (b: Battle) =>
  b.entities.find((e) => e.team === "blue" && e.king)!;
function context(b: Battle) {
  return {
    team: "red" as const,
    rulesVersion: b.rulesVersion,
    remaining: b.remaining,
    elixir: b.players.red.elixir,
    mode: b.mode, pacing: b.pacing, tick: b.tick,
    entities: b.entities,
    projectiles: b.projectiles,
    areas: b.areas,
    cards: b.players.red.hand.map((id) => ({
      id,
      played: b.cardForPlay("red", id) ?? id,
      cost: b.cardCost("red", id),
    })),
    legal: (card: CardId, p: { x: number; y: number }) =>
      b.canPlace("red", card, p.x, p.y).ok,
  };
}
function unit(
  b: Battle,
  card: CardId,
  team: "blue" | "red",
  x: number,
  y: number,
) {
  (b as any).spawn(card, team, x, y);
  return b.entities.at(-1)!;
}
function hit(b: Battle, card: CardId, target: Entity) {
  const hp = target.hp;
  for (
    let i = 0;
    i < 1500 && !b.events.some((e) => e.type === "hit" && e.card === card);
    i++
  )
    b.step();
  expect(
    b.events.find((e) => e.type === "hit" && e.card === card),
  ).toMatchObject({ x: target.x, y: target.y, value: CARD_MAP[card].damage });
  expect(hp - target.hp).toBeGreaterThanOrEqual(CARD_MAP[card].damage);
}

it.each(["golem", "lava-hound", "three-musketeers"] as const)(
  "saves for %s despite cheaper support and its real army hits the weaker Crown",
  (card) => {
    const b = setup(card),
      target = crown(b, "right");
    target.hp = 1000;
    const required = Math.min(10, CARD_MAP[card].cost + 2);
    expect(armyPlan(context(b))).toMatchObject({
      id: card,
      target: target.id,
      requiredElixir: required,
      point: { x: target.x, y: 9 },
    });
    think(b);
    expect(b.actions).toEqual([]);
    b.players.red.elixir = required;
    think(b);
    expect(b.actions[0]).toMatchObject({ card, x: target.x, y: 9 });
    expect(b.players.red.elixir).toBe(required - CARD_MAP[card].cost);
    expect(
      b.entities.filter((e) => e.team === "red" && e.card === card),
    ).toHaveLength(CARD_MAP[card].count);
    hit(b, card, target);
  },
);

it.each(["golem", "lava-hound", "three-musketeers"] as const)(
  "funds a mirrored %s within the ten-elixir cap",
  (card) => {
    const b = setup("mirror", 9);
    b.players.red.lastPlayed = card;
    expect(armyPlan(context(b))).toMatchObject({
      id: "mirror",
      requiredElixir: 10,
    });
    think(b);
    expect(b.actions).toEqual([]);
    b.players.red.elixir = 10;
    think(b);
    expect(b.actions[0].card).toBe("mirror");
    expect(b.players.red.elixir).toBe(10 - CARD_MAP[card].cost - 1);
    expect(
      b.entities.filter((e) => e.team === "red" && e.card === card),
    ).toHaveLength(CARD_MAP[card].count);
  },
);

it("honors the reserve tolerance without requiring impossible eleven-elixir savings", () => {
  const b = setup("lava-hound", 9 - 1.1e-6);
  think(b);
  expect(b.actions).toEqual([]);
  b.players.red.elixir = 9 - 0.9e-6;
  think(b);
  expect(b.actions[0].card).toBe("lava-hound");
  expect(b.players.red.elixir).toBeCloseTo(2, 5);
});

it("does not buy another live tank, while an expiring clone does not suppress a real push", () => {
  const b = setup(),
    existing = unit(b, "golem", "red", 4, 9);
  expect(armyPlan(context(b))).toBeUndefined();
  existing.clone = true;
  expect(armyPlan(context(b))).toBeDefined();
  existing.clone = false;
  existing.hp = 0;
  expect(armyPlan(context(b))).toBeDefined();
});

it("counts squad members separately from ordinary Musketeers", () => {
  const b = setup("three-musketeers");
  for (let i = 0; i < 3; i++) unit(b, "musketeer", "red", 4 + i, 9);
  expect(armyPlan(context(b))).toBeDefined();
  for (let i = 0; i < 3; i++) unit(b, "three-musketeers", "red", 4 + i, 10);
  expect(armyPlan(context(b))).toBeUndefined();
  b.entities.at(-1)!.hp = 0;
  expect(armyPlan(context(b))).toBeDefined();
});

it("does not reserve offensive armies for unrelated expensive defenders or ordinary troops", () => {
  const b = setup("pekka");
  b.players.red.hand = ["pekka", "giant-skeleton", "royal-giant", "knight"];
  expect(armyPlan(context(b))).toBeUndefined();
});

it("sends a real Golem toward the remaining King", () => {
  const b = setup("golem", 10),
    target = king(b);
  crown(b).hp = 0;
  crown(b, "right").hp = 0;
  target.active = true;
  expect(armyPlan(context(b))!.target).toBe(target.id);
  think(b);
  hit(b, "golem", target);
});

it("cancels saving when an air push reaches the opposite river bank", () => {
  const b = setup();
  b.players.red.hand[3] = "musketeer";
  const push = unit(b, "baby-dragon", "blue", 4, 18);
  expect(armyPlan(context(b))).toBeUndefined();
  push.y = 10;
  think(b);
  expect(b.actions[0].card).toBe("musketeer");
});

it("allows a faster known Rocket finisher instead of continuing to bank", () => {
  const b = setup();
  b.players.red.hand[1] = "rocket";
  king(b).hp = 50;
  think(b);
  expect(b.actions[0].card).toBe("rocket");
});

it("permits a ready Collector before saving for a Golem", () => {
  const b = setup("golem", 8);
  b.players.red.hand[1] = "elixir-collector";
  think(b);
  expect(b.actions[0].card).toBe("elixir-collector");
});

it("funds the cheaper hut or Graveyard pressure before a costly army", () => {
  const hut = setup("golem", 6, true);
  hut.players.red.hand[1] = "furnace";
  think(hut);
  expect(hut.actions[0].card).toBe("furnace");
  const spell = setup("golem", 7);
  spell.players.red.hand[1] = "graveyard";
  think(spell);
  expect(spell.actions[0].card).toBe("graveyard");
});

it("skips placement searches that cannot beat an earlier reserve, including ties", () => {
  const b = setup("golem", 10);
  b.players.red.hand = ["golem", "x-bow", "barbarian-hut", "knight"];
  const place = vi.spyOn(b, "canPlace");
  think(b);
  expect(b.actions[0].card).toBe("barbarian-hut");
  expect(new Set(place.mock.calls.map(call => call[1]))).toEqual(new Set(["barbarian-hut"]));
});

it("keeps searching for cheaper pressure when another Mortar is already deployed", () => {
  const b = setup("golem", 10);
  b.players.red.hand = ["mortar", "graveyard", "barbarian-hut", "golem"];
  unit(b, "mortar", "red", 4, 8);
  think(b);
  expect(b.actions[0].card).toBe("graveyard");
});

it("permits an exposed-Collector Miner counter while the army is not yet funded", () => {
  const b = setup();
  b.players.red.hand[1] = "miner";
  unit(b, "elixir-collector", "blue", 1.5, 30.5);
  think(b);
  expect(b.actions[0].card).toBe("miner");
});

it("finds another legal deployment when the intended point is occupied", () => {
  const b = setup();
  unit(b, "cannon", "red", 3.5, 9);
  const plan = armyPlan(context(b))!;
  expect(plan.point).not.toEqual({ x: 3.5, y: 9 });
  expect(b.canPlace("red", "golem", plan.point.x, plan.point.y).ok).toBe(true);
  expect(armyPlan({ ...context(b), legal: () => false })).toBeUndefined();
});

it("uses actual readiness to reject a late push and allows a shorter forward site", () => {
  const b = setup("three-musketeers", 10);
  expect(armyPlan({ ...context(b), remaining: 1 })).toBeUndefined();
  const plan = armyPlan({ ...context(b), remaining: 13 });
  expect(plan?.point.y).toBe(11.5);
});

it("includes elixir regeneration before committing to a late tank", () => {
  const b = setup("golem", 6);
  b.tick = 153 * 30;
  expect(armyPlan(context(b))).toBeUndefined();
  b.players.red.elixir = 10;
  expect(armyPlan(context(b))).toBeDefined();
});

it.each(["miner", "goblin-barrel"] as const)(
  "permits a viable %s before an unfunded army, then resumes saving",
  (card) => {
    const b = setup();
    b.players.red.hand[1] = card;
    think(b);
    expect(b.actions[0].card).toBe(card);
    b.players.red.elixir = 6;
    think(b);
    expect(b.actions).toHaveLength(1);
  },
);

it("keeps the moving squad out of a delayed Rocket on the way to the bridge", () => {
  const b = setup("three-musketeers", 10);
  b.players.blue.elixir = 10;
  b.players.blue.hand[0] = "rocket";
  expect(b.play("blue", 0, 3.5, 9).ok).toBe(true);
  const shot = b.projectiles[0];
  shot.delay = 2;
  crown(b).hp = 2500;
  for (let i = 0; i < 81; i++) b.step();
  think(b);
  expect(b.actions.at(-1)?.card).toBe("three-musketeers");
  for (let i = 0; i < 150 && b.projectiles.includes(shot); i++) b.step();
  expect(b.projectiles).not.toContain(shot);
  const squad = b.entities.filter(e => e.card === "three-musketeers");
  expect(squad).toHaveLength(3);
  expect(squad.every(e => e.hp === e.maxHp)).toBe(true);
});

it("avoids a known Rocket footprint across the entire deployment formation", () => {
  const b = setup("three-musketeers", 10);
  const rocket: Projectile = {
    id: 100,
    team: "blue",
    x: 9,
    y: 29,
    tx: 3.5,
    ty: 9,
    target: null,
    damage: 1484,
    remaining: 2,
    duration: 4,
    splash: 2,
    air: true,
    style: "rocket",
    stun: 0,
    source: 0,
  };
  b.projectiles.push(rocket);
  expect(armyPlan(context(b))!.point).not.toEqual({ x: 3.5, y: 9 });
});

it("distinguishes ground-only incoming damage from a Lava Hound hazard", () => {
  const b = setup("lava-hound", 10);
  b.projectiles.push({
    id: 100,
    team: "blue",
    x: 3.5,
    y: 9,
    tx: 3.5,
    ty: 9,
    target: null,
    damage: 1000,
    remaining: 2,
    duration: 4,
    splash: 100,
    air: false,
    style: "bomb",
    stun: 0,
    source: 0,
  });
  expect(armyPlan(context(b))).toBeDefined();
  b.players.red.hand[0] = "golem";
  expect(armyPlan(context(b))).toBeUndefined();
});

it.each(["poison", "freeze", "lightning", "tornado"] as const)(
  "rejects deployment sites covered by active enemy %s",
  (card) => {
    const b = setup("golem", 10);
    b.areas.push({
      id: 100,
      team: "blue",
      card,
      x: 9,
      y: 9,
      radius: 100,
      remaining: 3,
      duration: 3,
    });
    expect(armyPlan(context(b))).toBeUndefined();
    b.areas[0].remaining = 0;
    expect(armyPlan(context(b))).toBeDefined();
  },
);

it("rotates the chosen lane exactly without changing state or RNG", () => {
  const b = setup("three-musketeers");
  crown(b, "right").hp = 1000;
  const before = snapshot(b),
    random = vi.spyOn(b, "random");
  const plan = armyPlan(context(b))!,
    rotated = perspective(before, "red");
  expect(
    armyPlan({
      ...context(b),
      team: "blue",
      entities: rotated.entities,
      projectiles: rotated.projectiles,
      areas: rotated.areas ?? [],
      legal: (card, p) => b.canPlace("red", card, 18 - p.x, 32 - p.y).ok,
    }),
  ).toEqual({ ...plan, point: { x: 18 - plan.point.x, y: 32 - plan.point.y } });
  expect(snapshot(b)).toEqual(before);
  expect(random).not.toHaveBeenCalled();
});

it.each(["Musketeer Marshal", "Lava Captain", "Golem Warden"])(
  "%s deploys its main army, crosses the river and replays exactly",
  (name) => {
    const opponent = SOLO_OPPONENTS.find((o) => o.name === name)!;
    const card =
      name === "Musketeer Marshal"
        ? "three-musketeers"
        : name === "Lava Captain"
          ? "lava-hound"
          : "golem";
    for (const seed of [1, 12, 42]) {
      const b = new Battle({ seed, ai: true, enemyDeck: opponent.deck });
      let pushed = false;
      for (let i = 0; i < 3600 && !b.winner; i++) {
        b.step();
        if (
          b.entities.some(
            (e) =>
              e.team === "red" &&
              e.card === card &&
              e.hp > 0 &&
              e.y >= 17.5,
          )
        )
          pushed = true;
      }
      expect(b.actions.some((a) => a.card === card)).toBe(true);
      expect(pushed).toBe(true);
      const replay = b.exportReplay(),
        rebuilt = new Battle({ replay });
      while (rebuilt.tick < replay.duration && !rebuilt.winner) rebuilt.step();
      expect(rebuilt.entities).toEqual(b.entities);
      expect(rebuilt.players).toEqual(b.players);
      expect(rebuilt.projectiles).toEqual(b.projectiles);
      expect(rebuilt.areas).toEqual(b.areas);
      expect(rebuilt.audioEvents).toEqual(b.audioEvents);
      expect(rebuilt.actions).toEqual(b.actions);
      expect(rebuilt.winner).toBe(b.winner);
    }
  },
);

it("saves through double elixir when the only legal site clears before funding", () => {
  const b = setup("golem", 6);
  b.tick = 119 * 30;
  const zone = {
    id: 101, team: "blue" as const, card: "poison" as const,
    x: 3.5, y: 9, radius: 3.5, remaining: 184 / 30, duration: 8,
  };
  b.areas.push(zone);
  const site = { ...context(b), legal: (_: CardId, p: { x: number; y: number }) =>
    p.x === zone.x && p.y === zone.y };
  expect(armyPlan(site)).toBeUndefined();
  zone.remaining = 183 / 30;
  expect(armyPlan(site)?.point).toEqual({ x: 3.5, y: 9 });
  for (let i = 0; i < 182; i++) b.step();
  expect(b.players.red.elixir).toBeLessThan(10);
  expect(b.areas).toHaveLength(1);
  b.step();
  expect(b.players.red.elixir).toBeCloseTo(10);
  expect(b.areas).toHaveLength(0);
});

it("counts a delayed volley independently from its flight when saving", () => {
  const b = setup("golem", 9.5);
  const shot: Projectile = {
    id: 201, team: "blue", x: 9, y: 25, tx: 9, ty: 9, target: null,
    damage: 100, delay: 0.01, remaining: 41 / 30, duration: 2,
    splash: 100, air: true, style: "arrows", stun: 0, source: 0,
  };
  b.projectiles.push(shot);
  // The reserve arrives in 42 ticks. The first arrow expires on that tick.
  expect(armyPlan(context(b))).toBeDefined();
  shot.delay = 0.04;
  expect(armyPlan(context(b))).toBeUndefined();
});
