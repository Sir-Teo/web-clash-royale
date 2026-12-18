"""Extract Champion cast, charge and effect clocks from the pinned character files."""
import json
import lzma
import re
from lib.apk import run, require


def extract(pack):
    def number(file, field, section=None):
        data = pack.read("csv_logic/characters/" + file + ".toml")
        text = lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE, memlimit=64 << 20).decode()
        if section:
            text = text.split("["+section+"]",1)[1].split("[",1)[0]
        matches = re.findall(r"^ *" + field + r"=(-?\d+)\s*$", text, re.M)
        require(len(matches) == 1, file + "." + field)
        return int(matches[0])

    casts = {}
    for key in ("archer_queen", "barbarian_king", "boss_bandit", "goblinstein", "golden_knight",
                "little_prince", "mighty_miner", "monk", "skeleton_king"):
        casts[key.replace("_", "-")] = dict(cast=number(key, "CastTime"), trigger=number(key, "TriggerDelay"),
                                          cost=number(key, "ManaCost"), charges=number(key, "MaxCharges"))
    values = dict(casts=casts, warp=number("boss_bandit", "WarpDelay"), warpY=number("boss_bandit", "WarpY"),
                  guardianDelay=number("little_prince", "ActionDelay"), guardRadius=number("little_prince", "PushBackRadius"),
                  guardPush=number("little_prince", "PushBackStrength"), monkRadius=number("monk", "Radius"),
                  protection=number("monk", "AbilityStateDuration"), earthquake=number("earthquake", "SpeedMultiplier"),
                  snowballSpeed=number("snowballspell", "Speed"), delivery=number("royaldeliveryarea", "SpawnInitialDelay"),
                  skeletonDelay=number("skeleton_king", "SpawnInitialDelay"), skeletonInterval=number("skeleton_king", "SpawnTime"))
    values["golden"] = {k:number("golden_knight",k,"CHARACTER.GoldenKnight") for k in
                        ("DashCount","DashDamage","DashImmuneToDamageTime","DashLandingTime",
                         "DashPushBack","DashSecondaryRange","JumpSpeed")}
    values["golden"].update(range=number("golden_knight","DashRange"),
                            speed=number("golden_knight","SpeedMultiplier"))
    values["miner"] = {k:number("mighty_miner",k) for k in
                       ("BaseDamage","Radius","Pushback","VariableDamage2","VariableDamage3",
                        "VariableDamageTime1","VariableDamageTime2","HitSpeed")}
    values["miner"]["travelSpeed"] = number("mighty_miner", "IngamePathfindSpeed") / 60
    values["miner"]["deploy"] = number("mighty_miner","DeployTime","BUILDING.MightyMinerBomb")
    values["boss"] = {k:number("boss_bandit",k) for k in
                      ("DashMinRange","DashMaxRange","DashDamage","DashImmuneToDamageTime","DashCooldown","JumpSpeed")}
    return {"src/game/apk-interactions.json": json.dumps(values, indent=2) + "\n"}


if __name__ == "__main__":
    run(extract, __doc__)
