"""Extract enabled Evolution cycle costs, art and supported combat modifiers."""
import csv
import io
import json
import lzma
import re
import runpy
from lib.apk import ROOT, require, run


def extract(pack):
    if not pack.data_only:
        texture = runpy.run_path(str(ROOT / "scripts/import-apk-sprites.py"))["texture"]

    def text(path):
        data = pack.read(path if path.startswith("csv_client/") else "csv_logic/" + path)
        return lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode("utf-8-sig")

    mapping = json.loads((ROOT / "reference/client/apk-card-manifest.json").read_text())["rows"]
    mapping.update(json.loads((ROOT / "src/game/apk-extra-roster.json").read_text())["mapping"])
    ids = {v: k for k, v in mapping.items()}
    rows = csv.DictReader(io.StringIO(text("spells_evolved_base.csv")))
    next(rows)
    descriptions = {}
    texts = {r["Name"]:r["EN"].replace("\\n"," ").replace("\\q",'"') for r in
             csv.DictReader(io.StringIO(text("csv_client/texts.csv")))}
    cycles, files = {}, {}
    for row in rows:
        if row["NotInUse"] or row["NotVisible"]:
            continue
        key = ids[row["Name"].split("_EV1")[0]]
        cycles[key] = int(row["DarkElixirCost"])
        if not row["HighresImage"]:
            source = text("characters/"+key+"_ev1_spell.toml")
            for field in ("HighresImage","TID_INFO"):
                row[field] = re.search(field+"='(.*?)'",source)[1]
            override = re.search(r"DarkElixirCost=(\d+)", source)
            if override:
                cycles[key] = int(override[1])
        descriptions[key] = texts[row["TID_INFO"]]
        if not pack.data_only and row["HighresImage"]:
            files["public/assets/ui/cards/portrait-evo-"+key+".webp"] = texture(
                pack.read(row["HighresImage"]+".sctx"), 4)[0]
    require(len(cycles) == 45 and (pack.data_only or len(files) == 45), "Evolution roster changed")

    def value(unit, field):
        source = text("characters/"+unit+"_ev1.toml")
        return int(re.search(r"^ *"+field+r"=(?:\['%',|\[)?(\d+)", source, re.M)[1])

    stats = dict(cycles=cycles, descriptions=descriptions, reduction=value("knight","DamageReduction"),
                 fortify=value("knight","BuffWhenNotAttackingTime"),
                 range=value("archer","Range"), sight=value("archer","SightRange"),
                 power=value("archer","Damage"), distance=value("archer","SpecialAttackRangeForStats"),
                 duration=value("barbarian","BuffAfterHitsTime"),
                 movement=value("barbarian","SpeedMultiplier"), attack=value("barbarian","HitSpeedMultiplier"))
    def common(unit, field):
        return value(unit, field) * 256 // 100

    pekka = text("characters/pekka_ev1.toml")
    stats.update(groupLimit=value("skeleton","GroupMaxSize"), duplicate=value("skeleton","SpawnInterval"),
                 batHealth=value("bat","Hitpoints"), batHeal=common("bat","BaseHealing"),
                 batInterval=value("bat","HitFrequency"), batDuration=value("bat","BuffAfterHitsTime"),
                 batCap=value("bat","MaxHealPercent"), shield=common("wizard","ShieldHitpoints"),
                 burst=common("wizard","BaseDamage"), push=value("wizard","Pushback"),
                 burstRadius=value("wizard","Radius"), pull=value("valkyrie","AttractPercentage"),
                 windRadius=value("valkyrie","Radius"), windDuration=value("valkyrie","LifeDuration"),
                 windDamage=common("valkyrie","BaseDamage"), windTower=common("valkyrie","TowerDamage"),
                 windInterval=value("valkyrie","HitFrequency"), soulDelay=value("pekka","ConstantFlightDuration"),
                 soulCap=value("pekka","MaxHealPercent"),
                 soulHealing=[int(n)*256//100 for n in re.findall(r"BaseHealing=(\d+)", pekka)],
                 soulThresholds=[int(n) for n in re.findall(r"victim_shield_hp, 0\) < (\d+)", pekka)])
    require(len(stats["soulThresholds"]) == 2 and len(stats["soulHealing"]) == 3, "Soul tiers changed")
    files["src/game/apk-evolutions.json"] = json.dumps(stats, indent=2)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)
