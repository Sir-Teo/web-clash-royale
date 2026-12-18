"""Extract directional troop animation tracks for the expanded SC5 roster."""
import json
import lzma
import re
import runpy
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from lib.apk import ROOT, require, run

sc = runpy.run_path(str(ROOT/"scripts/import-apk-sprites.py"))
prefix = sc["ANIMATIONS"]


def extract(pack):
    profiles = json.loads((ROOT/"src/game/apk-extra-profiles.json").read_text())
    cards = json.loads((ROOT/"src/game/apk-extra-roster.json").read_text())["cards"]
    sections = {}
    for key in sorted(pack.hashes):
        if key.startswith("csv_logic/characters/") and key.endswith(".toml"):
            raw = pack.read(key)
            text = lzma.decompress(raw[:9]+bytes(4)+raw[9:],format=lzma.FORMAT_ALONE,
                                   memlimit=64 << 20).decode("utf-8-sig")
            for section in re.split(r"^ *\[",text,flags=re.M):
                sections.setdefault(section.split("]")[0],section)
    tasks = []
    for card,profile in profiles["combat"].items():
        section = sections.get("CHARACTER."+profile["source"]) or sections.get("BUILDING."+profile["source"],"")
        fields = dict(re.findall(r"^ *(\w+)='([^']*)'",section,re.M))
        file = fields.get("FileName")
        if not file or file not in pack.hashes:
            continue
        teams = fields["BlueExportName"],fields["RedExportName"]
        tasks.append((card,file,teams))

    def convert(task):
        card,file,teams=task
        metadata=pack.read(file)
        original=pack.read(file[:-3]+"_0.sctx")
        sheet,w,h=sc["texture"](original,8,compact=True)
        data=sc["animation"](metadata,w,h,card,teams=teams)
        require(data["bounds"][3]>data["bounds"][1] and all(side+"-idle-1" in data["clips"] or side+"-run-1" in data["clips"] for side in ("blue","red")),"Missing clips "+card)
        for frame in data["frames"]:
            for part in frame:
                part["matrix"]=[round(n,5) for n in part["matrix"]]
        encoded=json.dumps(data,separators=(",",":")).encode()
        row=dict(id=card,source=file[3:-3],metadataSha256=sha256(metadata).hexdigest(),
                 dataSha256=sha256(encoded).hexdigest(),textures=[dict(file=card+"-0.webp",
                 sha256=sha256(sheet).hexdigest(),originalSha256=sha256(original).hexdigest())],
                 shapes=len(data["shapes"]),clips=len(data["clips"]),
                 frames=sum(len(c["frames"]) for c in data["clips"].values()),uniqueFrames=len(data["frames"]))
        return row,encoded,sheet

    manifest=prefix+"manifest.json"
    catalog=json.loads((ROOT/manifest).read_text())
    output,heights={},{}
    with ThreadPoolExecutor(max_workers=3) as pool:
        added=[]
        for row,encoded,sheet in pool.map(convert,tasks):
            card=row["id"]
            output[prefix+card+".json"]=encoded
            output[prefix+card+"-0.webp"]=sheet
            added.append(row)
            heights[card]=round(min(3.7,max(1.25,1.1+profiles["bodies"][card]["radius"]*2.25)),2)
    existing = [r for r in catalog["files"] if r["id"] not in heights]
    # Keep the three reworked families last for the base importer.
    reworked={t[0] for t in sc["TROOPS"]}
    catalog["files"]=[r for r in existing if r["id"] not in reworked]+added+[r for r in existing if r["id"] in reworked]
    sources={r["id"]:dict(source=r["source"],metadata=r["metadataSha256"],
                          atlas=r["textures"][0]["originalSha256"]) for r in added}
    output["reference/client/apk-unit-sources.json"]=json.dumps(sources,indent=2)+"\n"
    output[manifest]=json.dumps(catalog,indent=2)+"\n"
    output["src/render/apk-unit-heights.json"]=json.dumps(heights,indent=2)+"\n"
    return output


if __name__=="__main__":
    run(extract,__doc__)
