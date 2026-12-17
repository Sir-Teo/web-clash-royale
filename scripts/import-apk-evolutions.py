"""Extract enabled Evolution cycle costs, art and supported combat modifiers."""
import csv
import io
import json
import lzma
import re
import runpy
from lib.apk import ROOT, require, run

texture = runpy.run_path(str(ROOT / "scripts/import-apk-sprites.py"))["texture"]


def extract(pack):
    def text(path):
        data = pack.read("csv_logic/" + path)
        return lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode("utf-8-sig")

    mapping = json.loads((ROOT / "reference/client/apk-card-manifest.json").read_text())["rows"]
    mapping.update(json.loads((ROOT / "src/game/apk-extra-roster.json").read_text())["mapping"])
    ids = {v: k for k, v in mapping.items()}
    rows = csv.DictReader(io.StringIO(text("spells_evolved_base.csv")))
    next(rows)
    cycles, files = {}, {}
    for row in rows:
        if row["NotInUse"] or row["NotVisible"]:
            continue
        key = ids[row["Name"].split("_EV1")[0]]
        cycles[key] = int(row["DarkElixirCost"])
        if key in ("archers", "barbarians", "knight"):
            files["public/assets/ui/cards/portrait-evo-"+key+".webp"] = texture(
                pack.read(row["HighresImage"]+".sctx"), 4)[0]
    require(len(cycles) == 45 and len(files) == 3, "Evolution roster changed")

    def value(unit, field):
        source = text("characters/"+unit+"_ev1.toml")
        return int(re.search(r"^ *"+field+r"=(?:\['%',|\[)?(\d+)", source, re.M)[1])

    stats = dict(cycles=cycles, reduction=value("knight","DamageReduction"),
                 fortify=value("knight","BuffWhenNotAttackingTime"),
                 range=value("archer","Range"), sight=value("archer","SightRange"),
                 power=value("archer","Damage"), distance=value("archer","SpecialAttackRangeForStats"),
                 duration=value("barbarian","BuffAfterHitsTime"),
                 movement=value("barbarian","SpeedMultiplier"), attack=value("barbarian","HitSpeedMultiplier"))
    files["src/game/apk-evolutions.json"] = json.dumps(stats, indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)
