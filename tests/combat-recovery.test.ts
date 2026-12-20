import { expect, it } from "vitest";
import { Battle, type Replay } from "../src/game/engine";
import { CURRENT_RULES } from "../src/game/match-pacing";
import { chargeProgress, chargeRange, isCharging } from "../src/game/charge";
import { canPauseAttack } from "../src/game/attack-stun";
import type { CardId } from "../src/game/cards";
import fixture from "./fixtures/inferno-relock.json";
import { stageCard } from "./fixtures/hand";

function advance(b: Battle, tick: number) {
  while (b.tick < tick && !b.winner) b.step();
}

it.each([128, CURRENT_RULES])("keeps the evolved beam clock finite across a relock under rules %i", version => {
  const replay = { ...fixture.match.replay, version } as Replay;
  const b = new Battle({ replay });
  const locks = new Set<number>();
  while (b.tick < replay.duration && !b.winner) {
    b.step();
    for (const e of b.entities) if (e.evolved && e.inferno) {
      locks.add(e.inferno.target);
      expect(Number.isFinite(e.inferno.elapsed)).toBe(true);
    }
  }
  expect(locks.size).toBeGreaterThan(1);
  expect(b.winner).toBe(fixture.match.winner);
  expect(b.tick).toBe(replay.duration);
});

it.each(["vines", "goblin-curse"] as const)("restores pending %s ticks on repeated practice rewinds", card => {
  const b = new Battle({ ai: true, think: () => {}, seed: 1,
    deck: [card, "archers", "knight", "bomber", "minions", "fireball", "mini-pekka", "arrows"] });
  advance(b, 20);
  expect(b.play("blue", b.players.blue.hand.indexOf(card), 3.5, 6.5).ok).toBe(true);
  advance(b, 60);
  const restore = b.capturePracticeCheckpoint();
  advance(b, 119);
  const expected = structuredClone(b.entities);
  if (card === "vines") expect(expected.some(e => e.hp === 2982)).toBe(true);
  for (let n = 0; n < 2; n++) {
    restore();
    advance(b, 119);
    expect(b.entities).toEqual(expected);
  }
});

function duel(blue: CardId, red: CardId) {
  return new Battle({
    ai: false, seed: 2, hero: blue === "wizard" ? blue : undefined,
    deck: [blue, ...fixture.match.replay.deck.slice(1)] as CardId[],
    enemyDeck: [red, ...fixture.match.replay.enemyDeck.slice(1)] as CardId[],
  });
}

it("does not restart an expired Wizard flight after grounding ends", () => {
  const b = duel("wizard", "vines");
  expect(b.play("blue", b.players.blue.hand.indexOf("wizard"), 3.5, 22.5).ok).toBe(true);
  advance(b, 33);
  expect(b.activateAbility("blue", "wizard").ok).toBe(true);
  advance(b, 95);
  const wizard = b.entities.find(e => e.hero === "wizard")!;
  expect(wizard.air).toBe(true);
  expect(b.play("red", b.players.red.hand.indexOf("vines"), 3.5, 20.5).ok).toBe(true);
  advance(b, 140);
  expect(wizard.groundedUntil).toBeGreaterThan(b.time);
  advance(b, 183);
  expect(wizard.groundedUntil).toBeUndefined();
  expect(wizard.air).toBe(false);
});

it.each(["ram-rider", "goblin-giant"] as const)("keeps concealed troops out of %s mounted attacks", card => {
  const b = duel(card, "royal-ghost");
  b.players.blue.elixir = 10;
  expect(b.play("blue", b.players.blue.hand.indexOf(card), 3.5, 18.5).ok).toBe(true);
  expect(b.play("red", b.players.red.hand.indexOf("royal-ghost"), 3.5, 13.5).ok).toBe(true);
  advance(b, 59);
  const ghost = b.entities.find(e => e.card === "royal-ghost")!;
  expect(ghost.invisibleUntil).toBeGreaterThan(b.time);
  expect(ghost.hp).toBe(ghost.maxHp);
});

it("uses the recruit charge threshold for movement, presentation and stun", () => {
  const b = new Battle({ ai: false });
  const recruit = b["spawn"]("royal-recruits", "blue", 4, 20, false, 0);
  expect(recruit.chargeDistance).toBeUndefined();
  const range = chargeRange(recruit.card);
  expect(Number.isFinite(range)).toBe(true);
  recruit.chargeDistance = range / 2;
  expect(chargeProgress(recruit)).toBe(0.5);
  recruit.chargeDistance = range;
  expect(isCharging(recruit)).toBe(true);
  Object.assign(recruit, { pendingAttack: { damage: recruit.damage * 2 } });
  expect(canPauseAttack(recruit)).toBe(false);
  expect(canPauseAttack(recruit, 128)).toBe(true);
});

