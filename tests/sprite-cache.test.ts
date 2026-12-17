import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import * as T from "three";
import { describe, expect, it, vi } from "vitest";
import { GroundBatcher } from "../src/render/ground-batcher";
import {
  SpriteLibrary,
  collectSprites,
  type SpriteId,
  spriteGeometry,
  type SpriteAsset,
  type SpriteData,
} from "../src/render/sprites";

function asset(id: string): SpriteAsset {
  const data = JSON.parse(
    readFileSync(`public/assets/animations/${id}.json`, "utf8"),
  ) as SpriteData;
  const textures = data.textures.map(() => new T.Texture());
  return {
    data,
    textures,
    materials: textures.map((map) => new T.MeshBasicMaterial({ map })),
    geometry: new Map(),
    scale: 0.027,
  };
}
const bytes = (geometry: T.BufferGeometry) =>
  [
    ...new Set(
      Object.values(geometry.attributes).map((attribute) =>
        attribute instanceof T.InterleavedBufferAttribute
          ? attribute.data.array
          : attribute.array,
      ),
    ),
  ].reduce(
    (sum, array) => sum + array.byteLength,
    geometry.getIndex()?.array.byteLength ?? 0,
  );
const contents = (geometry: T.BufferGeometry) => ({
  indices: Array.from(geometry.getIndex()?.array ?? []),
  attributes: Object.fromEntries(
    Object.entries(geometry.attributes).map(([name, attribute]) => [
      name,
      Array.from(attribute.array),
    ]),
  ),
  groups: structuredClone(geometry.groups),
  sphere: geometry.boundingSphere?.clone(),
});

it("keeps unchanged ground instances on the GPU and queues only the changed span", () => {
  const scene = new T.Scene();
  const batcher = new GroundBatcher(scene);
  const geometry = new T.PlaneGeometry();
  const material = new T.MeshBasicMaterial();
  const markers = [0.1, 0.2, 0.3].map((x) => {
    const ring = new T.Mesh(geometry, material);
    ring.position.x = x;
    return { ring };
  });
  const prepare = () => {
    batcher.prepare(markers);
    batcher.finish();
  };
  prepare();
  const batch = scene.children[0] as T.InstancedMesh;
  const matrices = batch.instanceMatrix;
  const version = matrices.version;
  matrices.clearUpdateRanges();

  prepare();
  expect(matrices.version).toBe(version);
  expect(matrices.updateRanges).toEqual([]);

  markers[1].ring.position.x = 0.25;
  prepare();
  expect(matrices.version).toBe(version + 1);
  expect(matrices.updateRanges).toEqual([{ start: 16, count: 16 }]);
  expect(matrices.array[12]).toBe(Math.fround(0.1));
  expect(matrices.array[28]).toBe(0.25);
  expect(matrices.array[44]).toBe(Math.fround(0.3));
  batcher.clear();
  geometry.dispose();
  material.dispose();
});

it("resolves the initial squad pose once even if its geometry is evicted", () => {
  const library = new SpriteLibrary();
  const group = asset("three-musketeers");
  library.assets.set("three-musketeers", group);
  const reads = vi.fn(Reflect.ownKeys);
  group.data.clips = new Proxy(group.data.clips, { ownKeys: reads });
  try {
    const first = library.make("three-musketeers")!;
    expect(library.make("three-musketeers")!.mesh.geometry).toBe(first.mesh.geometry);
    library.trimGeometryCache(0);
    const next = library.make("three-musketeers")!;
    expect(next.mesh.geometry).not.toBe(first.mesh.geometry);
    expect(next.lastFrame).toBe(first.lastFrame);
    expect(reads).toHaveBeenCalledOnce();
  } finally {
    library.destroy();
  }
});

it.each([72, 73])("loads deck and summon art in the first wave for rules %i", async version => {
  const library = new SpriteLibrary(1024);
  const texture = vi.spyOn(T.TextureLoader.prototype, "loadAsync").mockResolvedValue(new T.Texture());
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    new Response(JSON.stringify({ bounds: [0, 0, 1, 1], textures: [] })),
  );
  try {
    const wanted = new Set<SpriteId>();
    for (const id of ["three-musketeers", "night-witch", "tombstone"] as const)
      collectSprites(wanted, id, version);
    const loading = library.load(wanted);
    const wave = fetch.mock.calls.map(([url]) => String(url).split("/").at(-1));
    await loading;
    expect(wave).toEqual([
      version === 72 ? "musketeer.json" : "three-musketeers.json",
      "night-witch.json", "bats.json", "skeletons.json",
    ]);
    expect(library.assets.size).toBe(4);
  } finally {
    library.destroy();
    fetch.mockRestore();
    texture.mockRestore();
  }
});

