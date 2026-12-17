import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Battle, type Team } from "../src/game/engine";
import { cardsForRules } from "../src/game/cards";
import { combatTraits } from "../src/game/combat";
import { pendingKingPackets } from "../src/game/king-defense";
import { resolveWindup } from "../src/game/tornado-pull";
import { attackFlight } from "../src/game/attack-flight";
import { combatAudioPlan } from "../src/game/combat-audio";
import { deathAudioPlan } from "../src/game/death-audio";
import { snapshot, perspective } from "../src/network/perspective";
import {
  battleEventCursor, packPeerState, unpackPeerState, type EventBaseline,
  type EventCursor, type PeerStatePacket,
} from "../src/network/peer-event-window";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";
import manifest from "../reference/client/apk-musketeers-manifest.json";

const card = "three-musketeers";
function squad(team: Team = "blue", old = false) {
  const options = { seed: 8, ai: false };
  const battle = old ? archivedBattle(72, options) : new Battle(options);
  for (const tower of battle.entities) tower.active = false;
  battle.players[team].elixir = 10;
  const y = team === "blue" ? 23 : 9;
  expect(battle.play(team, stageCard(battle, team, card), 9, y).ok).toBe(true);
  const members = battle.entities.filter(e => e.kind === "troop");
  const step = (ticks: number) => {
    for (let i = 0; i < ticks; i++) battle.step();
  };
  return { battle, members, step };
}

function duel(slot: number, distance: number, air = false) {
  const group = squad();
  const { battle, members } = group;
  const actor = members[slot];
  for (const unit of members) unit.active = unit === actor;
  Object.assign(actor, { x: 4, y: 21, deploy: 0, cooldown: 0, speed: 0 });
  const id = air ? "baby-dragon" : "knight";
  battle.players.red.elixir = 10;
  expect(battle.play("red", stageCard(battle, "red", id), 4, 10).ok).toBe(true);
  const target = battle.entities.find(e => e.card === id)!;
  Object.assign(target, { x: 4, y: actor.y - distance, deploy: 0, active: false });
  return { ...group, actor, target };
}

