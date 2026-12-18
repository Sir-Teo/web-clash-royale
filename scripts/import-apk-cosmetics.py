"""Export both layers of the three collector banners and the tower skin."""
import json
import runpy
import subprocess
from struct import unpack_from
import texture2ddecoder
from lib.apk import ROOT, require, run

fields = runpy.run_path(str(ROOT / "scripts/import-apk-fields.py"))
sc = fields["sc"]
base = "public/assets/collection/"


def texture(pack, file):
    data = pack.read(file[:-3]+"_0.sctx")
    header = unpack_from("<I", data)[0]+4
    w,h = unpack_from("<HH", data, header+28)
    raw = sc["decompress"](data)
    require(len(raw) == ((w+7)//8)*((h+7)//8)*16, "Unexpected ASTC size")
    pixels = bytearray(texture2ddecoder.decode_astc(raw,w,h,8,8))
    pixels[::4],pixels[2::4] = pixels[2::4],pixels[::4]
    return w,h,pixels


def extract(pack):
    files = {}
    track = json.loads((ROOT / "src/game/apk-collection.json").read_text())["track"]
    banners = {r["Name"]:r for r in fields["records"](pack,"banners")}
    texts = {r[0]: r[1] for r in fields["rows"](pack, "csv_client/texts.csv") if len(r) > 1}
    metadata = {}
    for reward in track:
        if reward["kind"] != "banner":
            continue
        key = reward["key"]
        row = banners[key]
        file = row["AssetScFile"]
        w,h,pixels = texture(pack,file)
        parts = sc["animation"](pack.read(file), w,h,None,still=row["AssetExportName"])
        if row["Type"] == "Foreground":
            # Use the painted layer without the solid-colour animation masks.
            # Fit into the right side of the banner, clear of the player name.
            shape,(a,b,c,d,x,y),color = parts[0]
            parts = [(shape,(a*.7,b*.7,c*.7,d*.7,152+x*.7,5+y*.7),color)]
        meta = json.dumps([w,h,parts,None,"banner"]).encode()
        files[base+key+".webp"] = subprocess.run(
            ["node","scripts/render-apk-icon.mjs"],cwd=ROOT,input=meta+b"\n"+pixels,
            stdout=subprocess.PIPE,check=True).stdout
        metadata[key] = dict(slot=row["Type"].lower(),
                             title=texts[row["TID"]])
    skin = next(r for r in track if r["kind"] == "skin")
    tower = next(r for r in fields["records"](pack,"tower_skin_sets_base")
                if r["Id"] == skin["key"])
    require(skin["key"] == "1057" and len(metadata)==6, "Unexpected collector rewards")
    file = tower["SC"]
    metadata[skin["key"]] = dict(slot="skin",title=texts[tower["TID"]])
    files["src/game/apk-cosmetics.json"] = (json.dumps(metadata,indent=2)+"\n").encode()
    w,h,pixels = texture(pack,file)
    preview = sc["animation"](pack.read(file),w,h,None,still="high_res_towerskin")
    require(preview, "Missing collector skin preview")
    files[base+"1057-preview.png"] = subprocess.run(
        ["node","scripts/render-apk-icon.mjs"], cwd=ROOT,
        input=json.dumps([w,h,preview]).encode()+b"\n"+pixels,
        stdout=subprocess.PIPE, check=True).stdout
    # Replace only the shell polygons. Keep the original King, turret,
    # activation tracks and Tower Princess independently animated.
    shapes = {}
    for key,clip in [(157,"kingtower_blue"),(3,"princesstower_blue"),(1,"princesstower_blue_top"),
                     (156,"kingtower_red"),(2,"princesstower_red"),(0,"princesstower_red_top")]:
        parts = sc["animation"](pack.read(file),w,h,None,still=clip)
        shapes[key] = []
        for shape,(a,b,c,d,tx,ty),color in parts:
            require(list(color)==[0,0,0,255,255,255,255], "Unexpected skin color transform")
            points = [[a*x+c*y+tx,b*x+d*y+ty] for x,y in shape["xy"]]
            shapes[key].append(dict(sheet=1,xy=points,uv=shape["uv"]))
    files["src/render/collector-shells.json"] = (json.dumps(shapes,indent=2)+"\n").encode()
    encode = """import sharp from 'sharp'; import {readFileSync} from 'node:fs';
const [width,height]=process.argv.slice(1).map(Number);
process.stdout.write(await sharp(readFileSync(0),{raw:{width,height,channels:4}})
.webp({quality:95}).toBuffer());"""
    files[base+"1057.webp"] = subprocess.run(
        ["node","--input-type=module","-e",encode,str(w),str(h)],input=pixels,
        cwd=ROOT,stdout=subprocess.PIPE,check=True).stdout
    return files


if __name__ == "__main__":
    run(extract,__doc__)
