"""Import additional visible base cards and their portraits from the pinned split."""
import csv
import io
import json
import lzma
import re
import runpy
from functools import lru_cache
from lib.apk import ROOT, VERSION, require, run

children = {
    "WitchMother": ["VoodooHog"], "MovingCannon": ["BrokenCannon"],
    "Rascals": ["RascalGirl"], "Goblinstein": ["goblinstein_doctor"],
    "GoblinCage": ["GoblinBrawler"], "ElixirGolem": ["ElixirGolem2", "ElixirGolem4"],
    "SuspiciousBush": ["BushGoblin"], "Phoenix": ["PhoenixEgg", "PhoenixNoRespawn"],
    "LittlePrince": ["ChampionGuard"], "MergeMaiden": ["MergeMaiden_Normal"],
}
spells = {"Earthquake": (32, 3500), "BarbLog": (84, 1300), "Snowball": (70, 2500),
          "RoyalDelivery": (150, 3000), "DarkMagic": (272, 2500),
          "GoblinCurse": (14, 3000), "Vines": (60, 2500)}


def slug(name):
    return re.sub("[^a-z0-9]+", "-", name.lower()).strip("-")


def extract(pack):
    if not pack.data_only:
        texture = runpy.run_path(str(ROOT / "scripts/import-apk-sprites.py"))["texture"]

    @lru_cache(None)
    def read(path):
        data = pack.read("csv_" + path, 16 << 20)
        raw = lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE, memlimit=64 << 20)
        return raw.decode("utf-8-sig")

    def rows(path):
        reader = csv.DictReader(io.StringIO(read(path)))
        next(reader)
        return list(reader)

    texts = {r["Name"]: r["EN"] for r in rows("client/texts.csv") if r["Name"].startswith("TID_SPELL_")}
    archive = json.loads((ROOT / "reference/client/apk-card-manifest.json").read_text())["rows"]
    files = sorted(k[4:] for k in pack.hashes if k.startswith("csv_logic/characters/") and k.endswith(".toml"))
    sections = {}
    for path in files:
        for section in re.findall(r"^\s*\[([\w.]+)\]", read(path), re.M):
            sections.setdefault(section, path)

    def fields(path, name):
        match = re.search(r"^ *\[" + re.escape(name) + r"\] *$", read(path), re.M)
        if not match:
            return {}
        body = re.split(r"^ *\[", read(path)[match.end():], maxsplit=1, flags=re.M)[0]
        return {k: v.strip().strip("'") for k, v in re.findall(r"^ *(\w+) *= *(.+)$", body, re.M)}

    output, cards, combat, bodies, mapping, child_ids = {}, {}, {}, {}, {}, []
    scale = lambda value: int(value) * 256 // 100
    for kind in ("characters", "buildings", "other"):
        for row in rows(f"logic/spells_{kind}_base.csv"):
            name = row["Name"]
            if not name or row["NotVisible"] or row["NotInUse"] or name in archive.values():
                continue
            title = texts[row["TID"]]
            key = slug(title)
            mapping[key] = name
            if not pack.data_only:
                image = (row["HighresImage"] or {"Snowball": "image/chr_evolution/snowball_evolution_dl",
                        "Ronin": "image/chr/ronin", "MinionGiant": "image/chr/miniongiant"}[name]) + ".sctx"
                output["public/assets/ui/cards/portrait-" + key + ".webp"] = texture(pack.read(image), 4)[0]
            base = dict(name=title, cost=int(row["ManaCost"]), rarity=row["Rarity"], portrait=key,
                        description=texts.get(row["TID_INFO"], title).replace("\\n", " "))
            if name in spells:
                damage, radius = spells[name]
                cards[key] = dict(base, id=key, kind="spell", hp=0, damage=scale(damage), speed=0,
                                  range=0, interval=0, count=1, radius=radius/1000,
                                  hitsAir=name not in ("Earthquake", "BarbLog"))
                continue
            first = {"MergeMaiden": "MergeMaiden_Mounted", "GoblinDrill": "GoblinDrill"}.get(name, row["SummonCharacter"])
            for unit in [first, *children.get(name, [])]:
                child = unit != first
                label = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", unit.replace("_", " ")).title()
                id = slug(label) if child else key
                if child:
                    child_ids.append(id)
                building = (kind == "buildings" and not child) or unit == "BrokenCannon"
                section = ("BUILDING." if kind == "buildings" and not child else "CHARACTER.") + unit
                path = sections[section]
                b = fields(path, section)
                projectile = b.get("Projectile")
                p = fields(path, "PROJECTILE." + projectile) if projectile else {}
                hit = int(b.get("HitSpeed", 1000))
                dmg = b.get("Damage", p.get("Damage", 0))
                dmg = {"Berserker": 40, "MinionGiant": 60, "Firecracker": 25,
                       "SkeletonBalloon": 64, "SuspiciousBush": 0}.get(unit, dmg)
                card = dict(base, id=id, kind="building" if building else "troop", hp=scale(b["Hitpoints"]),
                            damage=scale(dmg), speed=0 if building or unit == "PhoenixEgg" else int(b.get("Speed", 0))/60, range=int(b.get("Range", 0))/1000,
                            interval=max(100, hit)/1000, count=int(row["SummonNumber"] or 1)+int(row["SummonCharacterSecondCount"] or 0),
                            hitsAir=b.get("AttacksAir") == "true", air=int(b.get("FlyingHeight", 0)) > 0,
                            buildingsOnly=b.get("TargetOnlyBuildings") == "true")
                if child:
                    card.update(name=label, count=1, cost=0)
                if building:
                    card.update(lifetime=int(b["LifeTime"])/1000)
                radius = int(p.get("Radius", b.get("AreaDamageRadius", 0)))
                if radius:
                    card.update(splash=radius/1000)
                cards[id] = card
                combat[id] = dict(source=unit, windup=max(0, hit-int(b.get("LoadTime", 0)))/1000,
                                  sight=int(b.get("SightRange", 5500))/1000, ignoresKnockback=b.get("IgnorePushback") == "true",
                                  projectile=dict(source=projectile, speed=int(p["Speed"])/60,
                                                  homing=p.get("Homing") == "true", gravity=int(p.get("Gravity", 0)))
                                  if int(p.get("Speed", 0)) > 0 else None)
                bodies[id] = dict(radius=int(b.get("CollisionRadius", 500))/1000, shield=scale(b.get("ShieldHitpoints", 0)),
                                  mass=int(b.get("Mass", 1)), deploy=int(b.get("DeployTime", 1000))/1000,
                                  height=int(b.get("FlyingHeight", 0))/1000, jump=b.get("JumpEnabled") == "true")
    require(len(mapping) == 50, "Check visible base roster")
    for filename, obj in (("roster", dict(version=VERSION, mapping=mapping, children=child_ids, cards=cards)),
                          ("profiles", dict(combat=combat, bodies=bodies))):
        output[f"src/game/apk-extra-{filename}.json"] = json.dumps(obj, indent=2, ensure_ascii=False)+"\n"
    output["src/game/extra-card-ids.ts"] = (
        "// Generated by scripts/import-apk-roster.py\nexport const EXTRA_CARDS = " +
        json.dumps(list(mapping), indent=2) + " as const;\nexport const EXTRA_CHILDREN = " +
        json.dumps(child_ids, indent=2) + " as const;\n")
    return output


if __name__ == "__main__":
    run(extract, __doc__)
