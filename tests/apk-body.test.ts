import { expect, it } from "vitest";
import manifest from "../reference/client/apk-body-manifest.json";
import body from "../src/game/apk-body-settings.json";
import { combatTraits } from "../src/game/combat";
import { CARD_MAP } from "../src/game/cards";
import { deploymentRadius, deploymentTime } from "../src/game/deployment";
import { isPlayableCard } from "../src/game/playable-cards";
import { advanceMovement } from "../src/game/movement";
import { TICKS_PER_SECOND } from "../src/game/match-pacing";
import { Battle } from "../src/game/engine";
import { perspective, snapshot } from "../src/network/perspective";
import { cardDetails } from "../src/ui/card-details";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

it("covers every troop and child with the package mass, radius and deploy time", () => {
  const troops = Object.values(CARD_MAP).filter(c => c.kind === "troop");
  expect(Object.keys(body.mass).sort()).toEqual(troops.map(c => c.id).sort());
  for (const { id } of troops) {
    const key = id as keyof typeof body.mass;
    expect(body.mass[key], id).toBeGreaterThan(0);
    expect(deploymentRadius(id), id).toBe(manifest.collisionRadii[key]);
    expect(deploymentTime(id), id).toBe(id === "golem" ? 3 : id === "princess" ? 1.2 : 1);
  }
  for (const { id } of Object.values(CARD_MAP)) {
    if (id !== "princess") expect(deploymentTime(id), id).toBe(deploymentTime(id, 91));
  }
});

it("resolves each troop's targeting, attack clock and projectile from the package", () => {
  const speeds: Partial<Record<keyof typeof body.mass, number>> = manifest.projectileSpeeds;
  for (const id of Object.keys(body.mass) as (keyof typeof body.mass)[]) {
    const card = CARD_MAP[id];
    const traits = combatTraits({ card: id });
    expect(traits.sight, id).toBe(manifest.sights[id] / 1000);
    expect(traits.windup, id).toBe(manifest.windupMs[id] / 1000);
    expect(traits.ignoresKnockback, id).toBe(manifest.ignoresKnockback.includes(id));
    expect(!!card.air, id).toBe(manifest.flying.includes(id));
    expect(!!card.buildingsOnly, id).toBe(manifest.buildingsOnly.includes(id));
    // The Golems' air damage applies to the death blast. Their ordinary
    // attacks have the same building-only filter as other building hunters.
    if (!card.buildingsOnly) expect(!!card.hitsAir, id).toBe(manifest.attacksAir.includes(id));
    const speed = speeds[id];
    if (speed === undefined) expect(traits.projectile, id).toBeNull();
    else {
      expect(traits.projectile?.speed, id).toBe(speed / 60);
      expect(traits.projectile?.homing, id).toBe(!manifest.nonHoming.includes(id));
    }
  }
});

it("moves each unmodified troop and summoned child at its source speed", () => {
  expect(Object.keys(manifest.speeds).sort()).toEqual(Object.keys(body.mass).sort());
  for (const id of Object.keys(manifest.speeds) as (keyof typeof manifest.speeds)[]) {
    const { speed, air } = CARD_MAP[id];
    const expected = manifest.speeds[id] / 60;
    expect(speed, id).toBe(expected);
    const unit = { card: id, air: !!air, speed, x: 4, y: 10, move: 0, chargeDistance: 0 };
    const target = { x: 4, y: 3 };
    for (let tick = 0; tick < TICKS_PER_SECOND; tick++) advanceMovement(unit, target);
    expect(10 - unit.y, id).toBeCloseTo(expected, 9);
  }
});

it.each(["blue", "red"] as const)("keeps the %s Princess inactive during the extra deploy time", team => {
  const options = { seed: 5, ai: false };
  const live = new Battle(options);
  const prior = archivedBattle(91, options);
  for (const b of [live, prior]) {
    const delay = b === live ? 1.2 : 1;
    const y = team === "blue" ? 22 : 10;
    expect(b.play(team, stageCard(b, team, "princess"), 4, y).ok).toBe(true);
    const unit = b.entities.find(e => e.card === "princess")!;
    expect(unit.deploy).toBe(delay);
    expect(perspective(snapshot(b), team).entities.find(e => e.id === unit.id)?.deploy).toBe(delay);
    expect(cardDetails("princess", b.rulesVersion).stats.find(s => s.label === "Deploy time")?.value)
      .toBe(delay + " s");
    for (let i = 0; i < 35; i++) b.step();
    expect(unit.deploy > 0).toBe(b === live);
    if (b === live) expect(unit.y).toBe(y);
    b.step();
    expect(unit.deploy).toBeLessThanOrEqual(0);
  }
});

const directTroops = Object.values(CARD_MAP)
  .filter(c => c.kind === "troop" && isPlayableCard(c.id))
  .map(c => c.id);

for (const team of ["blue", "red"] as const) {
  it.each(directTroops)("ends " + team + " %s deployment on its scheduled tick", id => {
    const b = new Battle({ seed: 7, ai: false });
    b.players[team].elixir = 10;
    expect(b.play(team, stageCard(b, team, id), 4, team === "blue" ? 22 : 10).ok).toBe(true);
    if (id === "miner") {
      expect(b.entities.some(e => e.kind === "troop")).toBe(false);
      for (let i = 0; i < 90 && b.projectiles.length; i++) b.step();
    }
    const units = b.entities.filter(e => e.kind === "troop");
    expect(units.length).toBeGreaterThan(0);
    const ticks = Math.round(deploymentTime(id) * TICKS_PER_SECOND);
    for (const e of units) {
      expect(e.deploy).toBe(deploymentTime(id));
      expect(!!e.nativePendingRange, e.card).toBe(Object.hasOwn(manifest.projectileSpeeds, e.card));
    }
    for (let i = 1; i < ticks; i++) b.step();
    for (const e of units) expect(e.deploy).toBeCloseTo(1 / TICKS_PER_SECOND, 10);
    b.step();
    for (const e of units) expect(e.deploy).toBe(0);
  });
}

it.each(["knight", "golem"] as const)("keeps the extra %s tick for rules 92", id => {
  const b = archivedBattle(92, { seed: 7, ai: false });
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b, "blue", id), 4, 22).ok).toBe(true);
  const unit = b.entities.find(e => e.card === id)!;
  for (let i = 0; i < deploymentTime(id) * TICKS_PER_SECOND; i++) b.step();
  expect(unit.deploy).toBeGreaterThan(0);
  b.step();
  expect(unit.deploy).toBeLessThanOrEqual(0);
});
