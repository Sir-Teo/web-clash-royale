import { logSpellProjectile, rollingLog } from "../src/game/log-roll";
import { cardDetails } from "../src/ui/card-details";
import { projectileDamagePackets } from "../src/game/projectile-impacts";
import { sendPeerCommand } from "./helpers/peer-command";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as T from "three";
import { Battle, STEP } from "../src/game/engine";
import { CARD_MAP, STARTER_DECK, cardsForRules } from "../src/game/cards";
import rules from "../src/game/log-data.json";
import effects from "../src/render/destruction-data.json";
import audio from "../src/game/combat-audio-data.json";
import { impactEffect } from "../src/render/destruction";
import {
  makeProjectile,
  projectileArt,
  updateProjectile,
} from "../src/render/projectiles";
import { EffectLibrary } from "../src/render/effects";
import { makeMaterial } from "../src/render/sprites";
import {
  applySnapshot,
  perspective,
  snapshot,
} from "../src/network/perspective";
import { PeerMatch } from "../src/network/peer-match";
import type { ServerMessage } from "../src/network/protocol";

const hash = (path: string) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
const deck = ["log", ...STARTER_DECK.filter((card) => card !== "arrows")];
function battle() {
  const match = new Battle({ seed: 4, ai: false, deck });
  for (const tower of match.entities) tower.active = false;
  match.players.blue.hand[0] = "log";
  match.players.blue.elixir = 10;
  return match;
}

