import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { CARD_MAP, type CardId } from "../src/game/cards";
import { deploymentPositions } from "../src/game/deployment";
import { evo, type Evolution } from "../src/game/evolutions";
import { barrageTargets, sniper } from "../src/game/evolution-aim";
import { CARD_EFFECT_RULES, CURRENT_RULES } from "../src/game/match-pacing";
import { aimGuide, EvolutionGuide } from "../src/render/evolution-guide";
import { collectionStats } from "../src/ui/upgrade-stats";
import { cardDetails } from "../src/ui/card-details";
import { stageCard } from "./fixtures/hand";

function form(id: Evolution, level: number) {
  const deck: CardId[] = [
    id,
    "knight",
    "giant",
    "goblins",
    "arrows",
    "skeletons",
    "fireball",
    "bats",
  ];
  const levels = Object.fromEntries(
    deck.map((card) => [card, card === id ? level : 11]),
  );
  const b = new Battle({ deck, levels, evolution: id, ai: false, seed: 17 });
  b.players.blue.evolutionCharge = evo.cycles[id];
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b, "blue", id), 9, 22).ok).toBe(true);
  const actor = b.entities.find((e) => e.evolved)!;
  actor.deploy = 0;
  const stats = Object.fromEntries(collectionStats(id, level, "evo"));
  return { b, actor, stats };
}

for (const level of [6, 11, 16]) {
  it(`matches both level ${level} Archer hits at the Power Shot boundary`, () => {
    for (const distance of [4.49, 4.5]) {
      const { b, actor, stats } = form("archers", level);
      const tower = b.entities.find((e) => e.team === "red" && !e.king)!;
      actor.x = tower.x;
      actor.y = tower.y + distance;
      expect(actor.range).toBeCloseTo(6);
      for (let i = 0; i < 40 && !actor.pendingAttack; i++) b.step();
      expect(actor.pendingAttack?.damage).toBe(
        distance === 4.5 ? stats["Power Shot"] : actor.damage,
      );
    }
  });

  it(`uses the level ${level} sniper lane, ammo, speed and damage`, () => {
    const { b, actor, stats } = form("musketeer", level);
    const spawn = (distance: number) =>
      b["spawn"]("giant", "red", actor.x, actor.y - distance, false, 0);
    spawn(6);
    const wide = spawn(7);
    wide.x += 1.26 + wide.radius;
    b["tickEvolution"](actor);
    expect(b.projectiles).toHaveLength(0);
    const target = spawn(8);
    spawn(12);
    for (let i = 0; i < 4; i++) {
      b["tickEvolution"](actor);
      expect(b.projectiles).toHaveLength(Math.min(3, i + 1));
      expect(b.projectiles.at(-1)).toMatchObject({
        target: target.id,
        speed: sniper.speed,
        damage: stats["Sniper damage"],
      });
      b.tick += 32;
      b["tickEvolution"](actor);
      expect(b.projectiles).toHaveLength(Math.min(3, i + 1));
      b.tick++;
    }
  });

  it(`matches the first axe impact inside and outside the close-hit circle at level ${level}`, () => {
    for (const distance of [2.3, 3.7]) {
      const { b, actor, stats } = form("executioner", level);
      const target = b["spawn"](
        "giant",
        "red",
        actor.x,
        actor.y - distance,
        false,
        0,
      );
      target.speed = 0;
      b["releaseAttack"](actor, target, actor.damage);
      actor.cooldown = 10;
      for (let i = 0; i < 40 && target.hp === target.maxHp; i++) b.step();
      expect(target.maxHp - target.hp).toBe(
        distance === 2.3 ? stats["Close hit"] : actor.damage,
      );
    }
  });

  it(`matches the nine level ${level} shells with their preview and card stats`, () => {
    const { b, actor, stats } = form("cannon", level);
    const guide = aimGuide(CARD_MAP.cannon, [actor], CURRENT_RULES);
    if (guide?.kind !== "barrage") throw Error("Missing barrage");
    b["tickEvolution"](actor);
    b["tickEvolution"](actor);
    expect(b.projectiles).toHaveLength(9);
    expect(
      b.projectiles.map((p) => ({ x: p.tx, y: p.ty, delay: p.delay })),
    ).toEqual(guide.points);
    expect(guide.points).toEqual(
      barrageTargets(32 - actor.y, "red").map((p) => ({ ...p, y: 32 - p.y })),
    );
    for (const p of b.projectiles)
      expect(p).toMatchObject({
        splash: 2,
        knockback: 1,
        air: true,
        damage: stats["Barrage per shell"],
        towerDamage: stats["Tower per shell"],
      });
    if (level === 11)
      expect(stats).toMatchObject({
        "Barrage per shell": 261,
        "Tower per shell": 53,
      });
  });
}

it("centers each band on the deployed body and clears stale guides on a form or rules change", () => {
  const points = deploymentPositions("archers", { x: 0.6, y: 22 });
  const guide = new EvolutionGuide();
  const current = guide.show(CARD_MAP.archers, points, CURRENT_RULES);
  expect(current).toMatchObject({ kind: "band", inner: 4.5, outer: 6, points });
  expect(points).toHaveLength(2);
  expect(guide.show(CARD_MAP.archers, points, CURRENT_RULES)).toBe(current);
  expect(
    guide.show(CARD_MAP.archers, points, CARD_EFFECT_RULES - 1),
  ).toBeUndefined();
  expect(guide.show(CARD_MAP.musketeer, points, CURRENT_RULES)).toMatchObject({
    kind: "lane",
    halfWidth: 1.25,
    end: 0,
  });
  expect(guide.show(CARD_MAP.knight, points, CURRENT_RULES)).toBeUndefined();
  expect(guide.object.visible).toBe(false);
  guide.dispose();
});

it("keeps special damage out of the base card windows", () => {
  for (const [id, label] of [
    ["archers", "Power Shot"],
    ["musketeer", "Sniper damage"],
    ["executioner", "Close hit"],
    ["cannon", "Barrage per shell"],
  ] as const) {
    const read = (evolved: boolean) =>
      cardDetails(id, CURRENT_RULES, evolved).stats.find(
        (s) => s.label === label,
      )?.value;
    expect(read(false)).toBeUndefined();
    expect(Number(read(true))).toBe(
      Object.fromEntries(collectionStats(id, 11, "evo"))[label],
    );
  }
});
