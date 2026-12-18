"""Rasterize the first frame of ladder arena icons from SC5 and ASTC."""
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
    raw = pack.read("csv_logic/arenas.csv")
    source = lzma.decompress(raw[:9]+bytes(4)+raw[9:], format=lzma.FORMAT_ALONE,
                             memlimit=64 << 20).decode("utf-8-sig")
    rows = csv.DictReader(io.StringIO(source))
    next(rows)
    files = {}
    sheets = {}
    for r in rows:
        if not r["IsInUse"] or not r["ChestArena"] or r["Name"] != r["ChestArena"] or not int(r["Arena"] or 0):
            continue
        number, file, name = int(r["Arena"]), r["IconSWF"], r["IconExportName"]
        if file not in sheets:
            data = pack.read(file[:-3]+"_0.sctx")
            header = unpack_from("<I",data)[0]+4
            w,h = unpack_from("<HH",data,header+28)
            pixels = bytearray(texture2ddecoder.decode_astc(sc["decompress"](data),w,h,8,8))
            pixels[::4],pixels[2::4] = pixels[2::4],pixels[::4]
            sheets[file] = (w,h,pixels)
        w,h,pixels=sheets[file]
        parts = sc["animation"](pack.read(file),w,h,None,still=name)
        require(len(parts)>0, "Missing arena art "+name)
        meta=json.dumps([w,h,parts]).encode()
        files[f"public/assets/ladder/arena{number}.png"]=subprocess.run(
            ["node","scripts/render-apk-icon.mjs"],cwd=ROOT,input=meta+b"\n"+pixels,
            stdout=subprocess.PIPE,check=True).stdout
    require(len(files)==32,"Unexpected ladder length")
    return files


if __name__ == "__main__":
    run(extract,__doc__)
