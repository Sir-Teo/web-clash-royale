import { describe, expect, it } from "vitest";
import { Battle, STEP, type Entity } from "../src/game/engine";
import { CARD_MAP } from "../src/game/cards";
import bodies from "../reference/client/apk-body-manifest.json";
import { canJumpRiver, overWater, riverJump } from "../src/game/river";
import { prepareMeleeIntercept } from "../src/game/melee-intercept";
import { createSpellApproachPaths } from "../src/game/spell-approach-paths";
import { attackWindup, combatTraits } from "../src/game/combat";
import { advanceMovement } from "../src/game/movement";
import { cloneParentY, clonePosition, deploymentTime } from "../src/game/deployment";
import { rageForRules } from "../src/game/rage";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";
import { perspective, snapshot } from "../src/network/perspective";
import {
  battleEventCursor, packPeerState, unpackPeerState, type EventBaseline,
  type EventCursor, type PeerStatePacket,
} from "../src/network/peer-event-window";

const riders = ["prince", "dark-prince", "hog-rider"] as const;
function cross(card: typeof riders[number] | "battle-ram", version: 93 | 94, team: "blue" | "red" = "blue") {
  const battle = archivedBattle(version, { ai: false, seed: 112 });
  const slot = stageCard(battle, team, card);
  const blue = team === "blue";
  expect(battle.play(team, slot, blue ? 7.5 : 10.5, blue ? 21 : 11).ok).toBe(true);
  const unit = battle.entities.find(e => e.card === card)!;
  return { battle, unit };
}

