import { readFileSync } from "node:fs";
import * as T from "three";
import { describe, expect, it, vi } from "vitest";
import { Battle } from "../src/game/engine";
import { PLAYABLE_CARD_IDS } from "../src/game/playable-cards";
import { CURRENT_RULES } from "../src/game/match-pacing";
import { MatchArt } from "../src/render/match-art";
import { AssetQueue, loadLimited, setArtworkPaused } from "../src/render/texture";
import { trimInactiveArt, type SpriteAsset } from "../src/render/sprites";

describe("match artwork", () => {
  it("covers every current sheet and leaves the archived hut out of live play", () => {
    const families = (name: string) =>
      JSON.parse(readFileSync(`public/assets/${name}/manifest.json`, "utf8"))
        .files.map((entry: {id: string}) => entry.id).sort();
    const all = new MatchArt(CURRENT_RULES);
    for (const id of PLAYABLE_CARD_IDS) all.include(id);
    for (const towerTroop of ["cannoneer", "duchess", "chef"] as const) {
      const battle = new Battle({ towerTroop, ai: false, seed: 7 });
      const selected = MatchArt.forBattle(battle, "match");
      expect(selected.sprites.has(`tower-${towerTroop}`)).toBe(true);
      for (const sprite of selected.sprites) all.sprites.add(sprite);
    }
    expect([...all.sprites].sort()).toEqual(families("animations"));
    expect([...all.buildings].sort()).toEqual(families("buildings").filter((id: string) => id !== "furnace"));
  });

  it.each([70, 71, 72, 73])("resolves reused card IDs at rules %i", version => {
    const art = new MatchArt(version);
    art.include("heal");
    art.include("furnace");
    art.include("three-musketeers");
    expect(art.buildings.has("furnace")).toBe(version < 72);
    expect(art.sprites.has("furnace")).toBe(version >= 72);
    expect(art.sprites.has("fire-spirits")).toBe(true);
    expect(art.sprites.has("heal")).toBe(version >= 71);
    expect(art.sprites.has("musketeer")).toBe(version < 73);
    expect(art.sprites.has("three-musketeers")).toBe(version >= 73);
  });

  it("excludes hidden decks and includes revealed summons, shield states and mixed children", () => {
    const battle = new Battle({ seed: 1, ai: false });
    expect(MatchArt.forBattle(battle, "lobby").sprites.has("bomber")).toBe(false);
    expect(MatchArt.forBattle(battle, "match").sprites.has("bomber")).toBe(true);
    const visible = MatchArt.forBattle(battle, "peer");
    expect(visible.sprites.has("bomber")).toBe(false);
    expect(visible.include("bomb-tower")).toBe(true);
    expect(visible.buildings.has("bomb-tower")).toBe(true);
    expect(visible.sprites.has("bomber")).toBe(true);
    expect(visible.include("bomb-tower")).toBe(false);
    for (const id of ["guards", "goblin-gang", "golem", "lava-hound", "graveyard"] as const)
      visible.include(id);
    expect([...visible.sprites]).toEqual(expect.arrayContaining([
      "guards", "guards-shield", "goblins", "spear-goblins", "golemite", "lava-pup", "skeletons",
    ]));
  });

  it("honors one concurrency limit across overlapping batches and permits a retry", async () => {
    const queue = new AssetQueue<string>(2);
    const order: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const load = (id: string) => queue.request(id, async () => {
      order.push(id);
      await gate;
    });
    const a = load("a"), b = load("b"), c = load("c"), d = load("d");
    expect(load("a")).toBe(a);
    expect(load("d")).toBe(d);
    expect(order).toEqual(["a", "b"]);
    release();
    await Promise.all([a, b, c, d]);
    expect(order).toEqual(["a", "b", "c", "d"]);
    await expect(queue.request("e", async () => { throw new Error("offline"); })).rejects.toThrow("offline");
    await load("e");
    expect(order.at(-1)).toBe("e");
  });

  it("holds queued jobs across page exit and resumes once without losing requests", async () => {
    const queue = new AssetQueue<string>(1);
    const started: string[] = [];
    let release!: () => void;
    const first = queue.request("first", () => new Promise<void>(resolve => { release = resolve; }));
    const second = queue.request("second", async () => { started.push("second"); });
    setArtworkPaused(true);
    setArtworkPaused(true);
    const batch = loadLimited(["atlas"], 1, async key => { started.push(key); });
    try {
      release();
      await first;
      expect(started).toEqual([]);
      expect(queue.request("second", async () => {})).toBe(second);
    } finally {
      setArtworkPaused(false);
    }
    await Promise.all([second, batch]);
    expect(started.sort()).toEqual(["atlas", "second"]);
  });

  it("keeps active and recent textures, charging shared sheets only once", () => {
    const sheet = () => new T.Texture({ width: 32, height: 32 } as HTMLCanvasElement);
    const family = (texture: T.Texture): SpriteAsset => ({
      data: { version: 2, textures: [{file: "atlas.webp", width: 32, height: 32}],
        bounds: [0, 0, 1, 1], anchor: [0, 0], shapes: {}, clips: {}, frames: [] },
      materials: [new T.MeshBasicMaterial({ map: texture })], textures: [texture], scale: 1,
      geometry: new Map([[0, new T.BufferGeometry()]]),
    });
    const old = family(sheet()), active = family(sheet()), recent = family(sheet());
    const assets = new Map([
      ["old", old], ["active", active], ["alias", family(active.textures[0])], ["recent", recent],
    ]);
    const disposed = [old.textures[0], old.geometry.get(0)!, old.materials[0], active.textures[0], recent.textures[0]]
      .map(resource => vi.spyOn(resource, "dispose"));
    trimInactiveArt(assets, new Set(["active"]), 32 * 32 * 4);
    expect([...assets.keys()].sort()).toEqual(["active", "alias", "recent"]);
    expect(disposed.map(fn => fn.mock.calls.length)).toEqual([1, 1, 1, 0, 0]);
    trimInactiveArt(assets, new Set<string>(), 0);
    expect(assets.size).toBe(0);
    expect(disposed.map(fn => fn.mock.calls.length)).toEqual([1, 1, 1, 1, 1]);
  });
});