describe("17.456.261206 Three Musketeers", () => {
  it("pins the card, action and inherited projectile data without changing the single Musketeer", () => {
    expect(createHash("sha256").update(readFileSync("src/game/apk-musketeers-settings.json")).digest("hex"))
      .toBe(manifest.settingsSha256);
    expect(cardsForRules(73).musketeer).toBe(cardsForRules(72).musketeer);
    expect(cardsForRules(73)[card]).toMatchObject({
      cost: 9, count: 3, hp: 906, damage: 204, range: 6, hitsAir: true, interval: 1.3,
    });
    expect(squad("blue", true).members.map(e => [e.card, e.hp, e.damage, e.squadSlot]))
      .toEqual(Array(3).fill(["musketeer", 720, 218, undefined]));
  });

  it.each(["blue", "red"] as const)("retains the %s formation order and individual windups through Clone", team => {
    const { battle, members, step } = squad(team);
    const direction = team === "blue" ? 1 : -1;
    expect(members.map(e => e.x)).toEqual([9, 9 - direction, 9 + direction]);
    expect(members.map(e => e.squadSlot)).toEqual([0, 1, 2]);
    expect(members.map(e => combatTraits(e).windup)).toEqual([0.6, 0.65, 0.6]);
    expect(members.map(e => e.deployVisualDelay ?? 0)).toEqual([0, 0.1, 0.2]);
    expect(members.every(e => e.deploy === 1 && e.radius === 0.5)).toBe(true);
    step(33);
    battle.players[team].elixir = 10;
    expect(battle.play(team, stageCard(battle, team, "clone"), 9, team === "blue" ? 23 : 9).ok).toBe(true);
    step(25);
    const copies = battle.entities.filter(e => e.clone);
    expect(copies.map(e => e.squadSlot)).toEqual([0, 1, 2]);
    expect(copies.every(e => !e.pendingAttack && e.hp === 1 && e.card === card)).toBe(true);
  });

  it.each([0, 1, 2])("fires the inherited shot on the release tick of member %i", slot => {
    const { battle, actor, target, step } = duel(slot, 5);
    step(1);
    const ticks = slot === 1 ? 20 : 18;
    expect(actor.pendingAttack?.damage).toBe(204);
    expect(actor.melee).toBeUndefined();
    const shot = attackFlight(actor, target)!;
    expect(shot.speed).toBeCloseTo(1000 / 60);
    expect(shot.start.y).toBeCloseTo(actor.y - 0.75);
    step(ticks - 1);
    expect(battle.projectiles).toHaveLength(0);
    step(1);
    expect(battle.projectiles[0]).toMatchObject({
      style: card, damage: 204, homing: true, target: target.id, source: actor.id,
    });
    step(12);
    expect(target.maxHp - target.hp).toBe(204);
  });

  it("locks the ground attack at windup and reevaluates distance next cycle", () => {
    const { battle, actor, target, step } = duel(0, 1.5);
    step(1);
    expect(actor.melee).toBe(true);
    expect(actor.pendingAttack?.damage).toBe(314);
    expect(attackFlight(actor, target)).toBeUndefined();
    target.y = actor.y - 4;
    step(17);
    expect(target.hp).toBe(target.maxHp);
    step(1);
    expect(target.maxHp - target.hp).toBe(314);
    expect(battle.projectiles).toHaveLength(0);
    expect(battle.events.at(-1)).toMatchObject({ effect: "hit:squad-melee", card, value: 314 });
    step(21);
    expect(actor.melee).toBeUndefined();
    expect(actor.pendingAttack?.damage).toBe(204);
  });

  it.each([true, false])("projects a fresh mode on a stun retarget, close=%s", close => {
    const { actor, target, step, battle } = duel(0, close ? 5 : 1.5);
    step(1);
    actor.attackPausedByStun = true;
    const king = battle.entities.find(e => e.king && e.team === "red")!;
    Object.assign(king, { active: true, x: actor.x, y: actor.y - (close ? 2 : 5) });
    const frames = Array.from({ length: 22 }, (_, i) => ({
      position: { x: actor.x, y: i ? king.y + (close ? 5 : 2) : actor.y },
      areaPositions: [], boost: 0, slow: 0, stun: 0,
    }));
    const projection = resolveWindup(actor, target, frames, undefined, [king]);
    expect(projection.retarget).toBe(king);
    const [packet] = pendingKingPackets(actor, king, projection, 0, [king], target);
    expect(packet.damage).toBe(close ? 314 : 204);
    expect(packet.step === projection.releaseStep).toBe(close);
    expect(actor.pendingAttack?.damage).toBe(close ? 204 : 314);
    expect(!!actor.melee).toBe(!close);
  });

  it("uses ranged damage against air even at point-blank distance", () => {
    const { actor, target, step } = duel(1, 1.5, true);
    step(1);
    expect(actor.melee).toBeUndefined();
    expect(actor.pendingAttack?.damage).toBe(204);
    expect(attackFlight(actor, target)).toBeDefined();
    step(25);
    expect(target.maxHp - target.hp).toBe(204);
  });

  it("preserves identity and attack changes in red-side incremental peer snapshots", () => {
    const { battle, actor, target, step } = duel(1, 1.5);
    let cursor: EventCursor | undefined, baseline: EventBaseline | undefined;
    const send = () => {
      const msg = { type: "state" as const, matchId: "squad", countdownMs: 0, state: snapshot(battle) };
      const packet: PeerStatePacket = JSON.parse(JSON.stringify(packPeerState(msg, cursor, true)));
      if (cursor) expect(packet.delta).toBeDefined();
      const received = packet.delta ? unpackPeerState(packet.message, packet.eventWindow, baseline, packet) : packet.message;
      cursor = battleEventCursor(msg, true);
      baseline = { matchId: msg.matchId, events: received.state.events, state: received.state };
      const guest = perspective(received.state, "red").entities.find(e => e.id === actor.id)!;
      expect(guest.squadSlot).toBe(1);
      expect(guest.melee).toBe(actor.melee);
      expect(guest.pendingAttack?.damage).toBe(actor.pendingAttack?.damage);
    };
    send();
    step(1);
    send();
    target.y -= 3;
    step(39);
    send();
  });

  it("selects one of the new cues on attack release and keeps the archived voice for death", () => {
    expect(combatAudioPlan(card, "launch", 41)[0].file).toContain("three_musketeers_atk_");
    expect(combatAudioPlan(card, "impact-special", 41)[0].file).toContain("melee_atk_");
    expect(combatAudioPlan(card, "spawn", 41)[0].maximum).toBe(1);
    expect(deathAudioPlan(card, 41)).toEqual(deathAudioPlan("musketeer", 41));
  });
});
