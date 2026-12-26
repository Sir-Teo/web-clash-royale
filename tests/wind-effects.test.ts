import { expect, it } from "vitest";
import { Battle, type Entity, type EngineOptions } from "../src/game/engine";
import { levelAmount } from "../src/game/battle-levels";
import { evo } from "../src/game/evolutions";
import { HEALING_RULES } from "../src/game/match-pacing";
import { copiedAmount, mirrorAmount } from "../src/game/mirror";
import { areaDamagePackets } from "../src/game/status-health";
import { projectAreaFrames } from "../src/game/tornado-pull";
import { launchedKingDeadline } from "../src/game/king-damage";
import { perspective, snapshot } from "../src/network/perspective";
import {
  collectionStats,
  heroDetails,
  upgradeStats,
} from "../src/ui/upgrade-stats";
import { cardDetails } from "../src/ui/card-details";
import { windPreview } from "../src/ui/wind-preview";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

const deck = [
  "wizard",
  "valkyrie",
  "tornado",
  "mirror",
  "knight",
  "arrows",
  "giant",
  "goblins",
] as const;
function game(level: number, old = false) {
  const options: EngineOptions = {
    seed: 22,
    deck: [...deck],
    hero: "wizard",
    evolution: "valkyrie",
    levels: Object.fromEntries(deck.map((id) => [id, level])),
    ai: false,
    trackMastery: true,
  };
  const b = old ? archivedBattle(HEALING_RULES, options) : new Battle(options);
  for (const tower of b.entities) tower.active = false;
  return b;
}

function caster(b: Battle, id: "valkyrie" | "wizard") {
  b.players.blue.elixir = 10;
  b.players.blue.evolutionCharge = evo.cycles.valkyrie;
  expect(b.play("blue", stageCard(b, "blue", id), 5, 24).ok).toBe(true);
  const actor = b.entities.at(-1)!;
  Object.assign(actor, { deploy: 0, active: false, speed: 0, cooldown: 10 });
  if (id === "wizard") b["resolveHero"](actor, id);
  return actor;
}

function fire(b: Battle) {
  const actor = caster(b, "wizard");
  const center = b["spawn"]("giant", "red", 5, 19, false, 0);
  const side = b["spawn"]("giant", "red", 8, 19, false, 0);
  center.active = side.active = false;
  b["releaseAttack"](actor, center, actor.damage);
  actor.air = false;
  actor.battleLevel = 3;
  for (let i = 0; i < 45 && !b.areas.length; i++) b.step();
  expect(b.areas[0].fireVortex).toBe(true);
  return { actor, center, side };
}

function trace(b: Battle, victim: Entity, count = 15) {
  const hits: number[][] = [];
  for (let i = 1; i <= count; i++) {
    const hp = victim.hp;
    b.step();
    if (hp !== victim.hp) hits.push([i, hp - victim.hp]);
  }
  return hits;
}
const forecast = (b: Battle, victim: Entity) =>
  areaDamagePackets(victim, b.areas).map((p) => [p.step, p.damage]);

it.each([6, 11, 16])(
  "keeps the level %i fire vortex through landing, caster loss and expiry",
  (level) => {
    const b = game(level);
    const { actor, center, side } = fire(b);
    const pulse = levelAmount("wizard", level, 43);
    const shot = levelAmount("wizard", level, 261);
    expect(center.maxHp - center.hp).toBe(shot + pulse);
    expect(side.maxHp - side.hp).toBe(pulse);
    b["hurt"](actor, actor.hp);
    const next = [
      [6, pulse],
      [12, pulse],
    ];
    const frames = projectAreaFrames(side, b.areas, 15);
    expect(forecast(b, side)).toEqual(next);
    expect(trace(b, side)).toEqual(next);
    expect(b.areas).toHaveLength(0);
    expect(side.x).toBeCloseTo(frames.at(-1)!.position.x, 8);
    expect(b.mastery!.counts.get("wizard/DealDamage")).toBe(shot + pulse * 6);
    expect(b.mastery!.counts.has("tornado/DealDamage")).toBe(false);
    expect(
      Object.fromEntries(collectionStats("wizard", level, "hero")),
    ).toMatchObject({
      "Air shot damage": shot,
      "Vortex per hit": pulse,
    });
  },
);

