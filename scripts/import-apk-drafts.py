"""Extract competitive pair categories, Mega Draft quotas and Classic event decks."""
import csv
import io
import json
import lzma
from lib.apk import ROOT, run, require


def extract(pack):
    def read(path):
        data = pack.read(path)
        source = lzma.decompress(data[:9]+bytes(4)+data[9:], format=lzma.FORMAT_ALONE,
                                 memlimit=64 << 20).decode("utf-8-sig")
        rows = csv.DictReader(io.StringIO(source))
        next(rows)
        return rows

    def groups(name):
        rows = read("csv_logic/"+name+".csv")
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
    modes = groups("game_modes_base")
    pick = modes["PickMode"][0]
    require(pick["DeckSelection"]=="Pick" and pick["PickModeCompetitivePattern"].lower()=="true",
            "Unexpected Mega Draft selection")
    quotas = {r["SpellSet"]:int(r["PickCount"]) for r in groups("pick_cards")[pick["PickData"]]}
    def spells(rows):
        return [ids[r["Spells"]] for r in rows if r["Spells"] in ids]
    pools = {key:list(dict.fromkeys(spells(sets[key]))) for key in required+optional+list(quotas)}
    predefined = groups("predefined_decks")
    classic = {key[14:]:spells(rows) for key,rows in predefined.items()
               if key.startswith("Blind_Classic_") and len(set(spells(rows)))==len(spells(rows))==8}
    friendly = [r["PredefinedDecks"].removeprefix("Blind_Classic_") for r in modes["ClassicDecks_Friendly"]]
    require(len(set(friendly))==len(friendly)==9 and all(key in classic for key in friendly),
            "Unexpected Classic Decks rotation")
    texts = {row["Name"]:row["EN"] for row in read("csv_client/texts.csv")}
    descriptions = {key:texts[modes[name][0]["DescriptionTID"]] for key,name in
                    (("draft","DraftMode"), ("picks","PickMode"), ("classic","ClassicDecks_Friendly"))}
    names = {key:texts[predefined["Blind_Classic_"+key][0]["TID"]] for key in classic}
    require(all(names.values()) and len(set(map(tuple,classic.values())))==len(names),
            "Missing or ambiguous Classic deck title")
    require(len(required)==5 and len(optional)==4 and sum(quotas.values())==36 and len(classic)>=2,
            "Unexpected draft definitions")
    require(all(len(pool)>=quotas.get(key,2) for key,pool in pools.items()),"Insufficient choices")
    return {"src/game/apk-drafts.json":json.dumps(dict(required=required,optional=optional,quotas=quotas,
            pools=pools,classic=classic,classicNames=names,friendly=friendly,descriptions=descriptions),indent=2)+"\n"}


if __name__ == "__main__":
    run(extract, __doc__)