it("shares only byte-identical effect textures and releases each once", async () => {
  const { SpriteLibrary } = await import("../src/render/sprites");
  const { AtlasLoader } = await import("../src/render/texture");
  const aliases = JSON.parse(readFileSync("src/render/effect-texture-aliases.json", "utf8")) as Record<string, string>;
  for (const [animation, effect] of Object.entries(aliases))
    expect(readFileSync("public/assets/animations/" + animation)
      .equals(readFileSync("public/assets/effects/" + effect))).toBe(true);

  const effects = new AtlasLoader("effects", 1024);
  const sprites = new SpriteLibrary(1024, effects);
  const texture = new T.Texture({ width: 686, height: 758 } as HTMLCanvasElement);
  const load = vi.spyOn(T.TextureLoader.prototype, "loadAsync").mockResolvedValue(texture);
  const dispose = vi.spyOn(texture, "dispose");
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    new Response(readFileSync("public/assets/animations/sparky.json", "utf8")));
  try {
    const [shared] = await Promise.all([effects.load("chr_zap_machine-0.webp"), sprites.load(["sparky"])]);
    expect(sprites.assets.get("sparky")!.textures[0]).toBe(shared);
    expect(load).toHaveBeenCalledOnce();
    sprites.trimInactive(new Set(), 0);
    expect(sprites.assets.size).toBe(0);
    sprites.destroy();
    expect(dispose).not.toHaveBeenCalled();
    effects.destroy();
    expect(dispose).toHaveBeenCalledOnce();
  } finally {
    load.mockRestore();
    fetch.mockRestore();
  }
});
