"""Extract Champion cast, charge and effect clocks from the pinned character files."""
import json
import lzma
import re
from lib.apk import run, require


def extract(pack):
    def number(file, field):
        data = pack.read("csv_logic/characters/" + file + ".toml")
        text = lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE, memlimit=64 << 20).decode()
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
    return {"src/game/apk-interactions.json": json.dumps(values, indent=2) + "\n"}


if __name__ == "__main__":
    run(extract, __doc__)
