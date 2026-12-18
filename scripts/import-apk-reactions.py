"""Read starter emote buttons and Trophy Road emote animation strips and sounds from the supplied package."""
import csv
import io
import json
import lzma
import runpy
from struct import unpack_from
import subprocess
import texture2ddecoder
from lib.apk import ROOT, require, run

fields = runpy.run_path(str(ROOT / "scripts/import-apk-fields.py"))
sc = fields["sc"]
starters = {
    "Smiling King (Starter Emote)": "laugh",
    "King Thumbs Up (Starter Emote)": "thumbs",
    "Crying King (Starter Emote)": "cry",
    "Angry King (Starter Emote)": "angry",
}


def thumbnail(pack, library, clip, block, tick=0):
    layers = sc["animation"](pack.read(library), 0, 0, None, still={clip},
                             still_frames={"portrait": (clip, tick)})["portrait"]
    sheets = sorted({shape["sheet"] for shape, _, _ in layers})
    parts = [(dict(shape, sheet=sheets.index(shape["sheet"])), matrix, color)
             for shape, matrix, color in layers]
    png = fields["rasterize"](pack, [(library, i) for i in sheets], parts, block=block)
    return subprocess.run(["node", "--input-type=module", "-e", """
      import sharp from 'sharp';
      import { readFileSync } from 'node:fs';
      process.stdout.write(await sharp(readFileSync(0)).resize(160).webp({quality: 95}).toBuffer());
    """], cwd=ROOT, input=png, capture_output=True, check=True).stdout


def extract(pack):
    raw = pack.read("csv_logic/emotes.csv")
    source = lzma.decompress(raw[:9]+bytes(4)+raw[9:], format=lzma.FORMAT_ALONE,
                             memlimit=64 << 20).decode("utf-8-sig")
    rewards=json.loads((ROOT/"src/game/apk-collection.json").read_text())["rewards"]
    awards={r["key"]:r["at"] for r in rewards if r["kind"]=="emote"}
    files,meta={},{}
    files["public/assets/ui/emotes/cell.webp"] = thumbnail(pack, "sc/ui.sc", "emote_kb_emote", 6)
    owned = set()
    for row in csv.DictReader(io.StringIO(source)):
        label=row["HumanReadableName"]
        if row["DefaultOwned"] == "True":
            require(label in starters, "Unknown starter emote " + label)
            owned.add(label)
            clip = "emote" + str(int(row["IndexLo"]) + 1)
            files[f"public/assets/ui/emotes/king-{starters[label]}.webp"] = thumbnail(pack, row["ScFile"], clip, 8)
        if label not in awards:
            continue
        milestone=awards[label]
        file=row["ScFile"]
        name="emote"+str(int(row["IndexLo"])+1)
        data=pack.read(file[:-3]+"_0.sctx")
        header=unpack_from("<I",data)[0]+4
        w,h=unpack_from("<HH",data,header+28)
        pixels=bytearray(texture2ddecoder.decode_astc(sc["decompress"](data),w,h,8,8))
        pixels[::4],pixels[2::4]=pixels[2::4],pixels[::4]
        fps,frames=sc["animation"](pack.read(file),w,h,None,still=name,sequence=True)
        require(len(frames)>1 and fps>0,"Invalid emote frames")
        payload=json.dumps([w,h,None,frames]).encode()+b"\n"+pixels
        key=f"road-{milestone}"
        files[f"public/assets/ui/emotes/{key}.webp"]=subprocess.run(
            ["node","scripts/render-apk-icon.mjs"],cwd=ROOT,input=payload,
            stdout=subprocess.PIPE,check=True).stdout
        files[f"public/assets/ui/emotes/{key}-thumb.webp"] = thumbnail(pack, file, name, 8, 36)
        files[f"public/assets/audio/{key}.ogg"]=pack.read(row["SfxFile"])
        meta[label]=dict(at=milestone,file=key,frames=len(frames),fps=fps)
    require(owned == set(starters), "Missing starter emote")
    require(len(meta)==len(awards)==3,"Missing reward emote")
    files["src/game/apk-reactions.json"]=json.dumps(meta,indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract,__doc__)
