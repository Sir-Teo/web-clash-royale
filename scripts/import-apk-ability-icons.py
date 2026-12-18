"""Render the ability buttons declared by all nine Champions and eighteen Heroes."""
import csv
import io
import json
import lzma
import re
import runpy
from hashlib import sha256
from lib.apk import ROOT, require, run

fields = runpy.run_path(str(ROOT / "scripts/import-apk-fields.py"))


def extract(pack):
    def read(path):
        data = pack.read(path)
        return lzma.decompress(data[:9]+bytes(4)+data[9:], format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode("utf-8-sig")

    cards = json.loads((ROOT / "reference/client/apk-card-manifest.json").read_text())["rows"]
    cards.update(json.loads((ROOT / "src/game/apk-extra-roster.json").read_text())["mapping"])
    keys = {name:key for key,name in cards.items()}
    champions = json.loads((ROOT / "src/game/apk-interactions.json").read_text())["casts"]
    heroes = json.loads((ROOT / "src/game/apk-heroes.json").read_text())
    sources = {key:"csv_logic/characters/"+key.replace("-","_")+".toml" for key in champions}
    for path in sorted(pack.hashes):
        if path.startswith("csv_logic/characters/hero_form/") and path.endswith("_hero_spell.toml"):
            source = re.search(r"\[SPELL_HERO\.(\w+)_hero\]", read(path), re.I)[1]
            sources[keys[source]] = path.replace("_spell.toml",".toml")
    require(sources.keys() == heroes.keys() | champions.keys() and len(sources)==27,
            "Ability icon roster changed")
    texts = {row["Name"]:row["EN"].replace("\\n"," ") for row in
             csv.DictReader(io.StringIO(read("csv_client/texts.csv")))}
    files, manifest, labels = {}, {}, {}
    for key,path in sorted(sources.items()):
        unit = read(path)
        if key in champions:
            ability = re.search(r"\[ABILITY\.[^\]]+\]([^\[]+)",unit,re.I)[1]
            fields_by_name = dict(re.findall(r"^ *(\w+)='?([^'\n]+)",ability,re.M))
            cost = int(fields_by_name["ManaCost"])
            require(cost == champions[key]["cost"], "Refresh Champion settings for "+key)
            labels[key] = dict(name=texts[fields_by_name["TID"]],
                               description=texts[fields_by_name["TID_INFO"]],cost=cost)
        # PopoverIconExportName may refer to a placeholder for another card.
        library = re.search(r"^ *IconSWF='([^']+)'",unit,re.M)[1]
        clip = re.search(r"^ *IconExportName='([^']+)'",unit,re.M)[1]
        parts = fields["sc"]["animation"](pack.read(library),0,0,None,still={clip})[clip]
        sheets = sorted({shape["sheet"] for shape, _, _ in parts})
        layers = [(dict(shape,sheet=sheets.index(shape["sheet"])),matrix,color)
                  for shape,matrix,color in parts]
        require(layers,"Missing icon "+key)
        png = fields["rasterize"](pack,[(library,i) for i in sheets],layers)
        files["public/assets/ui/abilities/"+key+".png"] = png
        manifest[key] = dict(source=path,library=library,clip=clip,sheets=sheets,
                             sha256=sha256(png).hexdigest())
    files["src/game/apk-champions.json"] = json.dumps(labels,indent=2,ensure_ascii=False)+"\n"
    files["reference/client/apk-ability-icons.json"] = json.dumps(manifest,indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)
