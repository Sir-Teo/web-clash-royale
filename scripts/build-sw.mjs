import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { serviceWorkerSource } from "./lib/service-worker.mjs";
import scenery from "../src/render/scenery-assets.json" with { type: "json" };
async function walk(path) {
  const entries = await readdir(path, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((e) =>
        e.isDirectory() ? walk(`${path}/${e.name}`) : `${path}/${e.name}`,
      ),
    )
  ).flat();
}
const output = (await walk("dist")).filter((p) => !p.endsWith("/sw.js")).sort();
const sceneryDir = "dist/assets/scenery/";
const sceneryFiles = new Set();
const outputPaths = new Set(output);
if (output.some((p) => p.startsWith(sceneryDir))) {
  const layout = JSON.parse(await readFile(sceneryDir + scenery.layout, "utf8"));
  for (const file of [
    scenery.floor.replace(/\.png$/, ".webp"),
    scenery.layout,
    ...Object.keys(scenery.fallbacks).map((id) => `${id}.webp`),
    ...layout.map((item) => item.file),
  ]) {
    const path = sceneryDir + file;
    if (!outputPaths.has(path))
      throw new Error(`Missing offline scenery: ${path}`);
    sceneryFiles.add(path);
  }
}
// Archived exports remain available online and to asset importers; only the
// images referenced by the lobby and the composed scenery ship offline.
const files = output.filter((path) => {
  if (path.startsWith(sceneryDir)) return sceneryFiles.has(path);
  if (path.startsWith("dist/assets/sprites/")) return false;
  if (path.startsWith("dist/assets/arenas/")) return false;
  if (path.startsWith("dist/assets/characters/"))
    return path === "dist/assets/characters/knight.png";
  return true;
});
const hash = createHash("sha256");
// Worker behavior changes need a new cache even when application files do not.
hash.update(await readFile(new URL(import.meta.url)));
hash.update(
  await readFile(new URL("./lib/service-worker.mjs", import.meta.url)),
);
const base = process.env.VITE_BASE_PATH || "/";
const assets = Object.create(null);
const aliases = Object.create(null);
const contentHashes = new Map();
const contentGroups = new Map();
let duplicateBytes = 0;
for (let start = 0; start < files.length; start += 8) {
  const batch = await Promise.all(
    files.slice(start, start + 8).map(async (p) => {
      const bytes = await readFile(p);
      return {
        p,
        size: bytes.length,
        fullHash: createHash("sha256").update(bytes).digest("hex"),
      };
    }),
  );
  for (const { p, size, fullHash } of batch) {
    hash.update(JSON.stringify([p, fullHash]));
    const shortHash = fullHash.slice(0, 12);
    const priorHash = contentHashes.get(shortHash);
    if (priorHash && priorHash !== fullHash)
      throw new Error(`Offline cache hash collision for ${p}`);
    contentHashes.set(shortHash, fullHash);
    const contentGroup = `${shortHash}:${p.slice(p.lastIndexOf("."))}`;
    const path = base + p.slice(5);
    const canonical = contentGroups.get(contentGroup);
    if (canonical) {
      duplicateBytes += size;
      aliases[path] = canonical;
    } else {
      contentGroups.set(contentGroup, path);
      assets[path] = shortHash;
    }
  }
}
const version = hash.digest("hex").slice(0, 12);
// Each installation keeps one resolution: resized sheets on phones, or the
// originals. Both lists share a release version and separate cache names.
const phoneDir = "dist/assets/phone/";
const phoneOnly = [], fullOnly = [];
for (const p of files) {
  if (!p.startsWith(phoneDir)) continue;
  const full = "dist/assets/" + p.slice(phoneDir.length);
  if (!outputPaths.has(full)) throw new Error(`Phone sheet without a source: ${p}`);
  for (const [path, list] of [[p, phoneOnly], [full, fullOnly]]) {
    const url = base + path.slice(5);
    if (url in assets) list.push(url);
  }
}
const source = serviceWorkerSource({ base, version, files: assets, aliases, phoneOnly, fullOnly });
await writeFile("dist/sw.js", source);
console.log(
  `Offline cache: ${files.length} URLs (${output.length - files.length} archive-only URLs excluded), ${contentGroups.size} unique files, ${(duplicateBytes / 1e6).toFixed(1)} MB of duplicate bytes omitted, version ${version}.`,
);
