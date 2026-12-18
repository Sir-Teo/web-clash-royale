import { verifyAnimation } from "./verify-animation";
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
import heroCatalog from "../reference/client/apk-hero-units.json";
import { heroes, type Hero } from "../src/game/heroes";
import { heroSprite } from "../src/render/sprites";
import catalog from "../reference/client/apk-form-units.json";
import structures from "../reference/client/apk-form-buildings.json";
import units from "../src/render/apk-form-units.json";
import { stageCard } from "./fixtures/hand";

const hash = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

it("loads each evolved squad on demand and preserves ordinary bodies and shield transitions", () => {
  expect(units).toEqual(Object.keys(catalog));
  expect(units).toHaveLength(41);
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
  for (const name of units.filter((n) => !n.endsWith("-shield") && n !== "evo-goblin-brawler")) {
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

it("streams only the equipped Hero family and selects the summoned and ability bodies", () => {
  const seen = new Set<string>();
  for (const hero of Object.keys(heroes) as Hero[]) {
    const b = new Battle({ hero, ai:false, seed:123 });
    const art = new MatchArt(b.rulesVersion);
    expect(art.includeHero(hero)).toBe(true);
    expect(art.includeHero(hero)).toBe(false);
    const collect = () => {
      for (const entity of b.entities) {
        const name = heroSprite(entity);
        if (!name) continue;
        expect(art.sprites.has(name), name).toBe(true);
        seen.add(name);
      }
    };
    b.players.blue.elixir = 10;
    b.play("blue",stageCard(b,"blue",hero),4,22);
    if (hero === "mega-minion") b["spawn"]("giant","red",4,10,false,0);
    for (let i = 0; i < (hero === "barbarian-barrel" ? 90 : 65); i++) b.step();
    collect();
    if (hero === "goblins") {
      for (const e of b.entities.filter(e => e.hero)) b["hurt"](e,10000);
      b.step();
      collect();
    }
    if (hero === "giant" || hero === "ice-wizard") {
      const actor = b.abilityActor("blue",hero)!;
      b["spawn"]("knight","red",actor.x,actor.y-2,false,0);
    }
    if (hero === "dark-prince") {
      b.abilityActor("blue",hero)!.shield = 0;
      collect();
    }
    b.players.blue.elixir = 10;
    expect(b.activateAbility("blue",hero).ok).toBe(true);
    for (let i = 0; i < (hero==="balloon" || hero==="barbarian-barrel" ? 100 : 40); i++) {
      b.step();
      collect();
    }
  }
  expect([...seen].sort()).toEqual(Object.keys(heroCatalog).sort());
});

it.each(Object.entries({...catalog, ...heroCatalog}))(
  "preserves team tracks, geometry and source hashes for %s",
  (name, record) => {
    const path = "public/assets/animations/" + name;
    const bytes = readFileSync(path + ".json");
    expect(hash(bytes)).toBe(record.data);
    expect(hash(readFileSync(path + "-0.webp"))).toBe(record.atlas);
    const data = JSON.parse(bytes.toString()) as SpriteData;
    expect(data.textures[0].file).toBe(name + "-0.webp");
    expect(data.bounds[3]).toBeGreaterThan(data.bounds[1]);
    expect(data.frames).toHaveLength("frames" in record ? record.frames : 648);
    if (!("clips" in record && record.clips === 2)) for (const team of ["blue", "red"])
      for (const track of ["run", "idle", "attack"]) {
        for (let i = 1; i <= ("clips" in record && record.clips === 6 ? 1 : 9); i++) {
          const clip = data.clips[team + "-" + track + "-" + i];
          expect(clip?.frames.length, name + " " + track).toBeGreaterThan(0);
          expect(clip.frames.every((i) => data.frames[i]?.length)).toBe(true);
        }
      }
    verifyAnimation(data, name);
  },
);

it.each(Object.entries(structures))("loads the equipped building and its two team timelines for %s", (name, record) => {
  const id = name.slice(4);
  if (!isEvolution(id)) throw Error(name);
  const art = new MatchArt(new Battle().rulesVersion);
  expect(art.includeEvolution(id)).toBe(true);
  expect(art.buildings.has(name)).toBe(true);
  const path = "public/assets/buildings/" + name;
  const bytes = readFileSync(path + ".json");
  expect(hash(bytes)).toBe(record.data);
  expect(hash(readFileSync(path + "-0.webp"))).toBe(record.atlas);
  const data = JSON.parse(bytes.toString());
  for (const team of ["blue", "red"]) {
    if (id === "cannon") expect(new Set(data.clips[team].frames).size).toBeGreaterThan(1);
    if (id === "tesla") expect(data.clips[team].labels.appear_end).toBeGreaterThan(0);
    if (id === "mortar") expect(data.clips[team+"-attack-5"]).toBeDefined();
  }
  verifyAnimation(data, name);
});
