import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";

const LIMIT = 1024; // RenderQuality.textureLimit on coarse pointers
const FOLDERS = ["animations", "buildings", "effects"];
const EMPTY = "const PHONE_SHEETS: readonly string[] = [];";

// Resizing takes most of a minute of CPU time. Bump the version with the encoder settings.
const CACHE = "node_modules/.cache/phone-sheets-v1";
async function cached(key: string, make: () => Promise<Buffer>) {
  const path = join(CACHE, key + ".webp");
  try {
    return await readFile(path);
  } catch {
    const output = await make();
    await mkdir(CACHE, { recursive: true });
    // An interrupted build must not leave a truncated entry behind.
    const partial = `${path}.${process.pid}`;
    await writeFile(partial, output);
    await rename(partial, path);
    return output;
  }
}

/** Phones used to download every full sheet and shrink it on the main thread.
 * Resize the oversized ones once, here. Sources stay untouched, and normalized
 * UVs make the copies interchangeable. */
export function phoneSheets(): Plugin {
  let publicDir = "";
  let sheets: Promise<string[]> | undefined;
  const find = async () => {
    const { default: sharp } = await import("sharp");
    const found: string[] = [];
    for (const folder of FOLDERS) {
      const files = (await readdir(join(publicDir, "assets", folder)))
        .filter((file) => file.endsWith(".webp")).sort();
      for (const file of files) {
        const { width, height } = await sharp(join(publicDir, "assets", folder, file)).metadata();
        if (Math.max(width, height) > LIMIT) found.push(`${folder}/${file}`);
      }
    }
    return found;
  };
  return {
    name: "phone-sheets",
    enforce: "pre",
    apply: "build",
    configResolved(config) {
      publicDir = config.publicDir;
    },
    async transform(code, id) {
      if (!id.replace(/\\/g, "/").endsWith("/src/render/phone-sheets.ts")) return;
      if (!code.includes(EMPTY)) throw new Error("Phone sheet list is missing");
      return {
        code: code.replace(EMPTY, `const PHONE_SHEETS = ${JSON.stringify(await (sheets ??= find()))};`),
        map: null,
      };
    },
    async writeBundle({ dir }) {
      if (!dir) return;
      const { default: sharp } = await import("sharp");
      const jobs = [...(await (sheets ??= find()))];
      const resized = new Map<string, Promise<Buffer>>();
      let before = 0, after = 0;
      const work = async () => {
        for (let path; (path = jobs.shift()); ) {
          const source = await readFile(join(dir, "assets", path));
          // Several families share byte-identical sheets.
          const key = createHash("sha256").update(source).digest("hex");
          let job = resized.get(key);
          if (!job) {
            job = cached(key, () => sharp(source)
              // Shrinking in the WebP decoder would bypass the filter.
              .resize(LIMIT, LIMIT, { fit: "inside", kernel: "cubic", fastShrinkOnLoad: false })
              // Channels stay within a few steps of 255. Ordinary lossy WebP
              // smears the hard color edges between packed body parts.
              .webp({ nearLossless: true, quality: 40, effort: 2 })
              .toBuffer());
            resized.set(key, job);
          }
          const output = await job;
          const target = join(dir, "assets", "phone", path);
          await mkdir(dirname(target), { recursive: true });
          await writeFile(target, output);
          before += source.length;
          after += output.length;
        }
      };
      await Promise.all(Array.from({ length: availableParallelism() }, work));
      console.log(`Phone sheets: ${(before / 1e6).toFixed(1)} MB resized to ${(after / 1e6).toFixed(1)} MB`);
    },
  };
}
