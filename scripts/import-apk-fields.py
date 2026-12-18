"""Bake the first frame of the package's solo ladder and training backgrounds."""
import csv
import io
import json
import lzma
import runpy
import subprocess
from struct import unpack_from
import texture2ddecoder
from lib.apk import ROOT, require, run

sc = runpy.run_path(str(ROOT / "scripts/import-apk-sprites.py"))


def rows(pack, name):
    raw = pack.read(name)
    text = lzma.decompress(raw[:9]+bytes(4)+raw[9:], format=lzma.FORMAT_ALONE,
                           memlimit=64 << 20).decode("utf-8-sig")
    return list(csv.reader(io.StringIO(text)))


def records(pack, name):
    header, _, *lines = rows(pack, "csv_logic/"+name+".csv")
    return [dict(zip(header, line)) for line in lines]


# Some location objects reference clips exported in a different SC package.
LIBRARIES = {
    "crowd_": "level_decos", "goblin_": "level_goblin_arena",
    "training_": "arena_training", "royal_": "level_royal_arena",
    "jungle_": "level_jungle_arena", "pancake_": "level_pancakes_arena_dl",
    "electric_": "level_electric_arena", "heist_": "level_heist_arena_dl",
    "lunar_": "level_lunar_arena_dl", "spooky_": "level_spooky_arena",
    "forbidden_": "level_forbidden_arena_dl", "tomb_": "level_tomb_arena_dl",
}


def render(pack, file, name, objects):
    placements = []
    current = None
    for row in objects:
        if len(row) < 4:
            continue
        if row[1]:
            current = row[1]
        elif current and (row[2] or row[3]) and (row[2] or "0").lstrip("-").isdigit():
            x,y = int(row[2] or 0)/1000, int(row[3] or 0)/1000
            if -18 < x < 36 and -16 < y < 48 and not current.startswith("foldable"):
                placements.append((y,x,current))
    missing = {name, *(item[2] for item in placements)}
    exports = {}
    sources = []
    for prefix, library in [("",file)] + [(k, "sc/"+v+".sc") for k,v in LIBRARIES.items()]:
        query = {key for key in missing if key.startswith(prefix)}
        if not query or (prefix and library == file):
            continue
        clips = sc["animation"](pack.read(library), 0, 0, None, still=query)
        for clip, pieces in clips.items():
            exports[clip] = []
            for shape,mat,color in pieces:
                source = (library,shape["sheet"])
                if source not in sources:
                    sources.append(source)
                exports[clip].append((dict(shape,sheet=sources.index(source)),mat,color))
        missing.difference_update(clips)
    if missing:
        print(file, "unresolved decorations:", ", ".join(sorted(missing)))
    parts = list(exports[name])
    for y,x,clip in sorted(placements):
        for shape,(a,b,c,d,tx,ty),color in exports.get(clip, []):
            parts.append((shape,(a,b,c,d,tx+(x-9)*30,ty+y*24),color))
    require(parts, "Empty field "+name)
    return rasterize(pack, sources, parts, True)


def rasterize(pack, sources, parts, field=False, frames=None, zoom=1, block=8):
    # Stack sheets vertically and remap UVs into the combined buffer.
    sheets = []
    for library,index in sources:
        data = pack.read(library[:-3]+f"_{index}.sctx")
        header = unpack_from("<I", data)[0]+4
        w, h = unpack_from("<HH", data, header+28)
        raw = sc["decompress"](data)
        require(len(raw) == ((w+block-1)//block)*((h+block-1)//block)*16, "Unexpected field ASTC size")
        sheets.append((w, h, texture2ddecoder.decode_astc(raw, w, h, block, block)))
    width = max(w for w,h,p in sheets)
    height = sum(h for w,h,p in sheets)
    pixels = bytearray(width*height*4)
    offsets = []
    y = 0
    for w,h,rgba in sheets:
        offsets.append(y)
        for line in range(h):
            dst = (y+line)*width*4
            pixels[dst:dst+w*4] = rgba[line*w*4:(line+1)*w*4]
        y += h
    pixels[::4], pixels[2::4] = pixels[2::4], pixels[::4]
    def layers(parts):
        result = []
        for shape, matrix, color in parts:
            index = shape["sheet"]
            w,h,_ = sheets[index]
            uv = [[u*w/width,(v*h+offsets[index])/height] for u,v in shape["uv"]]
            result.append((dict(shape, uv=uv), matrix, color))
        return result
    sequence = [layers(frame) for frame in frames] if frames else None
    meta = json.dumps([width,height,layers(parts),sequence,field,zoom]).encode()
    return subprocess.run(["node","scripts/render-apk-icon.mjs"], cwd=ROOT,
                          input=meta+b"\n"+pixels, stdout=subprocess.PIPE, check=True).stdout


def extract(pack):
    locations = {r["Name"]:r for r in records(pack, "locations")}
    files = {}
    for r in records(pack, "arenas"):
        if not r["IsInUse"] or r["Name"] != r["ChestArena"]:
            continue
        location = locations[r["PvpLocation"]]
        layout = rows(pack, location["FileName"])
        _,file,name,*_ = layout[3]
        files[f'public/assets/fields/arena{int(r["Arena"])}.webp'] = render(pack,file,name,layout[5:])
    require(len(files)==33, "Missing ladder fields")
    return files


if __name__ == "__main__":
    run(extract, __doc__)