describe("packaged river jump", () => {
  it("limits jumping to the three enabled bodies in the full roster", () => {
    const ids = Object.keys(bodies.speeds) as Entity["card"][];
    expect(ids.length).toBe(52);
    expect(ids.filter(id => canJumpRiver(id))).toEqual(bodies.jumpers);
    expect([...bodies.jumpers].sort()).toEqual([...riders].sort());
    expect(ids.filter(id => canJumpRiver(id, 93))).toEqual(["hog-rider"]);
    expect(riverJump).toEqual({ speed: 160 / 60, height: 4, landing: "hog_rider_landing" });
  });

  it.each(riders)("crosses open water from either bank with %s, including separation and peer prediction", card => {
    for (const team of ["blue", "red"] as const) {
      const { battle, unit } = cross(card, 94, team);
      let cursor: EventCursor | undefined, baseline: EventBaseline | undefined;
      let jumps = 0;
      for (let i = 0; i < 65; i++) {
        for (let j = 0; j < 4; j++) {
          const { x, y } = unit;
          const airborne = overWater(x, y);
          battle.step();
          if (airborne) {
            jumps++;
            expect(Math.hypot(unit.x - x, unit.y - y)).toBeCloseTo(riverJump.speed * STEP, 10);
            if (card !== "hog-rider") expect(unit.chargeDistance).toBeGreaterThan(3);
          }
        }
        const msg = { type: "state" as const, matchId: "jump", countdownMs: 0, state: snapshot(battle) };
        const wire: PeerStatePacket = JSON.parse(JSON.stringify(packPeerState(msg, cursor, true)));
        if (cursor) expect(wire.delta).toBeDefined();
        const received = wire.delta ? unpackPeerState(wire.message, wire.eventWindow, baseline, wire) : wire.message;
        expect(received.state.entities.find(e => e.id === unit.id)).toEqual(unit);
        cursor = battleEventCursor(msg, true);
        baseline = { matchId: msg.matchId, events: received.state.events, state: received.state };
        if (team === "blue" ? unit.y < 14 : unit.y > 18) break;
      }
      expect(jumps).toBeGreaterThanOrEqual(26);
      expect(jumps).toBeLessThanOrEqual(31);
      expect(team === "blue" ? unit.y < 14 : unit.y > 18).toBe(true);
    }
  });

  it.each(["prince", "dark-prince", "battle-ram"] as const)("keeps %s on its original bridge route in rules 93", card => {
    for (const v of card === "battle-ram" ? [93, 94] as const : [93] as const) {
      const { battle, unit } = cross(card, v);
      for (let i = 0; i < 350 && unit.y > 14; i++) {
        battle.step();
        expect(overWater(unit.x, unit.y)).toBe(false);
      }
      expect(unit.y).toBeLessThanOrEqual(14);
    }
  });

  it.each([[93, false], [94, false], [94, true]] as const)(
    "matches Hog lead and spell forecasts in rules %i with mid-jump retargeting %s", (version, redirected) => {
    const { battle, unit } = cross("hog-rider", version);
    Object.assign(unit, { x: 7, y: 17, deploy: 0, target: undefined });
    const target = battle.entities.find(e => e.team === "red" && e.kind === "tower" && e.lane === "left")!;
    battle.entities = [target, unit];
    target.active = false;
    unit.target = target.id;
    if (redirected) {
      // Commit toward the old target, then expose a different destination.
      advanceMovement(unit, { x: 10, y: 9 }, version);
      expect(unit.jumpGoal!.x).toBeGreaterThan(unit.x);
    }
    const lead = prepareMeleeIntercept("miner", "red", unit, battle.entities, () => true, [], version)!;
    const positions = createSpellApproachPaths(battle.entities, [], [], 62, version)!(unit)!;
    const guard = combatTraits({ card: "miner" }, version);
    const delay = deploymentTime("miner", version) + attackWindup(CARD_MAP.miner.interval, guard);
    const leads = Array.from({ length: 62 }, (_, n) => {
      const travel = (n + 1) * STEP - delay;
      return travel >= 0 ? lead(travel) : undefined;
    });
    expect(lead(54 * STEP - delay)).toEqual(leads[53]);
    if (redirected) expect(positions[10].x).toBeGreaterThan(unit.x);
    for (let i = 1; i <= 62; i++) {
      battle.step();
      expect(positions[i - 1].x).toBeCloseTo(unit.x, 9);
      expect(positions[i - 1].y).toBeCloseTo(unit.y, 9);
      if (i * STEP < delay) continue;
      const intercept = leads[i - 1]!;
      expect(intercept.x).toBeCloseTo(unit.x, 9);
      expect(intercept.y).toBeCloseTo(unit.y, 9);
    }
  });

  it("finishes opposing jumps before attacking and reconstructs both peer views and the replay", () => {
    const battle = new Battle({
      seed: 1, ai: false,
      deck: ["prince", "knight", "archers", "giant", "goblins", "musketeer", "arrows", "fireball"],
      enemyDeck: ["knight", "archers", "giant", "goblins", "musketeer", "arrows", "dark-prince", "fireball"],
    });
    expect(battle.play("blue", 3, 7, 20.5).ok).toBe(true);
    expect(battle.play("red", 0, 11, 11.5).ok).toBe(true);
    const riders = battle.entities.filter(e => e.kind === "troop");
    const airborne = new Set<number>();
    const jumps = [0, 0];
    const guests = (["blue", "red"] as const).map(team => ({
      team, cursor: undefined as EventCursor | undefined, baseline: undefined as EventBaseline | undefined,
    }));
    const frames: Entity[][] = [];
    for (let tick = 1; tick <= 240; tick++) {
      battle.step();
      for (const [index, rider] of riders.entries()) {
        if (rider.jumpGoal) {
          expect(rider.pendingAttack).toBeUndefined();
          if (!airborne.has(rider.id)) jumps[index]++;
          airborne.add(rider.id);
        } else airborne.delete(rider.id);
      }
      if (tick % 3) continue;
      const state = snapshot(battle);
      frames.push(structuredClone(state.entities));
      for (const guest of guests) {
        const msg = { type: "state" as const, matchId: "duel", countdownMs: 0, state: perspective(state, guest.team) };
        const wire: PeerStatePacket = JSON.parse(JSON.stringify(packPeerState(msg, guest.cursor, true)));
        if (guest.cursor) expect(wire.delta).toBeDefined();
        const received = wire.delta ? unpackPeerState(wire.message, wire.eventWindow, guest.baseline, wire) : wire.message;
        expect(received.state.entities).toEqual(msg.state.entities);
        guest.cursor = battleEventCursor(msg, true);
        guest.baseline = { matchId: msg.matchId, events: received.state.events, state: received.state };
      }
    }
    expect(jumps).toEqual([1, 1]);
    expect(riders[0].y).toBeLessThan(14);
    expect(riders[1].y).toBeGreaterThan(18);
    const replay = new Battle({ replay: battle.exportReplay() });
    for (const entities of frames) {
      for (let i = 0; i < 3; i++) replay.step();
      expect(replay.entities).toEqual(entities);
    }
  });

  it("keeps ground speed on planks and applies status rates once to a leap", () => {
    const { unit } = cross("prince", 94);
    Object.assign(unit, { x: 4, y: 16, chargeDistance: 4 });
    advanceMovement(unit, { x: 4, y: 8 });
    expect(unit.y).toBeCloseTo(16 - unit.speed * 2 * STEP, 10);
    Object.assign(unit, { x: 8, y: 16, rage: { remaining: 2 } });
    advanceMovement(unit, { x: 8, y: 8 });
    expect(unit.y).toBeCloseTo(16 - riverJump.speed * rageForRules().speedMultiplier * STEP, 10);
    const oldHog = cross("hog-rider", 93).unit;
    Object.assign(oldHog, { x: 8, y: 16 });
    advanceMovement(oldHog, { x: 8, y: 8 }, 93);
    expect(oldHog.y).toBeCloseTo(16 - oldHog.speed * STEP, 10);
  });

  it("keeps both halves of a Clone split on the same crossing", () => {
    const { unit } = cross("dark-prince", 94);
    Object.assign(unit, { x: 8, y: 16.2 });
    expect(cloneParentY(unit, 94)).toBeLessThan(unit.y);
    expect(clonePosition(unit, unit, 94).y).toBeGreaterThan(unit.y);
    expect(cloneParentY(unit, 93)).toBe(17.2);
    expect(clonePosition(unit, unit, 93).y).toBe(17.2);
  });
});
