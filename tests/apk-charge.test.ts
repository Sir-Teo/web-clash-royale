import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import charge from "../reference/client/apk-charge-manifest.json";
import movement from "../reference/client/apk-movement-manifest.json";
import { STEP, type Entity } from "../src/game/engine";
import { cardsForRules, type CardId } from "../src/game/cards";
import { banditChargeInRange } from "../src/game/bandit-startup";
import { chargedAttackDamage, isCharging } from "../src/game/charge";
import { pendingKingPackets } from "../src/game/king-defense";
import { advanceMovement } from "../src/game/movement";
import { NativeMovementEffects } from "../src/render/movement-effects";
import { cardDetails } from "../src/ui/card-details";
import { snapshot } from "../src/network/perspective";
import {
  battleEventCursor, packPeerState, unpackPeerState, type EventBaseline,
  type EventCursor, type PeerStatePacket,
} from "../src/network/peer-event-window";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

function deploy(id: CardId, version: 74 | 75) {
  const battle = archivedBattle(version, { ai: false, seed: 47 });
  for (const tower of battle.entities) tower.active = false;
  battle.players.blue.elixir = 10;
  expect(battle.play("blue", stageCard(battle, "blue", id), 4, 22).ok).toBe(true);
  const unit = battle.entities.find(e => e.card === id)!;
  unit.deploy = 0;
  return { battle, unit };
}

const stats = (id: CardId, version: number) =>
  Object.fromEntries(cardDetails(id, version).stats.map(row => [row.label, row.value]));

describe("rules 75 special attacks", () => {
  it("pins the package settings and keeps unrelated bodies shared", () => {
    for (const [kind, manifest] of [["charge", charge], ["movement", movement]] as const)
      expect(createHash("sha256").update(readFileSync(`src/game/apk-${kind}-settings.json`)).digest("hex"))
        .toBe(manifest.settingsSha256);
    expect(cardsForRules(74).knight).toBe(cardsForRules(75).knight);
  });

  it.each([
    ["prince", 2.5, 784, 783],
    ["dark-prince", 3, 467, 532],
    ["battle-ram", 3, 610, 573],
  ] as const)("uses the independently scaled %s impact at the exact threshold", (id, range, before, after) => {
    for (const version of [74, 75] as const) {
      const { unit } = deploy(id, version);
      const threshold = version === 74 && id === "dark-prince" ? 2.5 : range;
      unit.chargeDistance = threshold - 0.001;
      expect(chargedAttackDamage(unit, version)).toBe(unit.damage);
      unit.chargeDistance = threshold;
      const damage = version === 74 ? before : after;
      expect(chargedAttackDamage(unit, version)).toBe(damage);
      expect(stats(id, version)["Charge damage"]).toBe(String(damage));
    }
  });

  it.each([74, 75] as const)("matches travel, visual charge and shield under rules %i", version => {
    const { unit } = deploy("dark-prince", version);
    const fx = new NativeMovementEffects();
    expect(unit.shield).toBe(version === 74 ? 322 : 240);
    expect(unit.radius).toBe(version === 74 ? 0.75 : 0.6);
    expect(deploy("guards", version).unit.shield).toBe(version === 74 ? 242 : 256);
    unit.chargeDistance = 2.4;
    unit.move = 2.4;
    fx.consume([unit], 13, 1, version);
    for (let i = 0; i < 6; i++) advanceMovement(unit, { x: unit.x, y: 3 }, version);
    const bursts = fx.consume([unit], 13, 1.2, version);
    expect(isCharging(unit, version)).toBe(version === 74);
    expect(bursts.some(b => b.effect === "charge:dark-prince")).toBe(version === 74);
    expect(unit.chargeDistance).toBeCloseTo(version === 74 ? 2.7 : 2.6);
  });

  it.each([74, 75] as const)("releases both ram occupants at the specified distance and time under rules %i", version => {
    const { battle, unit } = deploy("battle-ram", version);
    const { x, y } = unit;
    (battle as unknown as { hurt(e: Entity, damage: number): void }).hurt(unit, unit.hp);
    const children = battle.entities.filter(e => e.card === "barbarians");
    expect(children).toHaveLength(2);
    for (const child of children) {
      expect(Math.abs(child.x - x)).toBeCloseTo(version === 74 ? 0.3 : 0.6);
      expect(child.y).toBe(y);
      expect(child.deploy).toBe(version === 74 ? 0.8 : 1);
    }
  });

  it("uses the Bandit admission distance, dash damage and preparation for each deck inspector", () => {
    const actor = { x: 4, y: 20, radius: 0.6 };
    const target = { x: 4, y: 16.4, radius: 0.5 };
    expect(banditChargeInRange(actor, target, false, 74)).toBe(false);
    expect(banditChargeInRange(actor, target, false, 75)).toBe(true);
    expect(stats("bandit", 74)).toMatchObject({ "Dash damage": "387", "Dash preparation": "1 s" });
    expect(stats("bandit", 75)).toMatchObject({ "Dash damage": "389", "Dash preparation": "0.8 s" });
  });

  it("forecasts the same reduced Miner hit as the inspector", () => {
    const { battle, unit } = deploy("prince", 75);
    const king = battle.entities.find(e => e.king && e.team === "red")!;
    const miner = { ...unit, card: "miner" as const, pendingAttack: { damage: 194, remaining: STEP, target: king.id } };
    for (const version of [74, 75]) {
      const packets = pendingKingPackets(miner, king, { position: miner, releaseStep: 1 }, 0, [king], king, version);
      expect(packets[0].damage).toBe(version === 74 ? 78 : 39);
      expect(stats("miner", version)["Crown Tower damage"]).toBe(String(packets[0].damage));
    }
  });

  it("centers the Dark Prince splash forecast on his victim", () => {
    const { battle, unit } = deploy("dark-prince", 75);
    const king = battle.entities.find(e => e.king && e.team === "red")!;
    const target = { ...king, king: false, id: 99, x: king.x + king.radius + 1.05 };
    unit.pendingAttack = { damage: 532, remaining: STEP, target: target.id };
    const project = (x: number) => pendingKingPackets(unit, king,
      { position: { x, y: king.y }, releaseStep: 1 }, 0, [king, target], target);
    expect(project(target.x + 1)[0].damage).toBe(532);
    target.x += 0.1;
    expect(project(target.x - 1)).toEqual([]);
  });

  it("round-trips peer deltas through the 2.5 and 3 tile crossings", () => {
    const { battle, unit } = deploy("dark-prince", 75);
    unit.chargeDistance = 2.4;
    let cursor: EventCursor | undefined, baseline: EventBaseline | undefined;
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 5; j++) battle.step();
      const msg = { type: "state" as const, matchId: "charge", countdownMs: 0, state: snapshot(battle) };
      const packet: PeerStatePacket = JSON.parse(JSON.stringify(packPeerState(msg, cursor, true)));
      if (cursor) expect(packet.delta).toBeDefined();
      const received = packet.delta ? unpackPeerState(packet.message, packet.eventWindow, baseline, packet) : packet.message;
      expect(received.state.entities.find(e => e.id === unit.id)).toMatchObject({
        x: unit.x, y: unit.y, chargeDistance: unit.chargeDistance, shield: 240,
      });
      cursor = battleEventCursor(msg, true);
      baseline = { matchId: msg.matchId, events: received.state.events, state: received.state };
    }
    expect(unit.chargeDistance).toBeGreaterThan(3);
  });
});
