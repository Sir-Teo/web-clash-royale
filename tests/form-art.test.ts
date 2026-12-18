import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { Battle, type Entity } from "../src/game/engine";
import { evo, isEvolution } from "../src/game/evolutions";
import { MatchArt } from "../src/render/match-art";
import {
  SpriteLibrary,
  type SpriteId,
  type SpriteAsset,
  type SpriteData,
} from "../src/render/sprites";
import catalog from "../reference/client/apk-form-units.json";
import units from "../src/render/apk-form-units.json";
import { stageCard } from "./fixtures/hand";

const hash = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

it("loads each evolved squad on demand and preserves ordinary bodies and shield transitions", () => {
  expect(units).toEqual(Object.keys(catalog));
  expect(units).toHaveLength(35);
  const base = new Battle({ ai: false });
  expect(
    [...MatchArt.forBattle(base, "roster").sprites].some((id) =>
      id.startsWith("evo-"),
    ),
  ).toBe(false);
  const assets = new Map<SpriteId, SpriteAsset>();
  const source = (body: Entity) =>
    SpriteLibrary.prototype.sourceFor.call({ assets } as SpriteLibrary, body);
  for (const name of units) assets.set(name as SpriteId, {} as SpriteAsset);
  for (const name of units.filter((n) => !n.endsWith("-shield"))) {
    const evolution = name.slice(4);
    if (!isEvolution(evolution)) throw Error(name);
    const b = new Battle({ ai: false, evolution, seed: 17 });
    b.players.blue.elixir = 10;
    b.players.blue.evolutionCharge = evo.cycles[evolution];
    expect(
      b.play("blue", stageCard(b, "blue", evolution), 4, 22).ok,
      name,
    ).toBe(true);
    const [unit, ...others] = b.entities.filter((e) => e.evolved);
    const art = new MatchArt(b.rulesVersion);
    expect(art.includeEvolution(evolution), name).toBe(true);
    expect(art.sprites.has(source(unit))).toBe(true);
    expect(source({ ...unit, evolved: undefined })).not.toBe(name);
    if (evolution === "wizard" || evolution === "skeleton-army") {
      expect(source(unit)).toBe(name + "-shield");
      unit.shield = 0;
    }
    expect(source(unit)).toBe(name);
    if (evolution === "skeleton-army")
      for (const follower of others) {
        expect(source(follower)).toBe("skeletons");
        expect(source({ ...follower, leader: undefined })).toBe("skeletons");
      }
  }
});

it("preserves team tracks, geometry and source hashes for the optional Evolution files", () => {
  for (const [name, record] of Object.entries(catalog)) {
    const path = "public/assets/animations/" + name;
    const bytes = readFileSync(path + ".json");
    expect(hash(bytes)).toBe(record.data);
    expect(hash(readFileSync(path + "-0.webp"))).toBe(record.atlas);
    const data = JSON.parse(bytes.toString()) as SpriteData;
    expect(data.textures[0].file).toBe(name + "-0.webp");
    expect(data.bounds[3]).toBeGreaterThan(data.bounds[1]);
    expect(data.frames).toHaveLength(record.frames);
    for (const team of ["blue", "red"])
      for (const track of ["run", "idle", "attack"]) {
        for (let i = 1; i <= (record.clips === 6 ? 1 : 9); i++) {
          const clip = data.clips[team + "-" + track + "-" + i];
          expect(clip?.frames.length, name + " " + track).toBeGreaterThan(0);
          expect(clip.frames.every((i) => data.frames[i]?.length)).toBe(true);
        }
      }
    expect(
      data.frames.every((frame) =>
        frame.every(
          (p) =>
            data.shapes[p.shape]?.length && p.matrix.every(Number.isFinite),
        ),
      ),
    ).toBe(true);
  }
});