it("blocks a captive's ability and holds an already paid cast until release", () => {
  const b = new Battle({ ai: false });
  const miner = b["spawn"]("mighty-miner", "blue", 4, 20, false, 0);
  const cage = b["spawn"]("goblin-cage", "red", 4, 20, false, 0);
  miner.capturedBy = cage.id;
  const before = b.players.blue.elixir;
  expect(b.activateAbility("blue", "mighty-miner").ok).toBe(false);
  expect(b.players.blue.elixir).toBe(before);
  miner.capturedBy = undefined;
  expect(b.activateAbility("blue", "mighty-miner").ok).toBe(true);
  miner.capturedBy = cage.id;
  b.tick = miner.triggerTick!;
  b["resolveCasts"]();
  expect(miner.triggerTick).toBe(b.tick + 1);
  expect(miner.tunneling).toBeFalsy();
  cage.hp = 0;
  b.tick++;
  b["resolveCasts"]();
  expect(miner.tunneling).toBeTruthy();
});

it("credits a copied direct spell to Mirror independently of the original", () => {
  const b = new Battle({ seed: 41, mode: "seven", ai: false, trackMastery: true,
    deck: ["fireball", "mirror", "baby-dragon", "giant", "wizard", "bats", "bomber", "log"] });
  advance(b, 120);
  for (const card of ["fireball", "mirror"] as const) {
    expect(b.play("blue", b.players.blue.hand.indexOf(card), 3.5, 6.5).ok).toBe(true);
    advance(b, b.tick + 120);
  }
  expect(b.mastery!.counts.get("fireball/DealDamage")).toBe(159);
  expect(b.mastery!.counts.get("mirror/DealDamage")).toBe(174);
});

it.each([2, 3])("counts distinct troops hit by Vines across pulses with %i targets", n => {
  const b = duel("vines", "knight");
  const game = new Battle({ deck: b.deck, ai: false, trackMastery: true });
  for (let i = 0; i < n; i++) game["spawn"]("knight", "red", 3 + i, 11, false, 0).speed = 0;
  expect(game.play("blue", stageCard(game, "blue", "vines"), 4, 11).ok).toBe(true);
  advance(game, 135);
  expect(game.mastery!.counts.get("vines/DebuffUnitsSingleDeploy") ?? 0).toBe(n === 3 ? 1 : 0);
});

it("only counts incoming troop hits for Knight", () => {
  const b = new Battle({ ai: false, trackMastery: true });
  const knight = b["spawn"]("knight", "blue", 3.5, 9, false, 0);
  const tower = b.entities.find(e => e.team === "red" && e.kind === "tower")!;
  b.mastery!.hit(knight, 5, tower, 0);
  expect(b.mastery!.counts.has("knight/ReceiveHits")).toBe(false);
  const enemy = b["spawn"]("knight", "red", 3.5, 10, false, 0);
  b.mastery!.hit(knight, 5, enemy, 0);
  expect(b.mastery!.counts.get("knight/ReceiveHits")).toBe(1);
});

it("restores every pending Healer pulse after the live queue is consumed", () => {
  const b = new Battle({ ai: true, think: () => {}, seed: 1 });
  const healer = b["spawn"]("battle-healer", "blue", 4, 25, false, 0);
  const ally = b["spawn"]("knight", "blue", 4, 24, false, 0);
  ally.hp -= 600;
  b["healerBurst"](healer, false);
  const pulses = structuredClone(ally.heals);
  expect(pulses).toHaveLength(4);
  const restore = b.capturePracticeCheckpoint();
  advance(b, 90);
  const healed = ally.hp;
  expect(ally.heals).toBeUndefined();
  restore();
  const restored = b.entities.find(e => e.id === ally.id)!;
  expect(restored.heals).toEqual(pulses);
  advance(b, 90);
  expect(restored.hp).toBe(healed);
});

it("expires temporary flight on a Wizard clone at the parent's deadline", () => {
  const b = duel("wizard", "vines");
  const wizard = b["spawn"]("wizard", "blue", 4, 25, false, 0);
  wizard.hero = "wizard";
  b["resolveHero"](wizard, "wizard");
  expect(wizard.air).toBe(true);
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b, "blue", "clone"), wizard.x, wizard.y).ok).toBe(true);
  advance(b, 15);
  const copy = b.entities.find(e => e.clone && e.card === "wizard")!;
  expect(copy.air).toBe(true);
  expect(copy.cloneFlightUntil).toBe(wizard.heroUntil);
  advance(b, 120);
  expect(copy.air).toBe(false);
});
