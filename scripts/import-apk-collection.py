"""Read the pinned reward paths, inventory upgrade tables and chest distributions."""
import ast
import csv
import io
import json
import lzma
import re
from lib.apk import ROOT, require, run


def extract(pack):
    def text(path, folder="csv_logic"):
        data = pack.read(folder + "/" + path)
        return lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode("utf-8-sig")

    def rows(name):
        reader = csv.DictReader(io.StringIO(text(name + ".csv")))
        next(reader)
        return list(reader)

    def sections(name, names):
        return {k: {key: ast.literal_eval(value.strip()) for key, value in
                    re.findall(r"^ *(\w+)=(.+)$", body, re.M) if key in
                    ("Rarities", "UpgradeProbabilities", "SpinCount", "ArenaData")}
                for k, body in re.findall(r"^\[(\w+)\](.*?)(?=^\[|\Z)", text(name + ".toml"), re.M | re.S) if k in names}

    mapping = json.loads((ROOT / "reference/client/apk-card-manifest.json").read_text())["rows"]
    mapping.update(json.loads((ROOT / "src/game/apk-extra-roster.json").read_text())["mapping"])
    ids = {v: k for k, v in mapping.items()}
    arenas = {x["Name"]: int(x["Arena"]) for x in rows("arenas")
              if x["Name"] and x["Name"] == x["ChestArena"] and x["Arena"]}
    unlock = {ids[x["Name"]]: max(1, arenas[x["UnlockArena"]])
              for group in ("characters", "buildings", "other")
              for x in rows("spells_" + group + "_base") if x["Name"] in ids}
    require(len(unlock) == 124, "Unexpected unlock mapping")
    # Global IDs use the original spell table, even for reworked cards
    # like Furnace. Count hidden entries, but skip blank continuation rows.
    link_ids = {}
    for table_id, group in enumerate(("characters", "buildings", "other"), 26):
        entries = (row["Name"] for row in rows("spells_" + group + "_base") if row["Name"])
        for index, name in enumerate(entries):
            if name in ids:
                link_ids[ids[name]] = table_id * 1_000_000 + index
    require(link_ids.keys() == unlock.keys() and len(set(link_ids.values())) == len(unlock),
            "Unexpected deck link card IDs")
    crystals = {}
    token = next(row for row in rows("consumables") if row["Name"] == "BlingToken")
    require(token["IsEnabled"] == token["NeverOverflow"] == "TRUE" and token["Target"] == "Cosmetics",
            "Review Crystal storage and use")
    upgrades = {}
    for row in rows("rarities"):
        if row["Name"]:
            rarity = row["Name"]
            if rarity == "Experimental":
                break
            crystals[rarity] = int(row["BlingTokenConversionValue"])
            upgrades[rarity] = dict(first=1 + int(row["RelativeLevel"]), steps=[], power=[100])
        if int(row["UpgradeCost"] or 0):
            upgrades[rarity]["power"].append(int(row["PowerLevelMultiplier"]))
            upgrades[rarity]["steps"].append([int(row[k]) for k in
                                               ("UpgradeMaterialCount", "UpgradeCost", "UpgradePrestige", "GemCostPerCard100000th")])
    chests = {x["Name"]: x for x in rows("treasure_chests") if x["Name"]}
    drops = {}
    chest_rarities = ("Common","Rare","Epic","Legendary","Champion")
    wild_rates = {}
    for row in rows("arenas"):
        if row["Name"] not in arenas or not row["ChestWildcardsEnabled"]:
            continue
        wild_rates[arenas[row["Name"]]] = {
            r:int(row["ChestWildcardPercent100"+r] or 0) for r in chest_rarities
        }
    require(len(wild_rates)==29, "Review arena Wild Card rates")

    def chest(name):
        item = chests[name]
        base = item["BaseChest"] or name
        source = chests[base]
        drops[base] = dict(count=int(source["RandomSpells"] or 0), stacks=int(source["DifferentSpells"] or 1),
                           fixed=bool(source["UseFixedSpellCount"]), gold=int(source["MinGoldPerCard"] or 0),
                           high=int(source["MaxGoldPerCard"] or 0),
                           chances=[int(source[r+"Chance"] or 0) for r in ("Champion","Legendary","Epic","Rare")])
        drops[base]["arenaWild"] = source["DisableArenaWildcards"] != "TRUE"
        drops[base]["fixedWild"] = {r:int(source["FixedWildcards"+r]) for r in chest_rarities
                                    if int(source["FixedWildcards"+r] or 0)}
        return base
    for name in ("Star", "SilverNoUnlock", "FreeNoUnlock"):
        chest(name)
    emotes = {(r["IndexHi"], r["IndexLo"]): r["HumanReadableName"] for r in rows("emotes")}
    rewards = []
    for row in rows("trophy_road"):
        if row["Resource"] == "Gold":
            continue
        alt = ""
        if row["Spell"]:
            kind, key = ("shards" if row["EvoShard"] else "card"), ids[row["Spell"]]
            if row["SpellAlt"]:
                alt = ids[row["SpellAlt"]]
        elif row["Chest"]:
            kind, key = "chest", chest(row["Chest"])
        elif row["Resource"] == "Diamonds":
            kind, key = "gems", ""
        elif row["Consumable"]:
            kind, key = "wild", row["Consumable"][8:]
        elif row["MysteryBox"]:
            kind, key = "box", row["MysteryBox"]
        else:
            kind, key = "emote", emotes[row["EmoteIDHigh"], row["EmoteIDLow"]]
        rewards.append(dict(at=int(row["Trophies"]), amount=int(row["Amount"]), kind=kind, key=key, alt=alt))
    require(len(rewards) == 161, "Unexpected Trophy Road")
    track = []
    for row in rows("collection_levels"):
        if row["Resource"] == "Diamonds":
            kind, key = "gems", ""
        elif row["Consumable"]:
            kind, key = "wild", row["Consumable"][8:]
        elif row["MysteryBox"]:
            kind, key = "box", row["MysteryBox"]
        elif row["Banner"]:
            kind, key = "banner", row["Banner"]
        else:
            require(bool(row["SkinSet"]), "Unknown collection prize")
            kind, key = "skin", row["SkinSet"]
        track.append(dict(at=int(row["RequiredLevel"]), kind=kind, key=key,
                          amount=int(row["Amount"]), arena=arenas.get(row["ChestArena"], 1)))
    require(len(track) == 349 and all(a["at"] < b["at"] for a,b in zip(track,track[1:])), "Unexpected collection track")
    evoPoints = next(int(x["NumberValue"]) for x in rows("globals")
                     if x["Name"]=="COLLECTION_LEVEL_CONTRIBUTION_EVO")
    boxes = sections("mystery_box", {r["key"] for r in rewards+track if r["kind"]=="box"})
    tiers = sections("mystery_box_rarities", {t for x in boxes.values() for t in x["Rarities"]})
    rolls = {}
    for name in {r["key"] for r in rewards+track if r["kind"]=="box"}:
        item = boxes[name]
        rolls[name] = dict(spins=item["SpinCount"], chances=item["UpgradeProbabilities"],
                           tiers=[tiers[r].get("ArenaData", r) for r in item["Rarities"]])
    amounts = {}
    for row in rows("mystery_box_arenas"):
        if row["Rarity"]:
            rarity = row["Rarity"]
        if rarity in ("Common","Rare","Epic","Legendary","Champion") and row["Arena"] in arenas:
            amounts.setdefault(rarity, {})[arenas[row["Arena"]]] = {
                key: int(value) for key, value in row.items() if value and
                (key=="Gold" or key.startswith(("Card","Wildcard"))) and value.isdigit() and int(value)}
    pool = []
    for row in rows("item_pools"):
        if row["PoolName"]:
            group = row["PoolName"]
        if group == "EVO_Shards_5Star" and row["CardEvoShards"] in ids:
            pool.append(ids[row["CardEvoShards"]])
    gems = next(int(x["NumberValue"]) for x in rows("globals") if x["Name"]=="STARTING_DIAMONDS")
    tasks = {ids[x["CardName"]]: [int(x["Objective1"]), int(x["RewardAmount1"])]
             for x in rows("card_masteries") if x["TaskType"] == "WinMatches" and x["IsTaskActive"] == "TRUE"
             and x["CardName"] in ids and x["RewardType1"] == "Gold"}
    texts = {row[0]: row[1] for row in csv.reader(io.StringIO(text("texts.csv", "csv_client")))
             if len(row) > 1 and row[0].startswith("TID_MASTERY_")}
    labels = {}
    mastery = {}
    for row in rows("card_masteries"):
        if row["CardName"]:
            card = ids.get(row["CardName"])
        if not card or row["IsTaskActive"] != "TRUE":
            continue
        kind = row["TaskType"]
        override = row["TaskOverrideTID"]
        tid = override or "TID_MASTERY_TASK_" + kind.upper()
        key = card + "/" + kind if override else kind
        labels[key] = dict(title=texts[tid], description=texts[tid + "_DESCRIPTION"])
        if kind != "WinMatches":
            tiers = []
            for i in ("1","2","3"):
                if row["Objective"+i]:
                    require(row["RewardType"+i]=="Gold","Unsupported mastery prize")
                    tiers.append([int(row["Objective"+i]),int(row["RewardAmount"+i])])
            mastery.setdefault(card,[]).append(dict(kind=row["TaskType"],level=int(row["TaskUnlockLevel"]),
                                                     single=int(row["SingleRequirementAmount"] or 0),tiers=tiers))
    require(sum(map(len,mastery.values()))==274, "Missing mastery task")
    cycle = {}
    for row in rows("shop_cycle"):
        if row["Name"]:
            group = row["Name"]
            cycle[group] = []
        cycle[group].append([int(row[k]) for k in "ABC" if row[k]])
    def first(key):
        return cycle[key][0][0]
    free = {k:first("Cycle_Free_"+k) for k in ("Gold","Chest","Gems","Common_Stacks","Rare_Stacks")}
    require(sum(free.values())==first("Cycle_Duration"), "Incomplete free rotation")
    offsets = cycle["Epic_Stack_Offset_By_Trophies"]
    require(offsets[0] == [0, 0] and all(len(pair) == 2 for pair in offsets)
            and all(a[0] < b[0] for a, b in zip(offsets, offsets[1:])),
            "Unexpected Epic stack breakpoints")
    shop = dict(free=free, legendary=first("Cycle_Legendary"), epicOffsets=offsets,
                prices={k:first(k+"_Cost") for k in ("Common","Rare","Epic","Legendary")},
                arenas=[{key:cycle[key][i] for key in
                         ("Common_Stack_Size","Rare_Stack_Size","Epic_Stack_Size","Epic_Sunday_Stack_Size",
                          "Gold_Free","Gem_Free","Free_Common_Stack_Size","Free_Rare_Stack_Size","Gold_Purchase")}
                        for i in range(33)])
    support = text("support_cards.toml")
    towerArena = {}
    for key, section in [("princess","Princess"), ("cannoneer","Cannon"), ("duchess","Knife"), ("chef","Chef")]:
        body = support.split("[King_"+section+"Towers]")[1].split("[")[0]
        towerArena[key] = arenas[re.search(r"UnlockArena='([^']+)'",body)[1]]
    towerDrops = {}
    for row in chests.values():
        if row["BaseChest"]=="TowerTroopCycleChest" and row["Arena"] in arenas:
            towerDrops[arenas[row["Arena"]]] = {r:[int(row["SupportCards"+r+k])
                for k in ("Chance","QuantityMin","QuantityMax")] for r in ("Common","Epic","Legendary")
                if int(row["SupportCards"+r+"Chance"] or 0)}
    require(len(towerDrops)>=32, "Missing tower troop drops")
    data = dict(crystals=crystals, wildRates=wild_rates, mastery=mastery, towerArena=towerArena, towerDrops=towerDrops, shop=shop, track=track, evoPoints=evoPoints, gems=gems, tasks=tasks, unlock=unlock, rewards=rewards, upgrades=upgrades, drops=drops,
                rolls=rolls, amounts=amounts, shardPool=pool)
    return {f"src/game/{name}.json": json.dumps(payload, sort_keys=True, ensure_ascii=False, indent=2)+"\n"
            for name, payload in [("apk-collection", data), ("apk-mastery-text", labels), ("apk-deck-ids", link_ids)]}


if __name__ == "__main__":
    run(extract, __doc__)