describe("native Log spell", () => {
  it("keeps projectile shadows above the native terrain throughout their flights", () => {
    const art = new EffectLibrary();
    const data = JSON.parse(readFileSync("public/assets/effects/effects.json", "utf8"));
    const textures = data.textures.map(() => new T.Texture());
    art.asset = {
      data, textures, materials: textures.map(makeMaterial),
      geometry: new Map(), scale: 1 / 30,
    };
    const match = battle();
    match.play("blue", 0, 4, 22);
    const p = match.projectiles[0];
    const camera = new T.Camera();
    for (const style of ["rocket", "log-launch", "goblin-barrel", "princess",
      "bowler", "executioner", "mortar", "bomb-tower", "x-bow"]) {
      p.style = style;
      const visual = makeProjectile(p, art);
      expect(visual.isShadow?.some(Boolean), style).toBe(true);
      for (const fraction of [0, 0.25, 0.5, 0.9]) {
        p.remaining = p.duration * (1 - fraction);
        updateProjectile(visual, p, art, camera);
        visual.object.updateMatrixWorld(true);
        for (const [i, sprite] of visual.sprites.entries()) {
          if (!visual.isShadow?.[i]) continue;
          const height = sprite.mesh.getWorldPosition(new T.Vector3()).y;
          expect(height, `${style} at ${fraction}`).toBeGreaterThan(0.16);
          expect(height).toBeLessThan(0.24);
        }
      }
    }
    art.destroy();
  });

  it("rolls sideways across its path for both teams", () => {
    const art = new EffectLibrary();
    const data = JSON.parse(
      readFileSync("public/assets/effects/effects.json", "utf8"),
    );
    const textures = data.textures.map(() => new T.Texture());
    art.asset = {
      data,
      textures,
      materials: textures.map(makeMaterial),
      geometry: new Map(),
      scale: 1 / 30,
    };
    const match = battle();
    match.play("blue", 0, 4, 22);
    for (let i = 0; i < 15; i++) match.step();
    const projectile = match.projectiles[0];
    expect(projectile.style).toBe("log");
    const camera = new T.Camera();
    for (const team of ["blue", "red"] as const) {
      projectile.team = team;
      const visual = makeProjectile(projectile, art);
      for (const elapsed of [0, 0.2, 0.4]) {
        projectile.elapsed = elapsed;
        updateProjectile(visual, projectile, art, camera);
        const axis = new T.Vector3(0, 1, 0)
          .applyQuaternion(visual.sprites[0].mesh.quaternion)
          .applyQuaternion(camera.quaternion.clone().invert());
        expect(Math.abs(axis.x)).toBeCloseTo(1);
        expect(axis.y).toBeCloseTo(0);
      }
    }
    art.destroy();
  });

  it.each([
    [84, 509, 204, 11.1, 1],
    [85, 268, 35, 10.1, 0.7],
  ])("keeps rules %i flight, tower hits and inspection in sync", (version, damage, tower, range, push) => {
    const shot = logSpellProjectile("red", { x: 4, y: 6 }, version);
    const roll = rollingLog(shot);
    expect(roll.ty).toBeCloseTo(9 + range);
    expect(roll.knockback).toBe(push);
    expect(roll.damage).toBe(damage);
    const target = battle().entities.find(e => e.team === "blue" && !e.king)!;
    Object.assign(target, { x: 4, y: 12 });
    for (const p of [shot, roll])
      expect(projectileDamagePackets(target, [p])[0].damage).toBe(tower);
    const stats = Object.fromEntries(cardDetails("log", version).stats.map(s => [s.label, s.value]));
    expect(stats).toMatchObject({
      "Damage": String(damage),
      "Crown Tower damage": String(tower),
      "Rolling range": range + " tiles",
      "Knockback": push === 1 ? "1 tile" : "0.7 tiles",
    });
  });

  it.each(["red", "blue"] as const)("cuts the last tile from %s rolls in rules 85", team => {
    const match = battle();
    const target = match.entities.find(e => e.team !== team && !e.king)!;
    const point = { x: 4, y: team === "red" ? 6 : 26 };
    const distance = 3 + 10.1 + 1.95 + target.radius + 0.1;
    Object.assign(target, { x: 4, y: point.y + (team === "red" ? distance : -distance) });
    const forecast = (v: number) => projectileDamagePackets(target, [logSpellProjectile(team, point, v)]);
    expect(forecast(84)).toHaveLength(1);
    expect(forecast(85)).toHaveLength(0);
    const health = target.hp;
    match.players[team].hand[0] = "log";
    match.players[team].elixir = 10;
    expect(match.play(team, 0, point.x, point.y).ok).toBe(true);
    for (let i = 0; i < 130; i++) match.step();
    expect(target.hp).toBe(health);
    expect(match.projectiles).toHaveLength(0);
  });

  it.each([84, 85])("keeps moving paths and exact lane edges under rules %i", version => {
    const shot = logSpellProjectile("red", { x: 4, y: 6 }, version);
    const target = battle().entities.find(e => e.team === "blue" && !e.king)!;
    // Exact lateral tangency misses. A moving body just inside the edge hits.
    Object.assign(target, { x: 5, y: 9, radius: 0.4 });
    const path = Array.from({ length: 20 }, () => ({ x: 5 - 1e-10, y: 9 }));
    for (const [projectile, step] of [[shot, 16], [rollingLog(shot), 1]] as const) {
      expect(projectileDamagePackets(target, [projectile])).toHaveLength(0);
      expect(projectileDamagePackets(target, [projectile], undefined, path)[0].step).toBe(step);
    }
  });

  it("pins both projectile stages, portrait, sounds and authored effects", () => {
    const manifest = JSON.parse(
      readFileSync("reference/client/log-manifest.json", "utf8"),
    );
    for (const input of manifest.inputs)
      expect(hash(input.path)).toBe(input.sha256);
    expect(hash(manifest.output.path)).toBe(manifest.output.sha256);
    expect(rules).toMatchObject({
      cost: 2,
      rarity: "Legendary",
      launchSpeed: 6,
      launchMinimumDistance: 3,
      rollingRange: 11.1,
      collisionRadius: 1.95,
      collisionHalfWidth: 0.6,
      sourceDamage: 240,
      crownTowerDamageFraction: 0.4,
      knockback: 1,
      hitsGround: true,
      hitsAir: false,
    });
    expect(cardsForRules(84).log.damage).toBe(509);
    expect(CARD_MAP.log).toMatchObject({
      kind: "spell",
      rarity: "Legendary",
      cost: 2,
      damage: 268,
    });
    const cards = JSON.parse(
      readFileSync("public/assets/ui/cards/cards.json", "utf8"),
    );
    expect(cards.portraits.log).toMatchObject({ row: "Log" });
    const clips = JSON.parse(
      readFileSync("public/assets/effects/effects.json", "utf8"),
    ).clips;
    expect(clips.log_projectile.frames).toHaveLength(60);
    expect(clips.log_roll_projectile.frames).toHaveLength(408);
    expect(clips.log_roll_projectile_red.frames).toHaveLength(408);
    expect(projectileArt({ style: "log", team: "red" } as any)).toBe(
      "log_roll_projectile_red",
    );
    expect(audio.profiles.log.launch.sources).toContain("log_emitter");
    expect(audio.profiles.log["impact-special"].sources).toContain("log_die");
    expect(impactEffect("log")).toBe("log");
    expect(impactEffect("log-die")).toBe("log-die");
    expect(effects.trails.log.source).toBe("log_emitter");
  });

  it("launches then rolls once through ground enemies with knockback and reduced tower damage", () => {
    const match = battle();
    const tower = match.entities.find(
      (e) => e.team === "red" && e.kind === "tower" && e.lane === "left",
    )!;
    match.players.red.hand[0] = "knight";
    match.players.red.elixir = 10;
    expect(match.play("red", 0, 4, 10).ok).toBe(true);
    const knight = match.entities.find(
      (e) => e.card === "knight" && e.team === "red",
    )!;
    knight.deploy = 0;
    knight.active = false;
    knight.y = 12;
    match.players.red.hand[0] = "minions";
    match.players.red.elixir = 10;
    expect(match.play("red", 0, 4, 10).ok).toBe(true);
    const minion = match.entities.find(
      (e) => e.card === "minions" && e.team === "red",
    )!;
    minion.deploy = 0;
    minion.active = false;
    minion.x = 4;
    minion.y = 12;
    expect(match.canPlace("blue", "log", 4, 10).ok).toBe(false);
    const towerHp = tower.hp;
    expect(match.play("blue", 0, 4, 22).ok).toBe(true);
    expect(match.projectiles[0].style).toBe("log-launch");
    expect(match.projectiles[0].duration).toBeCloseTo(0.5);
    for (let i = 0; i < 15; i++) match.step();
    expect(match.projectiles[0]).toMatchObject({
      style: "log",
      speed: rules.rollingSpeed,
      knockback: 0.7,
      towerDamage: 35,
    });
    expect(knight.hp).toBe(knight.maxHp);
    for (let i = 0; i < 110; i++) match.step();
    expect(match.projectiles).toHaveLength(0);
    expect(knight.hp).toBe(knight.maxHp - CARD_MAP.log.damage);
    expect(knight.y).toBeLessThan(12);
    expect(minion.hp).toBe(minion.maxHp);
    expect(tower.hp).toBeCloseTo(towerHp - 35);
    expect(match.events.some((event) => event.effect === "log-die")).toBe(true);
  });

  it("keeps its rolling collision history in guest snapshots and replays", () => {
    const match = battle();
    expect(match.play("blue", 0, 4, 22).ok).toBe(true);
    for (let i = 0; i < 30; i++) match.step();
    const host = snapshot(match);
    const guest = perspective(host, "red");
    expect(guest.projectiles?.[0]).toMatchObject({
      style: "log",
      team: "red",
      x: 14,
    });
    const replica = battle();
    applySnapshot(replica, host, "red");
    expect(replica.projectiles).toEqual(guest.projectiles);
    const replay = new Battle({ replay: match.exportReplay() });
    while (replay.tick < match.tick) replay.step();
    expect(replay.projectiles[0]).toMatchObject({
      style: "log",
      x: 4,
      rollHits: [],
    });
  });

  it("rolls toward the blue tower for red without hitting off-lane or hidden targets", () => {
    const match = battle();
    match.players.red.hand[0] = "log";
    match.players.red.elixir = 10;
    const blueTower = match.entities.find(
      (e) => e.team === "blue" && e.kind === "tower" && e.lane === "right",
    )!;
    match.players.blue.hand[0] = "knight";
    expect(match.play("blue", 0, 14, 22).ok).toBe(true);
    const knight = match.entities.find(
      (e) => e.team === "blue" && e.card === "knight",
    )!;
    knight.deploy = 0;
    knight.active = false;
    knight.x = 16;
    match.players.blue.hand[0] = "tesla";
    match.players.blue.elixir = 10;
    expect(match.play("blue", 0, 14, 21).ok).toBe(true);
    const tesla = match.entities.find(
      (e) => e.team === "blue" && e.card === "tesla",
    )!;
    tesla.deploy = 0;
    tesla.active = false;
    tesla.lifetime = undefined;
    expect(tesla.burrow?.phase).toBe("hidden");
    const hp = blueTower.hp;
    expect(match.play("red", 0, 14, 10).ok).toBe(true);
    for (let i = 0; i < 120; i++) match.step();
    expect(knight.hp).toBe(knight.maxHp);
    expect(tesla.hp).toBe(tesla.maxHp);
    expect(blueTower.hp).toBeCloseTo(hp - 35);
  });

  it("accepts a Log cast through direct browser peer commands", () => {
    const seed = Array.from({ length: 100 }, (_, i) => i + 1).find((value) =>
      new Battle({ seed: value, ai: false, deck }).players.blue.hand.includes(
        "log",
      ),
    )!;
    const messages: { team: "blue" | "red"; message: ServerMessage }[] = [];
    const host = new PeerMatch(
      "1234567890abcdef12345678",
      "classic",
      { name: "Blue", deck },
      seed,
      (team, message) =>
        messages.push({ team, message: structuredClone(message) }),
    );
    expect(host.join({ name: "Red", deck })).toBe(true);
    sendPeerCommand(host, "blue", { type: "ready", ready: true });
    sendPeerCommand(host, "red", { type: "ready", ready: true });
    for (let i = 0; i < 180; i++) host.advance(STEP);
    host.battle!.players.blue.elixir = 10;
    sendPeerCommand(host, "blue", { type: "play", seq: 1, card: "log", x: 4, y: 22 });
    expect(
      messages.findLast(
        ({ team, message }) => team === "blue" && message.type === "ack",
      )?.message,
    ).toMatchObject({ ok: true });
    expect(host.battle!.projectiles[0].style).toBe("log-launch");
    for (let i = 0; i < 15; i++) host.advance(STEP);
    expect(host.battle!.projectiles[0].style).toBe("log");
  });
});
