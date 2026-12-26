"""Import ladder, gold and chest tables and UI typefaces from the pinned split."""
import csv
import io
import json
import lzma
from lib.apk import VERSION, require, run


def extract(pack):
    def rows(name):
        data = pack.read("csv_" + name + ".csv")
        raw = lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE, memlimit=64 << 20)
        reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
        next(reader)
        return list(reader)

    settings = {r["Name"]: r["NumberValue"] for r in rows("logic/globals")}
    text = {r["Name"]: r["EN"] for r in rows("client/texts")}
    gold = next(r for r in rows("logic/resources") if r["Name"] == "Gold")
    arenas = []
    source = rows("logic/arenas")
    treasure = rows("logic/treasure_chests")
    tower = {r["Arena"]: r for r in treasure if r["BaseChest"] == "TowerTroopCycleChest"}
    for i, r in enumerate(source):
        if not r["IsInUse"] or not r["ChestArena"] or r["Name"] != r["ChestArena"] or not int(r["Arena"] or 0):
            continue
        upper = source[i + 1]
        require(not upper["Name"], "Expected upper loss breakpoint")
        arenas.append(dict(number=int(r["Arena"]), name=text[r["SubtitleTID"]],
                           floor=int(r["TrophyLimit"]), demotion=int(r["DemoteTrophyLimit"]),
                           loss=int(r["LoseTrophyPercentage"]), upperLoss=int(upper["LoseTrophyPercentage"]),
                           upper=int(upper["LoseTrophyScore"]), gold=int(r["BattleRewardGold"]),
                           multiplier=int(r["ChestRewardMultiplier"]),
                           supportMin=int(tower[r["Name"]]["SupportCardsCommonQuantityMin"]),
                           supportMax=int(tower[r["Name"]]["SupportCardsCommonQuantityMax"])))
    arenas.sort(key=lambda r: r["number"])
    require([r["number"] for r in arenas] == list(range(1, 33)), "Unexpected ladder")
    cycle = []
    for row in rows("logic/chest_order"):
        if row["Name"] and row["Name"] != "MainCycle":
            break
        cycle.append(row["Chest"])
    require(len(cycle) == 262, "Unexpected chest cycle")
    chests = {}
    for row in treasure:
        if row["Name"] not in cycle:
            continue
        chests[row["Name"]] = dict(title=text[row["TID"]], cards=int(row["RandomSpells"] or 0),
                                    low=int(row["MinGoldPerCard"]), high=int(row["MaxGoldPerCard"]),
                                    seconds=int(row["UnlockTimeSeconds"] or 0),
                                    fixed=bool(row["UseFixedSpellCount"]))
    require(set(chests) == set(cycle), "Missing cycle reward")
    road = [dict(trophies=int(r["Trophies"]), gold=int(r["Amount"]))
            for r in rows("logic/trophy_road") if r["Resource"] == "Gold"]
    rate = int(settings["CHEST_SPEED_UP_COST_PER_HOUR"])
    require(rate > 0 and settings["SPEED_UP_FREE_SECONDS"] == "0", "Check gem speed-up pricing")
    data = dict(version=VERSION, chestGemsPerHour=rate, startingGold=int(settings["STARTING_GOLD"]),
                goldCap=int(gold["Cap"]), trophyCap=int(settings["TROPHY_ROAD_TROPHY_CAP"]),
                arenas=arenas, road=road, cycle=cycle, chests=chests)
    output = {
        "src/game/apk-progression.json": json.dumps(data, indent=2, ensure_ascii=False) + "\n",
    }
    if pack.data_only:
        return output
    return {
        **output,
        "public/assets/ui/magic-17.ttf": pack.read("font/supercell-magic_0.ttf"),
        "public/assets/ui/naskh.ttf": pack.read("font/notonaskharabic-bold.ttf"),
        "public/assets/ui/sgb.ttf": pack.read("font/sgb_20170216.ttf"),
        "public/assets/ui/clash-text.ttf": pack.read("font/clash_text_vi_th.ttf"),
        "public/assets/ui/clash-title.ttf": pack.read("font/clash_title_vi_th.ttf"),
    }


if __name__ == "__main__":
    run(extract, __doc__)
