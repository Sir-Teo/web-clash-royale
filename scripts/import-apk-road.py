"""Resolve Trophy Road and collection reward names and render the package's chest and box clips."""
import json
import lzma
import re
import runpy
import subprocess
from struct import unpack_from
from lib.apk import ROOT, require, run

fields = runpy.run_path(str(ROOT / "scripts/import-apk-fields.py"))


def sections(pack, path):
    raw = pack.read(path)
    text = lzma.decompress(raw[:9] + bytes(4) + raw[9:], format=lzma.FORMAT_ALONE,
                           memlimit=64 << 20).decode("utf-8-sig")
    return {name: dict(re.findall(r"^ *(\w+)=\[?'([^']*)'", body, re.M))
            for name, body in re.findall(r"^\[(\w+)\](.*?)(?=^\[|\Z)", text, re.M | re.S)}


def extract(pack):
    texts = {r[0]: r[1] for r in fields["rows"](pack, "csv_client/texts.csv") if len(r) > 1}
    chests = {r["Name"]: r for r in fields["records"](pack, "treasure_chests")}
    boxes = sections(pack, "csv_logic/mystery_box.toml")
    themes = sections(pack, "csv_client/mystery_box_themes.toml")
    files, rewards, libraries = {}, {}, {}
    rows = fields["records"](pack, "trophy_road")
    rows.extend({"Chest": "", "MysteryBox": r["MysteryBox"]}
                for r in fields["records"](pack, "collection_levels") if r["MysteryBox"])
    for row in rows:
        if row["Chest"]:
            item = chests[row["Chest"]]
            key = item["BaseChest"] or item["Name"]
            base = chests[key]
            library = item["FileName"] or base["FileName"]
            clip = item["ExportName"] or base["ExportName"]
            title = texts[item["TID"] or base["TID"]]
        elif row["MysteryBox"]:
            key = row["MysteryBox"]
            box = boxes[key]
            theme = themes[box["Theme"]]
            library, clip = theme["BaseUIFileName"], theme["IconClipName"]
            if "TID" in box:
                title = texts[box["TID"]]
            else:
                stars = re.search(r"_(\d)Star$", key)
                # Collection boxes have no star suffix. Rarities starts at the opening tier.
                tiers = ("Common", "Rare", "Epic", "Legendary", "Champion")
                count = str(tiers.index(box["Rarities"]) + 1)
                require(box["Category"] == "Magic" and (not stars or stars[1] == count), "Review box " + key)
                title = texts["TID_LUCKY_DROP_STAR_NAME"].replace("<num>", count)
        else:
            continue
        slug = clip if row["Chest"] else box["Theme"]
        require(re.fullmatch(r"\w+", slug), "Invalid road filename")
        reward = dict(title=title, art=slug)
        require(rewards.setdefault(key, reward) == reward, "Ambiguous road reward")
        libraries.setdefault(library, {})[clip] = slug

    for library, clips in libraries.items():
        frames = fields["sc"]["animation"](pack.read(library), 0, 0, None, still=set(clips))
        for clip, slug in clips.items():
            parts = frames.get(clip)
            require(parts, "Missing reward art " + clip)
            sheets = sorted({shape["sheet"] for shape, _, _ in parts})
            data = pack.read(library[:-3] + f"_{sheets[0]}.sctx")
            width, height = unpack_from("<HH", data, unpack_from("<I", data)[0] + 32)
            size = len(fields["sc"]["decompress"](data))
            block = next(n for n in (4, 6, 8) if ((width+n-1)//n)*((height+n-1)//n)*16 == size)
            png = fields["rasterize"](
                pack, [(library, i) for i in sheets],
                [(dict(shape, sheet=sheets.index(shape["sheet"])), matrix, color)
                 for shape, matrix, color in parts], block=block)
            files["public/assets/chests/road-" + slug + ".webp"] = subprocess.run(
                ["node", "--input-type=module", "-e", """
                  import sharp from 'sharp';
                  import { readFileSync } from 'node:fs';
                  process.stdout.write(await sharp(readFileSync(0)).resize(144).webp({quality: 95}).toBuffer());
                """], cwd=ROOT, input=png, capture_output=True, check=True).stdout
    require(len(files) == 13 and len(rewards) == 23, "Review Trophy Road rewards")
    files["src/game/apk-road-art.json"] = json.dumps(rewards, indent=2, sort_keys=True) + "\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)
