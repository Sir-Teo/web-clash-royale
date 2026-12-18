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
    rotations = {}
    events = {}
    for key,mode,count in [("friendly","ClassicDecks_Friendly",9), ("second","ClassicDecks2_Friendly",6),
                           ("champions","ClassicDecks_Champion_Friendly",10),
                           ("helsinki","ClassicDecks_Helsinki2016",5), ("kings","ClassicDecks_KingsCup1",4),
                           ("evolution","ClassicDecks_Evo",15)]:
        keys = [r["PredefinedDecks"] for r in modes[mode]]
        for deck in keys:
            if not deck.startswith("Blind_Classic_"):
                events[deck] = spells(predefined[deck])
        rotations[key] = [deck.removeprefix("Blind_Classic_") for deck in keys]
        require(len(set(keys))==len(keys)==count and all(k in classic or k in events for k in rotations[key]),
                "Unexpected Classic Decks rotation: "+mode)
    require(all(len(deck)==len(set(deck))==8 for deck in events.values()), "Incomplete tournament deck")
    supported = json.loads((ROOT/"src/game/apk-evolutions.json").read_text())["cycles"]
    evolutions = {}
    for deck in rotations["evolution"]:
        forms = [ids[row["Spells"]] for row in predefined[deck] if row["CardForm"]=="EvoForm"]
        require(len(forms)==1 and forms[0] in supported and forms[0] in events[deck],
                "Unexpected Evolution assignment: "+deck)
        evolutions[deck] = forms[0]
    texts = {row["Name"]:row["EN"] for row in read("csv_client/texts.csv")}
    descriptions = {key:texts[modes[name][0]["DescriptionTID"]] for key,name in
                    (("draft","DraftMode"), ("picks","PickMode"), ("classic","ClassicDecks_Friendly"))}
    names = {key:texts[predefined["Blind_Classic_"+key][0]["TID"]] for key in classic}
    eventNames = {key:texts[predefined[key][0]["TID"]] for key in events}
    require(all(names.values()) and all(eventNames.values()) and
            len(set(map(tuple,[*classic.values(),*events.values()])))==len(names)+len(eventNames),
            "Missing or ambiguous Classic deck title")
    require(len(required)==5 and len(optional)==4 and sum(quotas.values())==36 and len(classic)>=2,
            "Unexpected draft definitions")
    require(all(len(pool)>=quotas.get(key,2) for key,pool in pools.items()),"Insufficient choices")
    return {"src/game/apk-drafts.json":json.dumps(dict(required=required,optional=optional,quotas=quotas,
            pools=pools,classic=classic,classicNames=names,events=events,eventNames=eventNames,
            rotations=rotations,evolutions=evolutions,descriptions=descriptions),indent=2)+"\n"}


if __name__ == "__main__":
    run(extract, __doc__)
