import { sendPeerCommand } from "./helpers/peer-command";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Battle, STEP, type Team } from "../src/game/engine";
import { CARD_MAP, cardsForRules, STARTER_DECK, type CardId } from "../src/game/cards";
import rules from "../src/game/clone-data.json";
import colors from "../src/render/clone-filter-data.json";
import audio from "../src/game/combat-audio-data.json";
import effects from "../src/render/destruction-data.json";
import { cloneFilterPose } from "../src/render/clone-filter";
import { impactEffect } from "../src/render/destruction";
import {
  applySnapshot,
  perspective,
  snapshot,
} from "../src/network/perspective";
import { PeerMatch } from "../src/network/peer-match";
import type { ServerMessage } from "../src/network/protocol";

const hash = (path: string) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
const deck = ["clone", ...STARTER_DECK.filter((id) => id !== "arrows")];
function battle() {
  const match = new Battle({ seed: 12, ai: false, deck });
  for (const tower of match.entities) tower.active = false;
  match.players.blue.hand[0] = "clone";
  match.players.blue.elixir = 10;
  return match;
}
function troop(
  match: Battle,
  card: "knight" | "minions" | "cannon",
  team: "blue" | "red",
  x: number,
  y: number,
) {
  match.players[team].hand[0] = card;
  match.players[team].elixir = 10;
  expect(match.play(team, 0, x, team === "blue" ? 22 : 10).ok).toBe(true);
  const created = match.entities.filter(
    (e) => e.card === card && e.team === team,
  );
  for (const entity of created) {
    entity.x = x;
    entity.y = y;
    entity.deploy = 0;
    entity.active = false;
  }
  return created;
}

function recordedBattle(
  seed: number,
  deck: CardId[] = ["guards", "clone", "witch", "lava-hound", "golem", "night-witch", "battle-ram", "knight"],
  enemyDeck: CardId[] = ["fireball", "zap", "arrows", "rocket", "giant", "knight", "musketeer", "archers"],
) {
  const match = new Battle({
    seed,
    ai: false,
    deck,
    enemyDeck,
  });
  return {
    match,
    play(team: Team, card: CardId, x: number, y: number) {
      expect(match.play(team, match.players[team].hand.indexOf(card), x, y).ok).toBe(true);
    },
  };
}
function advance(match: Battle, tick: number) {
  for (let i = match.tick; i < tick; i++) match.step();
  expect(match.tick).toBe(tick);
}

