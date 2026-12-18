"""Read Trophy Road emote animation strips and sounds from the supplied package."""
import csv
import io
import json
import lzma
import runpy
from struct import unpack_from
import subprocess
import texture2ddecoder
from lib.apk import ROOT, require, run

sc = runpy.run_path(str(ROOT / "scripts/import-apk-sprites.py"))


def extract(pack):
    raw = pack.read("csv_logic/emotes.csv")
    source = lzma.decompress(raw[:9]+bytes(4)+raw[9:], format=lzma.FORMAT_ALONE,
                             memlimit=64 << 20).decode("utf-8-sig")
    rewards=json.loads((ROOT/"src/game/apk-collection.json").read_text())["rewards"]
    awards={r["key"]:r["at"] for r in rewards if r["kind"]=="emote"}
    files,meta={},{}
    for row in csv.DictReader(io.StringIO(source)):
        label=row["HumanReadableName"]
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
        files[f"public/assets/audio/{key}.ogg"]=pack.read(row["SfxFile"])
        meta[label]=dict(at=milestone,file=key,frames=len(frames),fps=fps)
    require(len(meta)==len(awards)==3,"Missing reward emote")
    files["src/game/apk-reactions.json"]=json.dumps(meta,indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract,__doc__)
