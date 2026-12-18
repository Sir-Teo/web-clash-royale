"""Extract mounted attacks and the inherited Minion Giant projectile."""
import json
import lzma
import re
from functools import lru_cache
from lib.apk import run, require


def extract(pack):
    @lru_cache(None)
    def read(name):
        data = pack.read("csv_logic/characters/" + name + ".toml")
        return lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode()

    def fields(name, section):
        body = read(name).split("[" + section + "]", 1)[1].split("[", 1)[0]
        return dict(re.findall(r"^ +(\w+)=([^\r\n]+)", body, re.M))

    mounted = {}
    for card, file, section in [
        ("ram-rider", "ram_rider", "CHARACTER.RamRider"),
        ("goblin-giant", "goblingiant", "CHARACTER.SpearGoblinGiant"),
        ("goblin-machine", "goblin_machine", "ACTION.goblin_machine_rocket"),
    ]:
        unit = fields(file, section)
        shot = fields(file, "PROJECTILE." + unit["Projectile"].strip("'"))
        interval = int(unit.get("AttackCooldown") or unit["HitSpeed"])
        windup = int(unit.get("AttackDelay", interval - int(unit["LoadTime"])))
        mounted[card] = dict(
            range=int(unit["Range"]) / 1000, minimum=int(unit.get("MinimumRange", 0)) / 1000,
            interval=interval / 1000, windup=windup / 1000,
            load=int(unit["LoadTime"]) / 1000 if "AttackDelay" in unit else 0,
            offset=int(unit.get("ProjectileStartRadius", unit.get("ProjectileOffsetToCharacterLookDirection", 0))) / 1000,
            height=int(shot.get("ConstantHeight", int(unit["ProjectileStartZ"]) + int(unit.get("FlyingHeight", 0)))) / 1000,
            speed=int(shot["Speed"]) / 60, homing=shot.get("Homing") == "true",
            damage=int(shot["Damage"]) * 256 // 100, radius=int(shot.get("Radius", 0)) / 1000,
            gravity=int(shot.get("Gravity", 0)), crown=int(shot.get("CrownTowerDamagePercent", 0)),
            snare=int(shot.get("BuffTime", 0)) / 1000)
    giant = fields("minion_giant", "CHARACTER.MinionGiant")
    name = giant["Projectile"].strip("'")
    ext = fields("minion_giant", "EXT." + name)
    base = fields("merge_maiden", ext["Base"].strip("'"))
    require(base["Homing"] == "true", "Check inherited homing")
    values = dict(mounted=mounted, minion=dict(
        projectile=dict(source=name, speed=int(ext["Speed"]) / 60, homing=True, gravity=0),
        muzzle=dict(radius=int(giant["ProjectileStartRadius"]), z=int(giant["ProjectileStartZ"]), y=0)))
    return {"src/game/apk-mounted.json": json.dumps(values, indent=2) + "\n"}


if __name__ == "__main__":
    run(extract, __doc__)
