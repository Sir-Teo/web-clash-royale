"""Extract competitive pair categories, Pick1 quotas and Classic event decks."""
import csv
import io
import json
import lzma
from lib.apk import ROOT, run, require


def extract(pack):
    def groups(name):
        data = pack.read("csv_logic/"+name+".csv")
        source = lzma.decompress(data[:9]+bytes(4)+data[9:], format=lzma.FORMAT_ALONE,
                                 memlimit=64 << 20).decode("utf-8-sig")
        rows = csv.DictReader(io.StringIO(source))
        next(rows)
        out = {}
        for row in rows:
            if row["Name"]:
                group = row["Name"]
                out[group] = []
            out[group].append(row)
        return out

    mapping = json.loads((ROOT/"reference/client/apk-card-manifest.json").read_text())["rows"]
    mapping.update(json.loads((ROOT/"src/game/apk-extra-roster.json").read_text())["mapping"])
    ids = {v:k for k,v in mapping.items()}
    sets = groups("spell_sets")
    draft = groups("draft_deck")["Draft_Competitive"]
    required = [r["RequiredSets"] for r in draft if r["RequiredSets"]]
    optional = [r["OptionalSets"] for r in draft if r["OptionalSets"]]
    quotas = {r["SpellSet"]:int(r["PickCount"]) for r in groups("pick_cards")["Pick1"]}
    def spells(rows):
        return [ids[r["Spells"]] for r in rows if r["Spells"] in ids]
    pools = {key:list(dict.fromkeys(spells(sets[key]))) for key in required+optional+list(quotas)}
    classic = {key[14:]:spells(rows) for key,rows in groups("predefined_decks").items()
               if key.startswith("Blind_Classic_") and len(set(spells(rows)))==len(spells(rows))==8}
    require(len(required)==5 and len(optional)==4 and sum(quotas.values())==36 and len(classic)>=2,
            "Unexpected draft definitions")
    require(all(len(pool)>=quotas.get(key,2) for key,pool in pools.items()),"Insufficient choices")
    return {"src/game/apk-drafts.json":json.dumps(dict(required=required,optional=optional,quotas=quotas,
            pools=pools,classic=classic),indent=2)+"\n"}


if __name__ == "__main__":
    run(extract, __doc__)