describe("native Clone spell", () => {
  it("pins archived area, buff, portrait, hologram frames and sound", () => {
    for (const path of [
      "reference/client/clone-manifest.json",
      "reference/client/clone-filter-manifest.json",
    ]) {
      const manifest = JSON.parse(readFileSync(path, "utf8"));
      for (const input of manifest.inputs)
        expect(hash(input.path)).toBe(input.sha256);
      expect(hash(manifest.output.path)).toBe(manifest.output.sha256);
    }
    expect(rules).toMatchObject({
      cost: 3,
      rarity: "Epic",
      radius: 3,
      duration: 1,
      buffDuration: 0.8,
      target: "own-troops",
      hitsGround: true,
      hitsAir: true,
      ignoresBuildings: true,
    });
    expect(CARD_MAP.clone).toMatchObject({
      kind: "spell",
      cost: 3,
      radius: 3,
      damage: 0,
    });
    const cards = JSON.parse(
      readFileSync("public/assets/ui/cards/cards.json", "utf8"),
    );
    expect(cards.portraits.clone.row).toBe("Clone");
    const clips = JSON.parse(
      readFileSync("public/assets/effects/effects.json", "utf8"),
    ).clips;
    expect(clips.clone_effect_ground.frames).toHaveLength(181);
    expect(clips.spell_clone_radius_blue.frames).toHaveLength(120);
    expect(clips.spell_clone_radius_red.frames).toHaveLength(120);
    expect(colors.deploy).toHaveLength(41);
    expect(colors.character).toHaveLength(60);
    expect(cloneFilterPose(0)).toMatchObject({ phase: "deploy", frame: 0 });
    expect(cloneFilterPose(1)).toMatchObject({ phase: "character" });
    expect(impactEffect("clone")).toBe("clone");
    expect(effects.impacts.clone.components).toHaveLength(1);
    expect(audio.profiles.clone.cast.sources).toContain("spell_clone_ground");
  });

  it("duplicates friendly ground and air troops once, with one hitpoint, ignoring enemies and buildings", () => {
    const match = battle();
    const knight = troop(match, "knight", "blue", 4, 22)[0];
    const minions = troop(match, "minions", "blue", 6, 22);
    troop(match, "cannon", "blue", 5, 22);
    troop(match, "knight", "red", 5, 22);
    match.players.blue.hand[0] = "clone";
    match.players.blue.elixir = 10;
    expect(match.play("blue", 0, 5, 22).ok).toBe(true);
    match.step();
    const copies = match.entities.filter((e) => e.clone);
    expect(copies).toHaveLength(1 + minions.length);
    expect(
      copies.every((e) => e.team === "blue" && e.hp === 1 && e.maxHp === 1),
    ).toBe(true);
    expect(copies.find((e) => e.card === "knight")?.damage).toBe(knight.damage);
    expect(copies.some((e) => e.card === "cannon")).toBe(false);
    for (let i = 0; i < 20; i++) match.step();
    expect(match.entities.filter((e) => e.clone)).toHaveLength(copies.length);
    expect(match.areas[0].struck).toHaveLength(copies.length);
  });

  it("copies a late entrant only once and preserves clone flags for guest snapshots", () => {
    const match = battle();
    troop(match, "knight", "blue", 4, 22);
    match.players.blue.hand[0] = "clone";
    match.players.blue.elixir = 10;
    expect(match.play("blue", 0, 4, 22).ok).toBe(true);
    match.step();
    expect(match.entities.filter((e) => e.clone)).toHaveLength(1);
    troop(match, "minions", "blue", 5, 22);
    match.step();
    expect(match.entities.filter((e) => e.clone)).toHaveLength(4);
    const host = snapshot(match);
    const guest = perspective(host, "red");
    expect(guest.entities.filter((e) => e.clone)).toHaveLength(4);
    expect(guest.areas[0]).toMatchObject({ card: "clone", team: "red" });
    const replica = battle();
    applySnapshot(replica, host, "red");
    expect(replica.entities.filter((e) => e.clone)).toEqual(
      guest.entities.filter((e) => e.clone),
    );
    for (let i = 0; i < 32; i++) match.step();
    expect(match.areas).toHaveLength(0);
  });

  it("copies intact Guards' shields with one hitpoint and absorbs an entire Zap packet", () => {
    const { match, play } = recordedBattle(57);
    play("blue", "guards", 4, 30);
    advance(match, 86);
    play("blue", "clone", 4, 27);
    advance(match, 87);
    const copies = match.entities.filter((e) => e.clone);
    expect(copies).toHaveLength(3);
    for (const copy of copies)
      expect(copy).toMatchObject({ card: "guards", hp: 1, shield: 1, maxShield: 1 });
    expect(perspective(snapshot(match), "red").entities.filter((e) => e.clone)
      .map((e) => ({ team: e.team, shield: e.shield })))
      .toEqual(Array(3).fill({ team: "red", shield: 1 }));

    play("red", "zap", 4, 27);
    advance(match, 92);
    expect(match.entities.filter((e) => e.clone).map((e) => [e.hp, e.shield]))
      .toEqual([[1, 0], [1, 0], [1, 0]]);
    const earlier = new Battle({ replay: { ...match.exportReplay(), version: 60 } });
    advance(earlier, 92);
    expect(earlier.entities.some((e) => e.clone)).toBe(false);

    play("red", "arrows", 4, 26);
    advance(match, 148);
    expect(match.entities.some((e) => e.clone)).toBe(false);
    const replay = new Battle({ replay: match.exportReplay() });
    advance(replay, 148);
    expect(snapshot(replay)).toEqual(snapshot(match));
    expect(replay.audioEvents).toEqual(match.audioEvents);
  });

  it("does not restore shields that Fireball already broke on the original Guards", () => {
    const { match, play } = recordedBattle(45);
    play("blue", "guards", 4, 30);
    play("red", "fireball", 4, 28);
    advance(match, 86);
    expect(match.entities.filter((e) => e.card === "guards").map((e) => e.shield))
      .toEqual([0, 0, 0]);
    play("blue", "clone", 4, 26);
    advance(match, 87);
    expect(match.entities.filter((e) => e.clone).map((e) => [e.hp, e.shield, e.maxShield]))
      .toEqual([[1, 0, 0], [1, 0, 0], [1, 0, 0]]);
  });

  it.each([
    { when: "charging", tick: 466, field: "dashCharge", oldTravel: [506] },
    { when: "dashing", tick: 482, field: "dash", oldTravel: [] },
    { when: "recovering", tick: 485, field: "dashReentry", oldTravel: [] },
  ] as const)("starts a fresh Bandit when cloning an original that is $when", ({ tick, field, oldTravel }) => {
    const deck: CardId[] = ["bandit", "clone", "knight", "goblins", "giant", "golem", "musketeer", "archers"];
    const { match, play } = recordedBattle(52, deck, deck);
    advance(match, 420);
    play("blue", "bandit", 4, 18);
    play("red", "giant", 4, 12);
    advance(match, tick);
    const original = match.entities.find((e) => e.card === "bandit")!;
    expect(original[field]).toBeDefined();
    play("blue", "clone", original.x, original.y);
    advance(match, tick + 1);
    const copy = match.entities.find((e) => e.card === "bandit" && e.clone)!;
    expect(copy).toMatchObject({ hp: 1, deploy: rules.buffDuration, target: null });
    expect(copy.dashCharge).toBeUndefined();
    expect(copy.dash).toBeUndefined();
    expect(copy.dashReentry).toBeUndefined();
    expect(copy.dashCooldown).toBeUndefined();

    const saved = structuredClone(snapshot(match));
    const guest = new Battle({ seed: 52, ai: false, deck });
    applySnapshot(guest, saved, "red");
    const rotated = perspective(saved, "red");
    expect(guest.entities.find((e) => e.id === original.id)?.[field])
      .toEqual(rotated.entities.find((e) => e.id === original.id)?.[field]);
    expect(guest.entities.find((e) => e.id === copy.id)?.[field]).toBeUndefined();

    const dashTicks = (battle: Battle, actor: number, phase: "dash-start" | "dash-travel" | "dash-end") =>
      battle.audioEvents.filter((e) => e.actor === actor && e.phase === phase)
        .map((e) => Math.round(e.time / STEP));
    advance(match, 528);
    expect(dashTicks(match, original.id, "dash-start")).toEqual([452]);
    expect(dashTicks(match, original.id, "dash-travel")).toEqual([474]);
    expect(dashTicks(match, original.id, "dash-end")).toEqual([485]);
    expect(dashTicks(match, copy.id, "dash-start")).toEqual(tick === 466 ? [494] : []);
    expect(dashTicks(match, copy.id, "dash-travel")).toEqual(tick === 466 ? [516] : []);
    expect(dashTicks(match, copy.id, "dash-end")).toEqual(tick === 466 ? [522] : []);

    // Rules 64 reached dash recovery four ticks later. Cast at the
    // corresponding position and phase in the original recording.
    const oldTick = field === "dashReentry" ? 489 : tick;
    const record = match.exportReplay();
    const historical = new Battle({ replay: { ...record, version: 64,
      actions: record.actions.map(a => a.card === "clone" ? { ...a, tick: oldTick } : a),
    } });
    advance(historical, oldTick + 1);
    expect(historical.entities.find((e) => e.clone)?.[field]).toBeDefined();
    advance(historical, 528);
    expect(dashTicks(historical, original.id, "dash-travel")).toEqual([480]);
    expect(dashTicks(historical, copy.id, "dash-travel")).toEqual(oldTravel);
    expect(dashTicks(historical, copy.id, "dash-end")).toEqual(oldTick < 489 ? [512] : []);
    const replay = new Battle({ replay: match.exportReplay() });
    advance(replay, 528);
    expect(snapshot(replay)).toEqual(snapshot(match));
    expect(replay.audioEvents).toEqual(match.audioEvents);
  });

  it("gives a cloned Lava Hound's death-spawned Pups one hitpoint and keeps older recordings", () => {
    const { match, play } = recordedBattle(38);
    advance(match, 172);
    play("blue", "lava-hound", 4, 30);
    advance(match, 423);
    play("blue", "clone", 4, 24.5);
    advance(match, 424);
    play("red", "arrows", 4, 23);
    advance(match, 460);
    const pups = (battle: Battle) => battle.entities.filter((e) => e.card === "lava-pup");
    expect(pups(match)).toHaveLength(6);
    for (const pup of pups(match))
      expect(pup).toMatchObject({ clone: true, hp: 1, maxHp: 1 });
    expect(match.entities.some((e) => e.card === "lava-hound" && !e.clone)).toBe(true);

    const replay = new Battle({ replay: match.exportReplay() });
    const earlier = new Battle({ replay: { ...match.exportReplay(), version: 60 } });
    advance(replay, 460);
    advance(earlier, 473);
    expect(snapshot(replay)).toEqual(snapshot(match));
    expect(pups(earlier)).toHaveLength(6);
    expect(pups(earlier).every((e) => !e.clone && e.hp === cardsForRules(60)["lava-pup"].hp))
      .toBe(true);
  });

  it("gives summoned Bats one hitpoint even after a Night Witch's Clone area has expired", () => {
    const { match, play } = recordedBattle(36);
    play("blue", "night-witch", 4, 30);
    advance(match, 171);
    play("blue", "clone", 4.7, 26.4);
    advance(match, 232);
    expect(match.areas).toHaveLength(0);
    const copy = match.entities.find((e) => e.card === "night-witch" && e.clone)!;
    const present = new Set(match.entities.map((e) => e.id));
    advance(match, 233);
    expect(match.audioEvents).toContainEqual(
      expect.objectContaining({ phase: "summon", actor: copy.id, time: match.time }),
    );
    const born = match.entities.filter((e) => !present.has(e.id));
    expect(born).toHaveLength(2);
    for (const bat of born)
      expect(bat).toMatchObject({ card: "bats", clone: true, hp: 1, maxHp: 1 });
    expect(match.entities.some((e) => e.card === "bats" && !e.clone && e.hp === CARD_MAP.bats.hp))
      .toBe(true);
  });

  it("makes a Sparky copy load a fresh shot without spending the original's charge", () => {
    const { match, play } = recordedBattle(
      2,
      ["sparky", "inferno-dragon", "clone", "guards", "giant", "golem", "night-witch", "knight"],
      ["giant", "golem", "zap", "arrows", "fireball", "rocket", "musketeer", "archers"],
    );
    advance(match, 85);
    play("blue", "sparky", 4, 28);
    advance(match, 339);
    const original = match.entities.find((e) => e.card === "sparky")!;
    expect(original.sparkyCharge).toBe(3);
    play("blue", "clone", 4, 25);
    play("red", "giant", 4, 14);
    advance(match, 340);
    const copy = match.entities.find((e) => e.card === "sparky" && e.clone)!;
    expect(original.sparkyCharge).toBe(3);
    expect(copy).toMatchObject({
      sparkyCharge: 0,
      cooldown: 3 + rules.buffDuration,
      deploy: rules.buffDuration,
    });

    advance(match, 515);
    const earlier = new Battle({ replay: { ...match.exportReplay(), version: 61 } });
    advance(earlier, 515);
    const firstLaunch = (b: Battle, actor: number) =>
      b.audioEvents.find((e) => e.phase === "launch" && e.actor === actor)?.time;
    expect(firstLaunch(match, original.id)).toBeCloseTo(465 * STEP, 8);
    expect(firstLaunch(earlier, original.id)).toBeCloseTo(460 * STEP, 8);
    expect(firstLaunch(earlier, copy.id)).toBeCloseTo(474 * STEP, 8);
    expect(firstLaunch(match, copy.id)).toBeCloseTo(484 * STEP, 8);
  });

  it("starts a fresh Inferno beam on the same target without resetting the original's ramp", () => {
    const { match, play } = recordedBattle(
      48,
      ["clone", "inferno-dragon", "sparky", "guards", "giant", "golem", "night-witch", "knight"],
      ["giant", "golem", "cannon", "x-bow", "tesla", "elixir-collector", "tombstone", "archers"],
    );
    advance(match, 255);
    play("red", "golem", 4, 14);
    play("blue", "inferno-dragon", 4, 24);
    advance(match, 525);
    const original = match.entities.find((e) => e.card === "inferno-dragon")!;
    const target = match.entities.find((e) => e.card === "golem")!;
    expect(original.inferno).toMatchObject({ target: target.id, stage: 2 });
    play("blue", "clone", 4, 20.5);
    advance(match, 526);
    const copy = match.entities.find((e) => e.card === "inferno-dragon" && e.clone)!;
    expect(copy.inferno).toBeUndefined();
    expect(original.inferno?.stage).toBe(2);
    advance(match, 568);
    expect(copy.inferno).toMatchObject({ target: target.id, stage: 0 });
    expect(original.inferno?.stage).toBe(2);

    const earlier = new Battle({ replay: { ...match.exportReplay(), version: 61 } });
    advance(earlier, 568);
    // Different lock ranges can change the sequence of event and entity IDs.
    const oldCopy = earlier.entities.find(e => e.card === "inferno-dragon" && e.clone)!;
    expect(oldCopy.inferno).toMatchObject({ target: target.id, stage: 2 });
    const copyDamage = (b: Battle, actor: number) => {
      const impact = b.audioEvents.find((e) => e.actor === actor && e.phase === "impact");
      return b.events.find((e) =>
        e.time === impact?.time && e.type === "hit" && e.card === "inferno-dragon"
      )?.value;
    };
    expect(copyDamage(match, copy.id)).toBe(35);
    expect(copyDamage(earlier, oldCopy.id)).toBe(424);
    const replay = new Battle({ replay: match.exportReplay() });
    advance(replay, 568);
    expect(snapshot(replay)).toEqual(snapshot(match));
    expect(replay.audioEvents).toEqual(match.audioEvents);
  });

  it("accepts the Clone command in a direct peer match", () => {
    const seed = Array.from({ length: 300 }, (_, i) => i + 1).find((value) => {
      const hand = new Battle({ seed: value, ai: false, deck }).players.blue
        .hand;
      return hand.includes("clone") && hand.includes("goblins");
    })!;
    const messages: { team: "blue" | "red"; message: ServerMessage }[] = [];
    const peer = new PeerMatch(
      "1234567890abcdef12345678",
      "classic",
      { name: "Blue", deck },
      seed,
      (team, message) =>
        messages.push({ team, message: structuredClone(message) }),
    );
    expect(peer.join({ name: "Red", deck })).toBe(true);
    sendPeerCommand(peer, "blue", { type: "ready", ready: true });
    sendPeerCommand(peer, "red", { type: "ready", ready: true });
    for (let i = 0; i < 180; i++) peer.advance(STEP);
    sendPeerCommand(peer, "blue", {
      type: "play",
      seq: 1,
      card: "goblins",
      x: 4,
      y: 22,
    });
    sendPeerCommand(peer, "blue", {
      type: "play",
      seq: 2,
      card: "clone",
      x: 4,
      y: 22,
    });
    for (let i = 0; i < 2; i++) peer.advance(STEP);
    const acks = messages.filter(
      ({ team, message }) => team === "blue" && message.type === "ack",
    );
    expect(acks.slice(-2).map(({ message }) => (message as any).ok)).toEqual([
      true,
      true,
    ]);
    expect(peer.battle!.entities.filter((e) => e.clone)).toHaveLength(4);
    const latest = messages.findLast(
      ({ team, message }) => team === "red" && message.type === "state",
    )?.message as Extract<ServerMessage, { type: "state" }>;
    expect(
      perspective(latest.state, "red").entities.filter((e) => e.clone),
    ).toHaveLength(4);
  });
});
