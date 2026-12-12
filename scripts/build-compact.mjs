// Production-only derivatives. Keep authored positions and normalized UVs intact.
import sharp from "sharp";
import { readdir, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import scenery from "../src/render/scenery-assets.json" with { type: "json" };

const root = "dist/assets";
const layout = JSON.parse(
  await readFile(root + "/scenery/" + scenery.layout, "utf8"),
);
const sceneryFiles = new Set([
  scenery.floor,
  ...layout.map((i) => i.file),
  ...Object.keys(scenery.fallbacks).map((k) => k + ".png"),
]);
const jobs = [];
for (const dir of ["animations", "buildings", "effects", "scenery"]) {
  await mkdir(root + "/compact/" + dir, { recursive: true });
  for (const file of await readdir(root + "/" + dir)) {
    if (dir === "scenery" ? !sceneryFiles.has(file) : !file.endsWith(".webp"))
      continue;
    const limit = dir === "scenery" && file !== scenery.floor ? 384 : 1024;
    jobs.push({ file: dir + "/" + file, limit });
  }
}
const converted = new Map();
async function worker() {
  for (let job; (job = jobs.pop());) {
    const { file, limit } = job;
    const input = await readFile(root + "/" + file);
    const id = limit + ":" + createHash("sha256").update(input).digest("hex");
    let output = converted.get(id);
    if (!output) {
      output = sharp(input)
        .resize(limit, limit, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 92, alphaQuality: 100, effort: 3 })
        .toBuffer();
      converted.set(id, output);
    }
    await writeFile(
      root + "/compact/" + file.replace(/\.png$/, ".webp"),
      await output,
    );
  }
}
await Promise.all(Array.from({ length: 3 }, worker));
console.log("Mobile textures built from", converted.size, "unique sources.");
