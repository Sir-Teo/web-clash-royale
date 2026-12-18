"""Extract field sampling, buff lifetimes, hit tiers and tournament damage."""
import json
import lzma
import re
from lib.apk import require, run


def extract(pack):
    def read(key):
        data = pack.read("csv_logic/characters/"+key+".toml")
        return lzma.decompress(data[:9]+bytes(4)+data[9:],format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode("utf-8-sig")

    def number(data, field):
        values = set(re.findall(r"^ +"+field+r"=(-?\d+)$",data,re.M))
        require(len(values)==1, "Review field "+field)
        return int(values.pop())

    def damage(data):
        return {key: int(number(data,key)*256//100) for key in
                ("BaseDamage","TowerDamage","BuildingDamage") if " "+key+"=" in data}

    dark = read("dark_magic")
    laser = dark.split("ClassType='ActionLaserBall'")[1].split("[")[0]
    require("SubActionsDelay=[0,500]" in dark and "MaxUnitPerActionList=[1,4]" in dark,
            "Review Void target bands")
    tiers = [damage(block.split("[")[0]) for block in dark.split("SpawnData.Damage]")[1:]]
    require(len(tiers)==3 and all(len(t)==2 for t in tiers), "Review Void pulse damage")
    curse = read("goblin_curse")
    quake = read("earthquake")
    vine = read("vines")
    require("HitTickFromSource=true" in quake and "CapBuffTimeToAreaEffectTime=true" in quake,
            "Review Earthquake clock")
    require("OneHitPerTarget=true" in vine and "EnableStacking=true" in vine and
            "HitBiggestTargets=true" in vine and number(vine,"MaximumTargets")==1, "Review Vines")
    require("IgnoreBuildings=true" in curse and "DeathSpawnIsEnemy=true" in curse and
            "EnableStacking=true" in curse, "Review Goblin Curse")
    result = {
        "void": dict(first=500+number(laser,"FirstHitDelay"),period=number(laser,"HitFrequency"),
                     life=number(dark,"LifeDuration"),limits=[1,4],tiers=tiers),
        "vines": dict(first=number(vine,"HitSpeedOffset"),period=number(vine,"HitSpeed"),
                      life=number(vine,"LifeDuration"),duration=number(vine,"TotalDuration"),
                      tick=number(vine,"HitFrequency"),intro=number(vine,"PreContinuousEffectExclusiveTime"),
                      scale=number(vine,"EffectScale"),**damage(vine)),
        "curse": dict(scan=number(curse.split("[AEO.GoblinCurseBase]")[1],"HitSpeed"),
                      linger=number(curse,"SpawnTime"),life=number(curse,"LifeDuration"),
                      slow=number(curse,"SpeedMultiplier"),tick=number(curse,"HitFrequency"),**damage(curse)),
        "quake": dict(scan=number(quake,"HitSpeed"),linger=number(quake,"BuffTime"),
                      life=number(quake,"LifeDuration"),slow=number(quake,"SpeedMultiplier"),
                      tick=number(quake,"HitFrequency"),**damage(quake)),
    }
    return {"src/game/apk-area-spells.json":json.dumps(result,indent=2)+"\n"}


if __name__ == "__main__":
    run(extract, __doc__)
