import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import scenery from "../src/render/scenery-assets.json" with { type: "json" };

const json = async (path) => JSON.parse(await readFile(path, "utf8"));
const cards = await json("public/assets/ui/cards/cards.json");
const manifest = await json("dist/assets/manifest.json");
const layout = await json("public/assets/scenery/" + scenery.layout);
const packed = (file) => file.replace(/\.png$/, ".webp");

assert.deepEqual(
  await json("dist/assets/scenery/" + scenery.layout),
  layout.map((item) => ({ ...item, file: packed(item.file) })),
);

const files = new Set([
  ...Object.keys(cards.portraits).map((id) => "cards/" + id + ".png"),
  "scenery/" + scenery.floor,
  ...Object.keys(scenery.fallbacks).map((id) => "scenery/" + id + ".png"),
  ...layout.map((item) => "scenery/" + item.file),
]);

const decode = (bytes) =>
  sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
let saved = 0;
for (const path of files) {
  const target = packed(path);
  const input = await readFile("public/assets/" + path);
  const output = await readFile("dist/assets/" + target);
  const [a, b] = await Promise.all([decode(input), decode(output)]);
  assert.equal(a.info.width, b.info.width, path);
  assert.equal(a.info.height, b.info.height, path);
  // WebP may discard RGB behind zero alpha. Every other channel must match.
  for (let i = 0; i < a.data.length; i += 4) {
    const alpha = a.data[i + 3];
    if (
      alpha !== b.data[i + 3] ||
      (alpha &&
        (a.data[i] !== b.data[i] ||
          a.data[i + 1] !== b.data[i + 1] ||
          a.data[i + 2] !== b.data[i + 2]))
    )
      assert.fail(target + " differs at pixel " + i / 4);
  }
  if (path.startsWith("cards/")) {
    const card = manifest.files.find((entry) => entry.path === target);
    assert.equal(card?.bytes, output.length, target);
    assert.equal(
      card.sha256,
      createHash("sha256").update(output).digest("hex"),
      target,
    );
  }
  saved += input.length - output.length;
}
assert(saved > 0);
console.log(
  "Verified " + files.size + " packed images, saving " + saved + " bytes",
);