it("resamples the vortex and lets a shield absorb an entire pulse", () => {
  const b = game(11);
  const { side } = fire(b);
  const newcomer = b["spawn"]("knight", "red", 5, 16, false, 0);
  newcomer.active = false;
  newcomer.shield = 1;
  side.x = 16;
  const before = side.hp;
  expect(trace(b, newcomer)).toEqual([[12, 43]]);
  expect(newcomer.shield).toBe(0);
  expect(side.hp).toBe(before);
});

it.each([6, 11, 16])(
  "matches both level %i whirlwind hits and pull positions with the forecast",
  (level) => {
    const b = game(level);
    const actor = caster(b, "valkyrie");
    const side = b["spawn"]("giant", "red", actor.x, actor.y - 4, false, 0);
    side.active = false;
    b["releaseAttack"](actor, side, actor.damage);
    const tower = b.entities.find((e) => e.team === "red" && !e.king)!;
    tower.x = actor.x + 4;
    tower.y = actor.y;
    const damage = levelAmount("valkyrie", level, 40);
    const crown = levelAmount("valkyrie", level, 10);
    const times = [2, 14];
    const positions = projectAreaFrames(side, b.areas, 15);
    const projected = times.map((i) => [i, damage]);
    expect(forecast(b, side)).toEqual(projected);
    expect(forecast(b, tower)).toEqual(times.map((i) => [i, crown]));
    expect(perspective(snapshot(b), "red").areas![0]).toMatchObject({
      team: "red",
      wind: { style: "valkyrie", damage, towerDamage: crown },
    });
    expect(trace(b, side)).toEqual(projected);
    expect(side.y).toBeCloseTo(positions.at(-1)!.position.y, 8);
    expect(tower.maxHp - tower.hp).toBe(crown * 2);
    expect(b.mastery!.counts.get("valkyrie/DealDamage")).toBe(
      2 * (damage + crown),
    );
    expect(
      Object.fromEntries(collectionStats("valkyrie", level, "evo")),
    ).toMatchObject({
      "Whirlwind per hit": damage,
      "Tower per hit": crown,
    });
  },
);

it("moves the whirlwind center with the caster and keeps the last location on death", () => {
  const b = game(11);
  const actor = caster(b, "valkyrie");
  const enemy = b["spawn"]("giant", "red", 14, 24, false, 0);
  enemy.active = false;
  b["releaseAttack"](actor, enemy, actor.damage);
  expect(trace(b, enemy, 2)).toEqual([]);
  actor.x = 11;
  b.step();
  expect(b.areas[0].x).toBe(11);
  b["hurt"](actor, actor.hp);
  expect(trace(b, enemy, 12)).toEqual([[11, 40]]);
});

it.each([false, true])(
  "predicts ranked Tornado damage without double scaling (Mirror %s)",
  (copied) => {
    const b = game(16);
    const tower = b.entities.find((e) => e.team === "red" && e.king)!;
    const damage = copied
      ? copiedAmount(mirrorAmount(23, true), 17)
      : levelAmount("tornado", 16, 23);
    tower.hp = 2 * damage;
    b.players.blue.lastPlayed = "tornado";
    const id = copied ? "mirror" : "tornado";
    expect(b.play("blue", stageCard(b, "blue", id), tower.x, tower.y).ok).toBe(
      true,
    );
    expect(launchedKingDeadline("red", b.entities, [], b.areas)).toBe(18);
    const hits = [
      [2, damage],
      [18, damage],
    ];
    expect(forecast(b, tower)).toEqual(hits);
    expect(trace(b, tower, 18)).toEqual(hits);
    expect(b.winner).toBe("blue");
    expect(b.mastery!.counts.has("tornado/DealDamage")).toBe(!copied);
  },
);

