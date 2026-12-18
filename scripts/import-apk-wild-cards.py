"""Render the five rarity-specific Wild Card icons declared by consumables.csv."""
import json
import runpy
from hashlib import sha256
from lib.apk import ROOT, require, run

fields = runpy.run_path(str(ROOT/"scripts/import-apk-fields.py"))


def extract(pack):
    files, index = {}, {}
    cards = {r["Rarity"]:r for r in fields["records"](pack,"consumables")
             if r["Rarity"] and r["Name"] == "Wildcard"+r["Rarity"]}
    require(len(cards)==5, "Review Wild Card roster")
    libraries = {r["IconSWF"] for r in cards.values()}
    for library in libraries:
        clips = {r["IconExportNameHiRes"] for r in cards.values() if r["IconSWF"]==library}
        parts = fields["sc"]["animation"](pack.read(library),0,0,None,still=clips)
        for rarity,card in cards.items():
            clip = card["IconExportNameHiRes"]
            if clip not in clips:
                continue
            layers = parts[clip]
            sheets = sorted({shape["sheet"] for shape,_,_ in layers})
            require(layers, "Missing "+clip)
            png = fields["rasterize"](pack, [(library,i) for i in sheets],
                [(dict(shape,sheet=sheets.index(shape["sheet"])),m,c) for shape,m,c in layers])
            files["public/assets/ui/cards/wild-"+rarity.lower()+".png"] = png
            index[rarity] = dict(library=library, clip=clip, sha256=sha256(png).hexdigest())
    files["reference/client/apk-wild-cards.json"] = json.dumps(index,sort_keys=True,indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)
