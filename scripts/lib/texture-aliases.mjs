import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";

async function sheets(folder) {
  const files = (await readdir(folder)).filter((file) => file.endsWith(".webp")).sort();
  return Promise.all(files.map(async (file) =>
    [file, createHash("sha256").update(await readFile(`${folder}/${file}`)).digest("hex")]));
}

/** Map every byte-identical sheet to the copy the renderer loads. Hashing the
 * folder covers art from every importer, including forms outside the manifest. */
export async function textureAliases(root = "public/assets") {
  const troops = {}, effects = {}, first = new Map();
  for (const [file, hash] of await sheets(`${root}/animations`))
    if (first.has(hash)) troops[file] = first.get(hash);
    else first.set(hash, file);
  for (const [file, hash] of await sheets(`${root}/effects`))
    if (first.has(hash)) effects[first.get(hash)] ??= file;
  return { troops, effects };
}

export async function writeTextureAliases() {
  const { troops, effects } = await textureAliases();
  const write = (file, aliases) =>
    writeFile(`src/render/${file}`, JSON.stringify(aliases, null, 2) + "\n");
  await write("texture-aliases.json", troops);
  await write("effect-texture-aliases.json", effects);
}
