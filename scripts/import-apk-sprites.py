"""Convert pinned SC5 troop clips and ASTC textures to browser assets.

Requires zstandard==0.25.0, texture2ddecoder==1.0.6 and the project's sharp.
"""
from hashlib import sha256
import json
import re
from struct import unpack_from
import subprocess

import texture2ddecoder
import zstandard

from lib.apk import FINGERPRINT, ROOT, VERSION, require, run

ANIMATIONS = "public/assets/animations/"
# Stable deck ID, package export, package portrait, browser portrait and provenance.
TROOPS = (
    ("heal", "chr_heal_spirit_dl", "heal_spirit_dl", "heal-spirit", "spirit"),
    ("furnace", "chr_furnace_rework", "furnace", "furnace-rework", "furnace"),
    ("three-musketeers", "chr_three_musketeers", "three_musketeers", "three-musketeers-rework", "musketeers"),
)


def decompress(data):
    offset = data.index(bytes.fromhex("28b52ffd"))
    return zstandard.ZstdDecompressor().decompress(data[offset:], max_output_size=8_000_000)


def texture(data, block, compact=False):
    header = unpack_from("<I", data)[0] + 4
    w, h = unpack_from("<HH", data, header + 28)
    image = decompress(data)
    if block is None and compact:
        block = next((size for size in (4,6,8) if len(image) ==
                      ((w+size-1)//size)*((h+size-1)//size)*16), None)
        require(block, "Unrecognized ASTC block size")
    require(len(image) == ((w + block - 1) // block) * ((h + block - 1) // block) * 16,
            "Unexpected ASTC size")
    pixels = bytearray(texture2ddecoder.decode_astc(image, w, h, block, block))
    pixels[::4], pixels[2::4] = pixels[2::4], pixels[::4]
    size = (min(1024, (w+1)//2), min(1024, (h+1)//2)) if block == 8 else (197, 251)
    if compact:
        factor=min(0.5,640/max(w,h))
        size=(round(w*factor),round(h*factor))
    encode = """
import sharp from "sharp";
import { readFileSync } from "node:fs";
const [width, height, block, outW, outH] = process.argv.slice(1).map(Number);
let image = sharp(readFileSync(0), {raw: {width, height, channels: 4}});
if (block === 4 && process.argv[6] !== "compact") {
  const face = await image.resize(252, 300, {fit: "inside"}).png().toBuffer();
  const bg = '<svg width="252" height="300"><radialGradient id="g"><stop stop-color="#fff7aa"/><stop offset="1" stop-color="#bb5805"/></radialGradient><rect width="252" height="300" fill="url(#g)"/></svg>';
  const card = await sharp(Buffer.from(bg)).composite([{ input: face }]).png().toBuffer();
  image = sharp(card).resize(197, 251, {fit: "cover"});
}
// Keep GPU dimensions bounded at build time, before decoding on phones.
if (block === 8 || process.argv[6] === "compact") image = image.resize(outW, outH, {fit: "fill"});
const options = process.argv[6] === "compact" ? {quality:87,alphaQuality:100,effort:3} : block === 8 && width > 2048
  ? {quality: 93, alphaQuality: 100, effort: 6}
  : {lossless: true, effort: 6};
process.stdout.write(await image.webp(options).toBuffer());
"""
    webp = subprocess.run(["node", "--input-type=module", "-e", encode, str(w), str(h), str(block), *map(str, size), "compact" if compact else "original"],
                          input=pixels, stdout=subprocess.PIPE, cwd=ROOT, check=True).stdout
    return webp, *size


def animation(data, width, height, card, still=None, sequence=False, teams=None, omit_children=(), still_frames=None):
    # This split uses size-prefixed FlatBuffers and a single matrix bank.
    buf = decompress(data)

    def unpack(fmt, offset):
        return unpack_from("<" + fmt, buf, offset)

    def u32(p):
        return unpack("I", p)[0]

    def u16(p):
        return unpack("H", p)[0]

    def ptr(p):
        return p + u32(p)

    def fields(p):
        table = p - unpack("i", p)[0]
        return [p + u16(i) if u16(i) else 0 for i in range(table + 4, table + u16(table), 2)]

    def vector(p):
        start = ptr(p)
        return [ptr(start + 4 + 4*i) for i in range(u32(start))]

    pos, roots = 0, []
    while pos < len(buf) - 4:
        roots.append(ptr(pos + 4))
        pos += 4 + u32(pos)
    tables = fields(roots[0])
    strings = [buf[x+4:x+4+u32(x)].decode() for x in vector(tables[0])]
    parts, vertices = ptr(tables[4]) + 4, ptr(tables[5]) + 4
    bank = fields(vector(tables[6])[0])
    matrices, colors = ptr(bank[0]) + 4 if bank else None, ptr(bank[1]) + 4 if len(bank)>1 else None
    shapes, clips, frames, seen = {}, {}, [], {}
    for record in vector(fields(roots[3])[0]):
        f = fields(record)
        key = u16(f[0]) if f[0] else 0
        shapes[key] = []
        for index in range(u32(ptr(f[1]))):
            bank_id, sheet, count, offset = unpack("4I", ptr(f[1]) + 4 + 16*index)
            require(bank_id == 0, "Unexpected sheet layout")
            if not isinstance(still, set) and sequence != "multisheet":
                sheet = 0  # Existing single-atlas importers.
            # Native strips become convex perimeters for the renderer's triangle fan.
            order = [*range(0, count, 2), *reversed(range(1, count, 2))]
            points = [unpack("ffHH", vertices + (offset+i)*12) for i in order]
            shapes[key].append({"sheet": sheet, "xy": [[round(x, 5), round(y, 5)] for x, y, _, _ in points],
                                "uv": [[round(u/65535, 7), round(v/65535, 7)] for _, _, u, v in points]})
    records, labels = {}, {}
    # Some shared controls are named instances inside a window, without
    # their own exported clip. Resolve requested parent/instance paths.
    instances = {}
    if isinstance(still, set):
        for path in still:
            parent, separator, instance = path.partition("/")
            if separator:
                instances.setdefault(parent, {})[instance] = path
    nested = {}
    for record in vector(fields(roots[4])[0]):
        f = fields(record)
        if teams and f[1] and strings[u32(f[1])] in teams:
            labels[strings[u32(f[1])]] = {strings[u32(ptr(f[8])+8+i*8)]: i for i in range(u16(f[3]))
                                            if u32(ptr(f[8])+8+i*8)}
        children = unpack(f"{u32(ptr(f[5]))}H", ptr(f[5]) + 4)
        if instances and f[1] and f[6]:
            requested = instances.get(strings[u32(f[1])])
            if requested:
                names = unpack(f"{u32(ptr(f[6]))}I", ptr(f[6]) + 4)
                for child, index in zip(children, names):
                    path = requested.get(strings[index])
                    if path:
                        require(nested.setdefault(path, child) == child, "Ambiguous control " + path)
        cursor = u32(f[9]) if f[9] else 0
        timeline = []
        for frame in range(u16(f[3])):
            count = u32(ptr(f[8]) + 4 + frame*8)
            parts_in_frame = []
            for _ in range(count):
                child, matrix, color = unpack("3H", parts + 2*cursor)
                cursor += 3
                parts_in_frame.append((children[child], matrix, color))
            timeline.append(parts_in_frame)
        records[u16(f[0])] = (strings[u32(f[1])] if f[1] else "", buf[f[2]], timeline)

    def transform(outer, inner):
        a, b, c, d, tx, ty = outer
        e, f, g, h, x, y = inner
        return (a*e+c*f, b*e+d*f, a*g+c*h, b*g+d*h, a*x+c*y+tx, b*x+d*y+ty)

    def expand(key, tick, parent=None, tint=None):
        # Flatten nested timelines once at import, including the projectile's
        # separate fire and glow tracks. All nested tracks here share 30 fps.
        timeline = records[key][2]
        for child, m, c in timeline[tick % len(timeline)]:
            matrix = unpack("6f", matrices + 24*m) if m != 65535 else (1, 0, 0, 1, 0, 0)
            if parent:
                matrix = transform(parent, matrix)
            color = unpack("7B", colors + 7*c) if c != 65535 else (0, 0, 0, 255, 255, 255, 255)
            if tint:
                color = tuple(tint[i] + color[i]*tint[i+4]/255 for i in range(3)) + tuple(
                    tint[i]*color[i]/255 for i in range(3,7))
            if sequence == "multisheet" and not color[3]:
                continue
            if child in records:
                require(still or teams or (c == 65535 and parent is None), "Unexpected nested clip")
                if sequence == "multisheet":
                    if parent is None and child in omit_children:
                        continue
                    # Nested flashes start when the layer enters the timeline.
                    first = tick % len(timeline)
                    while first and any(k == child for k, _, _ in timeline[first-1]):
                        first -= 1
                    yield from expand(child, min(tick-first,len(records[child][2])-1), matrix, color)
                else:
                    yield from expand(child, tick, matrix)
            else:
                if (still or teams) and child not in shapes:  # text and layout spacers have no texture
                    continue
                require(child in shapes, "Missing child shape")
                yield (child, matrix, color)

    if still:
        exports = {name:key for key, (name, _, _) in records.items() if name}
        if isinstance(still, set):
            exports.update(nested)
            def sample_still(name, tick):
                key = exports[name]
                require(0 <= tick < len(records[key][2]), "Missing frame for " + name)
                return [(shape, matrix, color)
                        for child, matrix, color in expand(key, tick)
                        for shape in shapes[child]]
            result = {name: sample_still(name, 0) for name in sorted(still) if name in exports}
            for alias, (name, tick) in (still_frames or {}).items():
                result[alias] = sample_still(name, tick)
            return result
        key = exports[still]
        def sample(tick):
            return [(shape, matrix, color) for child, matrix, color in expand(key, tick)
                    for shape in shapes[child]]
        if sequence:
            return records[key][1], [sample(tick) for tick in range(len(records[key][2]))]
        return sample(0)

    exports = {name:key for key,(name,_,_) in records.items() if name}
    used = set()
    for key, (name, fps, timeline) in records.items():
        match = re.fullmatch(r"(?:healspirit|furnace_rework)_(red_)?(idle|run|attack|proyectile)1_([1-9])", name)
        length = len(timeline)
        start = 0
        if teams and name in teams:
            # Stationary exports use one timeline per side with labeled segments.
            marks = labels[name]
            start = marks.get("idle_start", 0)
            length = 1 + marks.get("idle_stop", marks.get("idle_end", length - 1))
            side = "blue" if name == teams[0] else "red"
            clip = f"{side}-idle-1"
        elif teams:
            action = re.fullmatch(r"(.+)_(idle|run|attack)1_([1-9][0-9]?)", name)
            if card == "evo-cannon" and action and action[2] != "idle":
                continue
            if not action or action[1] not in teams:
                continue
            side = "blue" if action[1] == teams[0] else "red"
            clip = f"{side}-{action[2]}-{action[3]}"
        elif match:
            red, action, direction = match.groups()
            if action == "proyectile":
                action = "projectile"
            clip = f"{'red' if red else 'blue'}-{action}-{direction}"
        elif card == "three-musketeers":
            squad = re.fullmatch(r"three_musketeer_(normal|strong|light)_(red_)?(idle1|run1|attack1|attack2)_([1-9])", name)
            if squad:
                member, red, action, direction = squad.groups()
                kind = "melee" if action == "attack2" else action[:-1]
                prefix = "" if member == "normal" else member + "-"
                clip = f"{'red' if red else 'blue'}-{prefix}{kind}-{direction}"
            elif name in ("vmc_3_musketeer_rework_melee_hit", "vmc_3_musketeer_rework_pjt_hit"):
                clip = "melee-hit" if "melee_hit" in name else "ranged-hit"
            else:
                continue
        elif name == "furnace_rework_projectile_01":
            clip = "blue-projectile-1"
            length = max(len(records[child][2]) for child, _, _ in timeline[0] if child in records)
        else:
            continue
        sequence = []
        clips[clip] = {"source": name, "fps": fps, "frames": sequence}
        if card == "evo-tesla":
            clips[clip]["labels"] = labels[name]
        for tick in range(start, length):
            parts_in_frame = tuple(expand(key, tick))
            if card == "evo-goblin-cage":
                parts_in_frame += tuple(expand(exports[name+"_top"], tick))
            if card == "tower-chef":
                lower = exports[name.replace("Chef_top", "Chef_bot")]
                parts_in_frame = tuple(expand(lower,tick)) + parts_in_frame
            if card == "tower-cannoneer":
                parts_in_frame += tuple(expand(exports["Cannoneer_Bottom"],tick))
            # The two one-shot effects end in empty hold frames. End their
            # lifetime at the last visible frame and avoid blank geometry.
            if not parts_in_frame and clip in ("melee-hit", "ranged-hit"):
                require(tick > 0 and not any(timeline[tick:]), "Nonterminal impact gap")
                break
            if parts_in_frame not in seen:
                seen[parts_in_frame] = len(frames)
                used.update(shape for shape, _, _ in parts_in_frame)
                frames.append([{"shape": shape, "matrix": matrix, "color": color}
                               for shape, matrix, color in parts_in_frame])
            sequence.append(seen[parts_in_frame])
    if teams and teams[0]==teams[1]:
        for clip,record in list(clips.items()):
            clips[clip.replace("blue-","red-")]=record
    if card == "three-musketeers":
        require(len(clips) == 218, "Check squad variants and impact animations")
    shapes = {k: v for k, v in shapes.items() if k in used}
    xs, ys = [], []
    idle=clips.get("blue-idle-9") or clips["blue-idle-1"]
    for part in frames[idle["frames"][0]]:
        a, b, c, d, tx, ty = part["matrix"]
        for x, y in shapes[part["shape"]][0]["xy"]:
            xs.append(a*x + c*y + tx)
            ys.append(b*x + d*y + ty)
    return {"version": 2, "textures": [{"file": f"{card}-0.webp", "width": width, "height": height}],
            "bounds": [min(xs), min(ys), max(xs), max(ys)], "anchor": [0, 12] if card in ("furnace", "three-musketeers") else [(min(xs)+max(xs))/2, max(ys)-2],
            "shapes": shapes, "clips": clips, "frames": frames}


def extract(pack):
    manifest = ANIMATIONS + "manifest.json"
    sprites = json.loads((ROOT / manifest).read_text())
    current = {item[0] for item in TROOPS}
    sprites["files"] = [r for r in sprites["files"] if r["id"] not in current]
    output = {}
    for card, source, face, portrait_id, label in TROOPS:
        sc, atlas = f"sc/{source}.sc", f"sc/{source}_0.sctx"
        icon = f"image/chr/{face}.sctx"
        inputs = {path: pack.read(path) for path in (sc, atlas, icon)}
        sheet, width, height = texture(inputs[atlas], 8)
        portrait = texture(inputs[icon], 4)[0]
        data = animation(inputs[sc], width, height, card)
        encoded = json.dumps(data, separators=(",", ":")).encode()
        row = {"id": card, "source": source, "metadataSha256": sha256(inputs[sc]).hexdigest(),
               "dataSha256": sha256(encoded).hexdigest(),
               "textures": [{"file": f"{card}-0.webp", "sha256": sha256(sheet).hexdigest(),
                             "originalSha256": sha256(inputs[atlas]).hexdigest()}],
               "shapes": len(data["shapes"]), "clips": len(data["clips"]),
               "frames": sum(len(c["frames"]) for c in data["clips"].values()),
               "uniqueFrames": len(data["frames"])}
        reference = {"version": VERSION, "fingerprintSha256": FINGERPRINT,
                     "inputs": {path: sha256(raw).hexdigest() for path, raw in inputs.items()},
                     "portraitSha256": sha256(portrait).hexdigest(), "sprite": row}
        sprites["files"].append(row)
        output[ANIMATIONS + card + ".json"] = encoded
        output[ANIMATIONS + card + "-0.webp"] = sheet
        output[f"public/assets/ui/cards/portrait-{portrait_id}.webp"] = portrait
        output[f"reference/client/apk-{label}-art.json"] = (json.dumps(reference, indent=2)+"\n").encode()
    output[manifest] = (json.dumps(sprites, indent=2)+"\n").encode()
    return output


if __name__ == "__main__":
    run(extract, __doc__)