it("keeps single-impact fire and fixed whirlwind damage in rules 133", () => {
  const b = game(16, true);
  const { side } = fire(b);
  expect(side.maxHp - side.hp).toBe(levelAmount("wizard", 16, 43));
  expect(trace(b, side)).toEqual([]);
  const v = game(16, true);
  const actor = caster(v, "valkyrie");
  const enemy = v["spawn"]("giant", "red", 5, 20, false, 0);
  enemy.active = false;
  v["releaseAttack"](actor, enemy, 1);
  expect(trace(v, enemy)).toEqual([2, 14].map((t) => [t, 40]));
  expect(windPreview("wizard", "hero", HEALING_RULES, 16)).toBe("");
  expect(heroDetails("wizard", HEALING_RULES)).toContain("Tornado damage · 43");
});

it("separates the Wizard shield and flight previews", () => {
  const details = Object.fromEntries(
    cardDetails("wizard", undefined, true).stats.map((s) => [s.label, s.value]),
  );
  expect(details).toMatchObject({
    "Shield hitpoints": "176",
    "Shield blast": "281",
    "Blast radius": "3 tiles",
  });
  const evoRows = upgradeStats("wizard", 11, "evo");
  expect(evoRows.map((r) => r.label)).toContain("Shield blast");
  expect(evoRows.map((r) => r.label)).not.toContain("Vortex per hit");
  expect(upgradeStats("wizard", 11, "hero").map((r) => r.label)).not.toContain(
    "Shield",
  );
});

it("restores the same ranked match from flight and between fire hits", () => {
  const b = new Battle({
    deck: [...deck],
    enemyDeck: [...deck],
    levels: Object.fromEntries(deck.map((id) => [id, 6])),
    seed: 1,
    ai: false,
    hero: "wizard",
  });
  expect(b.play("blue", b.players.blue.hand.indexOf("wizard"), 4, 20).ok).toBe(
    true,
  );
  expect(b.play("red", b.players.red.hand.indexOf("giant"), 4, 13).ok).toBe(
    true,
  );
  for (let i = 0; i < 30; i++) b.step();
  expect(b.activateAbility("blue", "wizard").ok).toBe(true);
  while (b.tick < 150) b.step();

  const replay = new Battle({
    replay: JSON.parse(JSON.stringify(b.exportReplay())),
  });
  while (replay.tick < b.tick && !replay.projectiles.some((p) => p.fireVortex))
    replay.step();
  expect(replay.projectiles.find((p) => p.fireVortex)?.vortexDamage).toBe(27);
  const launch = replay.captureReplayCheckpoint();
  while (replay.tick < b.tick && !replay.areas.some((a) => a.fireVortex))
    replay.step();
  for (let i = 0; i < 7; i++) replay.step();
  const vortex = replay.areas.find((a) => a.fireVortex);
  expect(vortex?.damageAt).toBeCloseTo(0.4);
  expect(vortex?.wind?.damage).toBe(27);
  const betweenHits = replay.captureReplayCheckpoint();
  for (const restore of [betweenHits, launch, betweenHits]) {
    restore();
    while (replay.tick < b.tick) replay.step();
    expect(replay.entities).toEqual(b.entities);
    expect(replay.areas).toEqual(b.areas);
  }
});

it("applies the same radius cutoff to the initial fire hit and later pulses", () => {
  const b = game(11);
  const actor = caster(b, "wizard");
  const victim = (x: number) => {
    const target = b["spawn"]("giant", "red", x, 19, false, 0);
    Object.assign(target, { active: false, radius: 0.5, speed: 0 });
    return target;
  };
  const center = victim(5);
  const splash = victim(6.75);
  const edge = victim(9.5);
  const inside = victim(9.49);
  b["releaseAttack"](actor, center, actor.damage);
  for (let i = 0; i < 45 && !b.areas.length; i++) b.step();
  expect(splash.maxHp - splash.hp).toBe(261 + 43);
  expect(inside.maxHp - inside.hp).toBe(43);
  expect(edge.hp).toBe(edge.maxHp);
  expect(forecast(b, edge)).toEqual([]);
  expect(trace(b, edge)).toEqual([]);
  expect(inside.maxHp - inside.hp).toBe(3 * 43);
});
