"""Extract the dedicated Hero spell definitions and action clocks."""
import csv
import io
import json
import lzma
import re
import runpy
from lib.apk import ROOT, require, run


def extract(pack):
    def read(path):
        data = pack.read(path)
        return lzma.decompress(data[:9]+bytes(4)+data[9:], format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode("utf-8-sig")

    mapping = json.loads((ROOT/"reference/client/apk-card-manifest.json").read_text())["rows"]
    mapping.update(json.loads((ROOT/"src/game/apk-extra-roster.json").read_text())["mapping"])
    ids = {v:k for k,v in mapping.items()}
    texts = {r["Name"]:r["EN"].replace("\\n"," ") for r in
             csv.DictReader(io.StringIO(read("csv_client/texts.csv")))}
    heroes = {}
    files = {}
    sc = runpy.run_path(str(ROOT / "scripts/import-apk-sprites.py"))
    for path in sorted(pack.hashes):
        if not path.startswith("csv_logic/characters/hero_form/") or not path.endswith("_hero_spell.toml"):
            continue
        spell = read(path)
        key = ids[re.search(r"\[SPELL_HERO\.(\w+)_hero\]", spell, re.I)[1]]
        icon = re.search(r"IconSWF='([^']+)'", spell)[1]
        clip = re.search(r"IconFile='([^']+)'", spell)[1]
        parts = sc["animation"](pack.read(icon), 0, 0, None, still={clip})[clip]
        # Some portraits trim the transparent corners with an octagon.
        u, v = zip(*parts[0][0]["uv"])
        require(len(parts) == 1 and parts[0][0]["sheet"] == 0 and
                min(u) == min(v) == 0 and max(u) > .995 and max(v) == 1,
                "Hero card no longer fills its texture")
        face, w, h = sc["texture"](pack.read(icon[:-3]+"_0.sctx"), 8)
        require((w,h) == (197,250), "Unexpected Hero card dimensions")
        files["public/assets/ui/cards/portrait-hero-"+key+".webp"] = face
        unit = read(path.replace("_spell.toml",".toml"))
        section = re.search(r"\[ABILITY\.[^\]]+\]([^\[]+)",unit,re.I)[1]
        fields = dict(re.findall(r"^ *(\w+)='?([^'\n]+)",section,re.M))
        heroes[key] = dict(name=texts[fields["TID"]], description=texts[fields["TID_INFO"]],
                           cost=int(fields["ManaCost"]), cast=int(fields["CastTime"]),
                           trigger=int(fields["TriggerDelay"]), charges=int(fields["MaxCharges"]))
    require(len(heroes)==18,"Hero spell count changed")
    files["src/game/apk-heroes.json"] = json.dumps(heroes,indent=2,ensure_ascii=False)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)
