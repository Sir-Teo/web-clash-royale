import { archivedBattle } from "./helpers/archived-battle";
import { describe, expect, it } from "vitest";
import { Battle, STEP, type Team } from "../src/game/engine";
import type { CardId } from "../src/game/cards";
import iceWizard from "../src/game/ice-wizard-data.json" with { type: "json" };
import { projectTornadoWindup } from "../src/game/tornado-pull";
import { perspective, snapshot } from "../src/network/perspective";

const deck: CardId[] = [
  "rage", "tombstone", "tesla", "cannon", "elixir-collector", "giant", "knight", "archers",
];
const battle = (seed: number) => archivedBattle(77, { seed, ai: false, deck, enemyDeck: deck });
const advance = (world: Battle, tick: number) => {
  for (let i = world.tick; i < tick; i++) world.step();
  expect(world.tick).toBe(tick);
};
const play = (world: Battle, team: Team, card: CardId, y: number) =>
  expect(world.play(team, world.players[team].hand.indexOf(card), 4, y).ok).toBe(true);

describe("Structure speed effects", () => {
  it("accelerates a pending Crown Tower shot and a Cannon without speeding up decay", () => {
    const world = battle(16);
    play(world, "blue", "cannon", 22);
    play(world, "red", "giant", 14);
    advance(world, 123);
    const tower = world.entities.find((e) => e.team === "blue" && e.lane === "left")!;
    const cannon = world.entities.find((e) => e.card === "cannon")!;
    const giant = world.entities.find((e) => e.card === "giant")!;
    expect(tower.pendingAttack?.target).toBe(giant.id);
    play(world, "blue", "rage", 23);
    const forecast = projectTornadoWindup(tower, giant, world.areas, undefined, undefined, undefined, 77);
    const cooldown = cannon.cooldown;
    const hp = cannon.hp;
    world.step();
    expect(cannon.rage?.remaining).toBeCloseTo(2 - STEP);
    expect(cooldown - cannon.cooldown).toBeCloseTo(STEP * 1.34);
    expect(hp - cannon.hp).toBeCloseTo((cannon.maxHp / cannon.lifetime!) * STEP);
    expect(giant.rage).toBeUndefined();
    const guest = perspective(snapshot(world), "red");
    expect(guest.areas?.[0]).toMatchObject({ team: "red", rageAffectsStructures: true });
    expect(guest.entities.find((e) => e.id === tower.id)?.rage).toEqual(tower.rage);
    expect(tower.rage).toBeDefined();

    advance(world, 147);
    const recording = world.exportReplay();
    const restored = new Battle({ replay: recording });
    const earlier = new Battle({ replay: { ...recording, version: 59 } });
    advance(restored, 147);
    advance(earlier, 147);
    const shot = (b: Battle) => b.audioEvents.find(
      (a) => a.actor === tower.id && a.phase === "launch",
    )?.time;
    expect(forecast.releaseStep).toBe(18);
    expect(shot(world)).toBeCloseTo((123 + forecast.releaseStep!) * STEP);
    expect(shot(earlier)).toBeCloseTo(147 * STEP);
    expect(snapshot(restored)).toEqual(snapshot(world));
    expect(restored.audioEvents).toEqual(world.audioEvents);
  });

  it.each([
    { card: "tombstone", seed: 49, deployAt: 0, rageAt: 48, boosted: 100, historical: 118 },
    { card: "elixir-collector", seed: 1, deployAt: 85, rageAt: 260, boosted: 343, historical: 371 },
  ] as const)("advances the $card production pulse but not its lifetime", ({
    card, seed, deployAt, rageAt, boosted, historical,
  }) => {
    // Both sides of this historical comparison require identical opening hands.
    const world = new Battle({ replay: { ...battle(seed).exportReplay(), version: 67 } });
    advance(world, deployAt);
    play(world, "blue", card, 22);
    advance(world, rageAt);
    const building = world.entities.find((e) => e.card === card)!;
    const hp = building.hp;
    play(world, "blue", "rage", 22);
    world.step();
    expect(hp - building.hp).toBeCloseTo((building.maxHp / building.lifetime!) * STEP);
    advance(world, historical);
    const earlier = new Battle({ replay: { ...world.exportReplay(), version: 59 } });
    advance(earlier, historical);
    const activePulse = (b: Battle) => b.audioEvents.find((e) =>
      e.time > rageAt * STEP &&
      (card === "tombstone"
        ? e.phase === "spawn" && e.profile === "skeletons"
        : e.phase === "collect" && e.actor === building.id),
    )?.time;
    expect(activePulse(world)).toBeCloseTo(boosted * STEP);
    expect(activePulse(earlier)).toBeCloseTo(historical * STEP);
  });

  it("skips a fully hidden Tesla while refreshing nearby friendly towers", () => {
    const world = battle(2);
    play(world, "blue", "tesla", 22);
    advance(world, 85);
    const tesla = world.entities.find((e) => e.card === "tesla")!;
    const tower = world.entities.find((e) => e.team === "blue" && e.lane === "left")!;
    expect(tesla.burrow?.phase).toBe("hidden");
    play(world, "blue", "rage", 23);
    world.step();
    expect(tower.rage?.remaining).toBeCloseTo(2 - STEP);
    expect(tesla.rage).toBeUndefined();
  });

  it("slows Collector production after a legal Ice Wizard hit without slowing its decay", () => {
    const enemyDeck = deck.map((card) => card === "cannon" ? "ice-wizard" : card);
    const initial = new Battle({ seed: 9, ai: false, deck, enemyDeck });
    const world = new Battle({ replay: { ...initial.exportReplay(), version: 67 } });
    advance(world, 85);
    play(world, "blue", "elixir-collector", 18);
    play(world, "red", "ice-wizard", 14);
    advance(world, 141);
    const collector = world.entities.find((e) => e.card === "elixir-collector")!;
    expect(collector.slow?.remaining).toBe(iceWizard.slowDuration);
    expect(collector.deploy).toBeLessThanOrEqual(0);
    const hp = collector.hp;
    const production = collector.spawnTimer;
    world.step();
    const earlier = new Battle({ replay: { ...world.exportReplay(), version: 59 } });
    advance(earlier, world.tick);
    const historical = earlier.entities.find((e) => e.id === collector.id)!;
    expect(historical.slow).toEqual(collector.slow);
    expect(production - historical.spawnTimer).toBeCloseTo(STEP, 8);
    expect(production - collector.spawnTimer).toBeCloseTo(STEP * iceWizard.spawnSpeedMultiplier, 8);
    expect(hp - collector.hp).toBeCloseTo((collector.maxHp / collector.lifetime!) * STEP, 8);

    advance(earlier, 371);
    advance(world, 495);
    const firstCollect = (b: Battle) =>
      b.audioEvents.find((e) => e.phase === "collect" && e.actor === collector.id)?.time;
    expect(firstCollect(earlier)).toBeCloseTo(371 * STEP, 8);
    expect(firstCollect(world)).toBeCloseTo(495 * STEP, 8);
    const replay = new Battle({ replay: world.exportReplay() });
    advance(replay, world.tick);
    expect(snapshot(replay)).toEqual(snapshot(world));
    expect(replay.audioEvents).toEqual(world.audioEvents);
  });
});
