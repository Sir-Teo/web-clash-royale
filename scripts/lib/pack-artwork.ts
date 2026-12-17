import { createHash } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Plugin } from "vite";
import scenery from "../../src/render/scenery-assets.json" with { type: "json" };

interface Asset {
  path: string;
  bytes: number;
  sha256: string;
}

// Vite copies public/ before writeBundle. Keep the source PNGs intact for
// import checks and development. Only the production copy changes format.
export function packArtwork(): Plugin {
  return {
    name: "pack-arena-artwork",
    apply: "build",
    async writeBundle({ dir }) {
      if (!dir) return;
      const { default: sharp } = await import("sharp");
      const root = join(dir, "assets");
      const manifestPath = join(root, "manifest.json");
      const layoutPath = join(root, "scenery", scenery.layout);
      const manifest: { files: Asset[] } = JSON.parse(
        await readFile(manifestPath, "utf8"),
      );
      const layout: { file: string }[] = JSON.parse(
        await readFile(layoutPath, "utf8"),
      );
      const cards = new Map(
        manifest.files
          .filter((f) => f.path.startsWith("cards/"))
          .map((f) => [f.path, f]),
      );
      const files = [
        ...new Set([
          ...cards.keys(),
          "scenery/" + scenery.floor,
          ...Object.keys(scenery.fallbacks).map(
            (id) => "scenery/" + id + ".png",
          ),
          ...layout.map((item) => "scenery/" + item.file),
        ]),
      ];
      let saved = 0;
      async function pack(path: string) {
        if (!/^(cards|scenery)\/[\w-]+\.png$/.test(path))
          throw new Error("Unexpected artwork path " + path);
        const source = join(root, path);
        const input = await readFile(source);
        const output = await sharp(input)
          .keepIccProfile()
          .webp({ lossless: true, effort: 2 })
          .toBuffer();
        const name = path.replace(/\.png$/, ".webp");
        await writeFile(join(root, name), output);
        const card = cards.get(path);
        if (card) {
          card.path = name;
          card.bytes = output.length;
          card.sha256 = createHash("sha256").update(output).digest("hex");
        }
        saved += input.length - output.length;
        await unlink(source);
      }
      for (let i = 0; i < files.length; i += 4)
        await Promise.all(files.slice(i, i + 4).map(pack));
      for (const item of layout)
        item.file = item.file.replace(/\.png$/, ".webp");
      await writeFile(layoutPath, JSON.stringify(layout));
      await writeFile(manifestPath, JSON.stringify(manifest));
      console.log(
        "Packed " + files.length + " images, saving " + saved + " bytes",
      );
    },
  };
}