describe("inactive native sprite frame cache", () => {
  it("reports the cache budget without double-counting interleaved buffers", () => {
    const report = JSON.parse(
      execFileSync(process.execPath, ["scripts/profile-sprite-cache.mjs"], {
        encoding: "utf8",
      }),
    );
    expect(report.after.bytes).toBeLessThanOrEqual(report.budgetMiB * 1048576);
    expect(report.before.backingBytes).toBeGreaterThanOrEqual(
      report.before.bytes,
    );
    expect(report.after.backingBytes).toBeGreaterThanOrEqual(
      report.after.bytes,
    );
    expect(report.releasedBytes).toBe(report.before.bytes - report.after.bytes);
  });

  it("releases cold frames across assets while retaining recently reused geometry and shared artwork", () => {
    const library = new SpriteLibrary(),
      knight = asset("knight"),
      dragon = asset("inferno-dragon");
    library.assets.set("knight", knight);
    library.assets.set("inferno-dragon", dragon);
    const recent = spriteGeometry(knight, 0),
      cold = spriteGeometry(knight, 1),
      other = spriteGeometry(dragon, 0);
    const releases = [recent, cold, other].map((geometry) =>
      vi.spyOn(geometry, "dispose"),
    );
    const textureRelease = vi.spyOn(knight.textures[0], "dispose");
    const materialRelease = vi.spyOn(knight.materials[0], "dispose");
    expect(spriteGeometry(knight, 0)).toBe(recent);
    const budget = bytes(recent) + bytes(other);
    expect(library.geometryCacheState).toEqual({
      frames: 3,
      bytes: budget + bytes(cold),
    });
    expect(library.trimGeometryCache(budget)).toEqual({
      releasedFrames: 1,
      releasedBytes: bytes(cold),
    });
    expect(library.geometryCacheState).toEqual({ frames: 2, bytes: budget });
    expect(knight.geometry.get(0)).toBe(recent);
    expect(knight.geometry.has(1)).toBe(false);
    expect(dragon.geometry.get(0)).toBe(other);
    expect(releases.map((spy) => spy.mock.calls.length)).toEqual([0, 1, 0]);
    expect(textureRelease).not.toHaveBeenCalled();
    expect(materialRelease).not.toHaveBeenCalled();
    expect(library.trimGeometryCache(budget)).toEqual({
      releasedFrames: 0,
      releasedBytes: 0,
    });
    library.destroy();
    expect(releases.map((spy) => spy.mock.calls.length)).toEqual([1, 1, 1]);
    expect(textureRelease).toHaveBeenCalledOnce();
    expect(materialRelease).toHaveBeenCalledOnce();
  });

  it("recreates identical source vertices, UVs, colors, draw groups and bounds after eviction", () => {
    const library = new SpriteLibrary(),
      dragon = asset("inferno-dragon");
    library.assets.set("inferno-dragon", dragon);
    const clip = dragon.data.clips["blue-attack-1"];
    const frame = clip.frames[Math.floor(clip.frames.length / 2)];
    const raw = JSON.stringify(dragon.data.frames[frame]);
    const original = spriteGeometry(dragon, frame),
      expected = contents(original);
    const texture = dragon.textures[0],
      material = dragon.materials[0];
    library.trimGeometryCache(0);
    expect(library.geometryCacheState).toEqual({ frames: 0, bytes: 0 });
    const rebuilt = spriteGeometry(dragon, frame);
    expect(rebuilt).not.toBe(original);
    expect(contents(rebuilt)).toEqual(expected);
    expect(JSON.stringify(dragon.data.frames[frame])).toBe(raw);
    expect(dragon.textures[0]).toBe(texture);
    expect(dragon.materials[0]).toBe(material);
    library.destroy();
  });
});
