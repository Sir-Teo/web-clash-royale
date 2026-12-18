"""Extract the dedicated Hero spell definitions and action clocks."""
import csv
import io
import json
import lzma
import re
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
    for path in sorted(pack.hashes):
        if not path.startswith("csv_logic/characters/hero_form/") or not path.endswith("_hero_spell.toml"):
            continue
        spell = read(path)
        key = ids[re.search(r"\[SPELL_HERO\.(\w+)_hero\]", spell, re.I)[1]]
        unit = read(path.replace("_spell.toml",".toml"))
        section = re.search(r"\[ABILITY\.[^\]]+\]([^\[]+)",unit,re.I)[1]
        fields = dict(re.findall(r"^ *(\w+)='?([^'\n]+)",section,re.M))
        heroes[key] = dict(name=texts[fields["TID"]], description=texts[fields["TID_INFO"]],
                           cost=int(fields["ManaCost"]), cast=int(fields["CastTime"]),
                           trigger=int(fields["TriggerDelay"]), charges=int(fields["MaxCharges"]))
    require(len(heroes)==18,"Hero spell count changed")
    return {"src/game/apk-heroes.json":json.dumps(heroes,indent=2,ensure_ascii=False)+"\n"}


if __name__ == "__main__":
    run(extract, __doc__)
