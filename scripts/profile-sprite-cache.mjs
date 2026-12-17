// Measure cached geometry bytes and referenced backing buffers, not GPU memory.
import { createHash } from "node:crypto";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import * as T from "three";
const mib = Number(
  process.argv.find((arg) => arg.startsWith("--budget-mib="))?.split("=")[1] ??
    8,
);
if (!Number.isFinite(mib) || mib < 0) throw new Error("Invalid cache budget");
const { outputFiles } = await build({
  stdin: {
    contents:
      'export { SpriteLibrary, spriteGeometry } from "./src/render/sprites.ts";',
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { SpriteLibrary, spriteGeometry } = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);
const library = new SpriteLibrary();
const manifest = JSON.parse(
  readFileSync("public/assets/animations/manifest.json", "utf8"),
);
const start = performance.now();
for (const { id } of manifest.files) {
  const data = JSON.parse(
    readFileSync(`public/assets/animations/${id}.json`, "utf8"),
  );
  const asset = {
    data,
    textures: data.textures.map(() => new T.Texture()),
    materials: [],
    geometry: new Map(),
    scale: 1,
  };
  library.assets.set(id, asset);
  for (let frame = 0; frame < data.frames.length; frame++)
    spriteGeometry(asset, frame);
}
const measure = () => {
  const { frames, bytes } = library.geometryCacheState;
  const buffers = new Set();
  for (const asset of library.assets.values())
    for (const geometry of asset.geometry.values()) {
      for (const attribute of Object.values(geometry.attributes))
        buffers.add(attribute.array.buffer);
      if (geometry.getIndex()) buffers.add(geometry.getIndex().array.buffer);
    }
  let backingBytes = 0;
  for (const buffer of buffers) backingBytes += buffer.byteLength;
  return {
    frames,
    bytes,
    mib: bytes / 1048576,
    backingBytes,
    backingMiB: backingBytes / 1048576,
  };
};
// Keep the trim measurement independent of spawn order and mesh allocations.
function profileSpawns(ids, spawns) {
  const samples = [];
  const frames = new Int32Array(spawns);
  for (let round = -4; round < 13; round++) {
    const start = performance.now();
    for (let i = 0; i < spawns; i++)
      frames[i] = library.make(ids[i % ids.length]).lastFrame;
    if (round >= 0) samples.push(performance.now() - start);
  }
  return {
    families: ids.length,
    spawns,
    framesSha256: createHash("sha256").update(frames).digest("hex"),
    medianMs: [...samples].sort((a, b) => a - b)[6],
    samples,
  };
}
const before = measure(),
  warmMs = performance.now() - start,
  trimStart = performance.now();
if (library.trimGeometryCache) library.trimGeometryCache(mib * 1048576);
const after = measure();
if (after.bytes > mib * 1048576)
  throw new Error("Sprite geometry cache exceeded its logical byte budget");
console.log(
  JSON.stringify(
    {
      assets: library.assets.size,
      budgetMiB: mib,
      trimAvailable: !!library.trimGeometryCache,
      warmMs,
      trimMs: performance.now() - trimStart,
      before,
      after,
      releasedBytes: before.bytes - after.bytes,
      spawnProfiles: process.argv.includes("--spawns")
        ? [
            profileSpawns([...library.assets.keys()], library.assets.size * 30),
            profileSpawns(["three-musketeers"], 1500),
          ]
        : undefined,
    },
    null,
    2,
  ),
);
library.destroy();
