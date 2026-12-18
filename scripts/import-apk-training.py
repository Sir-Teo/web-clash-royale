"""Read guided Training Camp stages, deployment prompts, waves and chest contents."""
import csv
import io
import json
import lzma
import re
from lib.apk import require, run

CARDS = {"Musketeer":"musketeer", "Archer":"archers", "Knight":"knight", "MiniPekka":"mini-pekka",
         "Giant":"giant", "Fireball":"fireball", "Arrows":"arrows",
         "Goblins":"goblins", "Skeletons":"skeletons"}


def extract(pack):
    def rows(name):
        data = pack.read(("csv_client/texts" if name == "texts" else "csv_logic/"+name)+".csv")
        text = lzma.decompress(data[:9]+bytes(4)+data[9:],format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
        next(reader)
        return list(reader)

    def grouped(name):
        result = {}
        for row in rows(name):
            if row["Name"]:
                group = result[row["Name"]] = []
            group.append(row)
        return result

    groups = grouped("tutorial_chest_order")
    default = next(int(row[1]) for row in (list(r.values()) for r in rows("globals"))
                   if row[0] == "DEFAULT_TUTORIAL_TEST_GROUP")
    group = list(groups)[default]
    require(group == "Wins1_MUTE_SPELLS", "Check the default tutorial group")
    home = [r for r in rows("tutorials_home")
            if r["Name"].startswith("MUTE_SPELLS_Tutorial_") and r["Disabled"] != "TRUE"]
    require([r["Name"].split("_")[-1] for r in home] ==
            ["ClaimChest", "UpgradeSpell", "StartBattle2", "AskName", "ClaimChest", "StartBattle3"],
            "Review Training Camp home sequence")
    require([r["FinishRequirement"] for r in home] ==
            ["", "FuseSpell", "StartNPC", "EnterName", "", "StartNPC"], "Review home conditions")
    npcs = grouped("npcs")
    decks = grouped("predefined_decks")
    chests = grouped("treasure_chests")
    scripts = grouped("tutorials_npc")
    texts = {r["Name"]: r["EN"].replace("\\n", " ") for r in rows("texts")}
    waves = grouped("pve_waves")
    stages = []
    for stage in groups[group]:
        npc = npcs[stage["NPC"]][0]
        script = []
        steps = []
        for group_rows in scripts.values():
            row = group_rows[0]
            if row["NPC"] != npc["Name"]:
                continue
            script.append(row)
            for line in group_rows:
                message = texts[line["TID"]] if line["TID"] else ""
                condition = line["FinishRequirement"]
                if condition in ("StarGained", "EnemyLeaderDead"):
                    continue
                require(condition in ("", "EnemyTroopsDead", "CastSpell"), "Unknown tutorial gate")
                steps.append(dict(message=message, wait=int(line["WaitTimeMS"] or 0),
                                  until=condition, hold=row["DisableTroopMovement"]=="TRUE"))
        require(steps[-1]["until"] == "CastSpell", "Unexpected final prompt")
        prompts = [dict(card=CARDS[r["SpellToCast"]], x=int(r["SpellTileX"])/2,
                        y=int(r["SpellTileY"])/2) for r in script
                   if r["NPC"] == npc["Name"] and r["ForceSpellTile"] == "TRUE"]
        elapsed = 0
        spawns = []
        for step in waves[stage["PveWave"]]:
            if step["ActionIsEnabled"] != "true":
                continue
            condition = step["ActionStartCondition"]
            if condition != "true":
                elapsed += int(re.fullmatch(r"time_in_line >= (\d+)", condition)[1])
            if step["ActionType"] == "RestartWave":
                break
            require(step["ActionType"] == "Spawn" and step["ActionSpawnCount"] == "1"
                    and step["ActionSpawnLevel"] == "1" and step["ActionSpawnDelay"] == "0",
                    "Unexpected Training Camp wave")
            spawns.append(dict(ms=elapsed, card=CARDS[step["ActionArgString"]],
                               x=int(step["ActionSpawnX"])/1000,y=int(step["ActionSpawnY"])/1000))
        require(spawns and elapsed > spawns[-1]["ms"] and prompts, "Incomplete wave")
        drops = chests[stage["Chest"]]
        chest = drops[0]
        reward = dict(id=stage["Chest"],seconds=int(chest["UnlockTimeSeconds"]),
                      count=int(chest["RandomSpells"]),stacks=int(chest["DifferentSpells"]),
                      min=int(chest["MinGoldPerCard"]),max=int(chest["MaxGoldPerCard"]),
                      rare=int(chest["RareChance"] or 0),
                      cards=[CARDS[r["GuaranteedSpells"]] for r in drops if r["GuaranteedSpells"]])
        after = [r["FinishRequirement"] or "ClaimChest" for r in home
                 if int(r["NpcMatchesPlayed"]) == len(stages)+1 and r["FinishRequirement"] != "StartNPC"]
        stages.append(dict(npc=npc["Name"],after=after,seed=int(npc["Seed"]),mana=int(npc["StartingMana"]),
                           regen=int(npc["ManaRegenMs"]),hp=int(npc["WizardHpMultiplier"]),
                           deck=[CARDS[r["Spells"]] for r in decks[npc["PredefinedDeck"]] if r["Spells"]],
                           steps=steps,prompts=prompts,period=elapsed,spawns=spawns,reward=reward))
    require(len(stages)==3,"Unexpected tutorial length")
    return {"src/game/apk-training.json":json.dumps(stages,indent=2)+"\n"}


if __name__ == "__main__":
    run(extract,__doc__)
