"""Render the Wild Card and Crystal icons declared by consumables.csv."""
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
    cards["Crystals"] = next(r for r in fields["records"](pack,"consumables") if r["Name"]=="BlingToken")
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
                [(dict(shape,sheet=sheets.index(shape["sheet"])),m,c) for shape,m,c in layers],
                block=6 if library == 'sc/ui.sc' else 8)
            if rarity == "Crystals":
                files["public/assets/ui/cards/crystals.png"] = png
                continue
            files["public/assets/ui/cards/wild-"+rarity.lower()+".png"] = png
            index[rarity] = dict(library=library, clip=clip, sha256=sha256(png).hexdigest())
    files["reference/client/apk-wild-cards.json"] = json.dumps(index,sort_keys=True,indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)
