"""Extract numeric battle settings from a local 17.456.261206 XAPK or asset split."""
import ast
import csv
from functools import lru_cache
import hashlib
import io
import json
import lzma
import re
from lib.apk import FINGERPRINT, ROOT, SPLIT, VERSION, require, run

MODES = {"Ladder": "Default", "Training": "Default", "Friendly": "Default",
         "DoubleElixir": "DoubleElixir", "DoubleElixir_Friendly": "DoubleElixir"}
for base, timeline in (("TripleElixir", "TripleElixir"), ("RampUpElixir", "RampUp"),
                       ("7xElixir", "7xElixir")):
    MODES.update({f"{base}_{kind}": timeline for kind in ("Ladder", "Tournament", "Friendly")})


def extract(pack):
    sources = {}

    @lru_cache(maxsize=None)
    def decode_table(path):
        data = pack.read(path, 1 << 20)
        # The game's LZMA-alone header stores a 32-bit uncompressed size.
        size = int.from_bytes(data[5:9], "little")
        require(0 < size < 8 * 2**20, f"Invalid size: {path}")
        raw = lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE,
                              memlimit=32 * 2**20)
        require(len(raw) == size, f"Incomplete table: {path}")
        return raw.decode("utf-8-sig"), hashlib.sha256(raw).hexdigest()

    def table(path):
        text, digest = decode_table(path)
        # Each output records its inputs even when another output read them first.
        sources[path] = {"fingerprint": pack.hashes[path], "decodedSha256": digest}
        return text

    def rows(path):
        reader = csv.DictReader(io.StringIO(table(path)))
        next(reader)  # column types
        return list(reader)

    modes = {r["Name"]: r["BattleTimeline"] for r in rows("csv_logic/game_modes_base.csv")
             if r["Name"] in MODES and r["NoDraws"].lower() == "true"}
    require(modes == MODES, "Missing mode or changed tiebreak rule")
    groups = {}
    for row in rows("csv_logic/battle_timelines.csv"):
        if row["Name"]:
            name = row["Name"]
        if name in modes.values():
            groups.setdefault(name, []).append(row)
    timelines = {}
    for name, entries in groups.items():
        sections = {r["SectionType"]: int(r["SectionLength"]) for r in entries if r["SectionType"]}
        require(list(sections) == ["Normal", "Overtime"], f"Unexpected sections: {name}")
        require(sections["Normal"] == 180, f"Unexpected regulation duration: {name}")
        phases = []
        for row in entries:
            require(row["NextSpellCooldownLength"] == row["ElixirRateLength"],
                    f"Independent cooldown schedule: {name}")
            if row["ElixirRateLength"]:
                require(int(row["ElixirRateVisible"]) % 10 == 0, "Fractional multiplier")
                phases.append({"seconds": int(row["ElixirRateLength"]),
                               "fullBarMs": int(row["ElixirFullBarMS"]),
                               "multiplier": int(row["ElixirRateVisible"]) // 10,
                               "drawMs": int(row["NextSpellCooldownMS"])})
        require(all(min(p.values()) > 0 for p in phases), f"Invalid phase: {name}")
        require(sum(p["seconds"] for p in phases) == sum(sections.values()), "Incomplete timeline")
        timelines[name] = {"regulation": sections["Normal"], "overtime": sections["Overtime"],
                           "start": int(entries[0]["StartingElixir"]), "phases": phases}

        warnings = []
        for row in entries:
            if row["EventTime"]:
                require(row["EventType"] == "PlaySound" and row["EventStringParameter1"] ==
                        "soundbanks/ui_battle_general/ui_battle_general_60s_warn",
                        f"Unknown timeline event: {name}")
                warnings.append(int(row["EventTime"]))
        if warnings:
            require(name == "RampUp", f"Unexpected warnings: {name}")
            timelines[name]["warnings"] = warnings
    require(timelines.get("RampUp", {}).get("warnings") == [60, 120, 180, 240],
            "Check Ramp Up warning schedule")
    require(set(timelines) == set(MODES.values()), "Missing battle timeline")
    excluded = []
    # Read just the named spell sections and boolean flag. No TOML dependency.
    for kind in ("characters", "buildings", "other"):
        for line in table(f"csv_logic/spells_{kind}.toml").splitlines():
            section = re.fullmatch(r"\[([^\]]+)\]", line.strip())
            if section:
                spell = section[1].strip("'")
            if re.fullmatch(r"OmitFromStartingHand\s*=\s*true", line.strip()):
                excluded.append(spell.lower().replace(" ", "-"))
    require(set(excluded) == {"mirror", "elixir-collector"}, "Check excluded card IDs")
    logic = {r["Name"]: r for r in rows("csv_logic/globals.csv")}
    hit_rules = ["LOGIC_INFERNO_RESET_ON_SHIELD_LOST", "LOGIC_DEATH_SPAWN_IMMUNE_FIRST_TICK"]
    require(all(logic[key]["BooleanValue"] == "TRUE" for key in hit_rules),
            "Check shield loss and death spawn timing before changing replay rules")
    client = {r[" "]: r["NumberValue"] for r in rows("csv_client/client_globals.csv")}
    settings = {"maxElixir": int(logic["MAX_MANA"]["NumberValue"]),
                "maxChestCount": int(logic["MAX_CHEST_COUNT"]["NumberValue"]),
                "timelines": timelines,
                "omitFromStartingHand": sorted(excluded),
                "reactionCooldownMs": int(client["TAUNT_COOLDOWN_10TH_OF_SECONDS"]) * 100,
                "reactionSoundCooldownMs": int(client["TAUNT_SOUND_COOLDOWN"])}
    output = {}

    def emit(kind, settings, **metadata):
        payload = json.dumps(settings, indent=2) + "\n"
        manifest = {"version": VERSION, "split": SPLIT, "fingerprintSha256": FINGERPRINT,
                    "tables": sources, **metadata, "settingsSha256": hashlib.sha256(payload.encode()).hexdigest()}
        output[f"src/game/apk-{kind}-settings.json"] = payload
        output[f"reference/client/apk-{kind}-manifest.json"] = json.dumps(manifest, indent=2) + "\n"
        sources.clear()

    emit("battle", settings, noDrawModes=modes, enabledHitRules=hit_rules)
    cards, mapping, rarities = extract_cards(rows, table)
    emit("card", cards, rows=mapping, rarities=rarities, replacements={"heal": "HealSpirit"})
    emit("production", extract_production(mapping, rows, table, cards["commonPercent"]))
    emit("spirit", extract_spirit(rows, table, cards["commonPercent"]))
    emit("furnace", extract_furnace(rows, table, cards["commonPercent"]))
    emit("musketeers", extract_musketeers(rows, table, cards["commonPercent"]))
    bodies, checks = extract_bodies(mapping, rows, table)
    emit("body", bodies, **checks)
    emit("troop", extract_troops(mapping, rows, table))
    emit("charge", extract_charge(mapping, rows, table))
    emit("death", extract_death(mapping, rows, table))
    emit("special", extract_special(mapping, rows, table))
    emit("rage", extract_rage(mapping, rows, table))
    emit("defense", extract_defenses(mapping, rows, table))
    emit("direct", extract_direct(mapping, rows, table))
    emit("graveyard", extract_graveyard(mapping, rows, table))
    emit("strike", extract_strike(mapping, rows, table))
    emit("cloud", extract_clouds(mapping, rows, table))
    emit("log", extract_log(mapping, rows, table))
    emit("clone", extract_clone(mapping, rows, table))
    emit("wizard", extract_wizards(mapping, rows, table))
    emit("mirror", extract_mirror(mapping, rows, table))
    emit("crown", extract_crowns(rows, table))
    # Keep movement prediction independent of combat and card data on mobile.
    emit("movement", extract_movement(table, checks["jumpers"]))
    return output


def ranged_stats(row, body, projectile, scale):
    hit = int(body["HitSpeed"])
    stats = {
        "card": {"cost": int(row["ManaCost"]), "hp": int(body["Hitpoints"]) * scale // 100,
                 "count": 1, "speed": int(body["Speed"]) / 60, "interval": hit / 1000,
                 "damage": int(projectile["Damage"]) * scale // 100, "range": int(body["Range"]) / 1000,
                 "hitsAir": True},
        "combat": {"source": row["SummonCharacter"], "windup": (hit - int(body["LoadTime"])) / 1000,
                   "sight": int(body["SightRange"]) / 1000, "ignoresKnockback": False,
                   "projectile": {"source": body["Projectile"], "speed": int(projectile["Speed"]) / 60,
                                  "homing": projectile.get("Homing") == "true", "gravity": int(projectile.get("Gravity", 0))}},
    }
    if "Radius" in projectile:
        stats["card"]["splash"] = int(projectile["Radius"]) / 1000
    return stats


def squad_projectile(table, text, body):
    shot = fields(text, "EXT." + body["Projectile"])
    require(shot["Base"] == "PROJECTILE.MusketeerProjectile", "Check squad shot")
    base = fields(table("csv_logic/characters/musketeer.toml"), shot["Base"])
    return {**base, **shot}


def extract_musketeers(rows, table, scale):
    row = next(r for r in rows("csv_logic/spells_characters_base.csv") if r["Name"] == "ThreeMusketeers")
    spell = fields(table("csv_logic/spells_characters.toml"), row["Name"])
    name = "ThreeMusketeer_Rework"
    text = table("csv_logic/characters/three_musketeer_rework.toml")
    body = fields(text, "CHARACTER." + name)
    require(row["Rarity"] == "Rare" and body["Rarity"] == "Common" and
            body["AttacksAir"] == body["AttacksGround"] == "true" and
            body["DeployTime"] == "1000" and body["DeployDelay"] == "300",
            "Check squad deployment")
    members = []
    for member in ast.literal_eval(spell["SummonCharactersList"]):
        override = fields(text, "EXT." + member)
        require(override["Base"] == "CHARACTER." + name, "Unexpected squad member")
        data = {**body, **override}
        export = data["BlueExportName"]
        require(data["RedExportName"] == export + "_red", "Unexpected squad team export")
        members.append({"source": member, "art": export.split("_")[-1], "scale": int(data["Scale"]),
                        "windup": (int(data["HitSpeed"]) - int(data["LoadTime"])) / 1000})
    require([m["art"] for m in members] == ["normal", "strong", "light"], "Check squad order")
    projectile = squad_projectile(table, text, body)
    require(projectile["Rarity"] == "Common" and projectile["Homing"] == "true", "Check projectile")
    select = fields(text, "ACTION." + body["OnStartingAttackAction"])
    variable = name + "_melee_range"
    require(select["Condition"] == f"target_in_range({variable}) && target_is_ground"
            and fields(text, "ACTION." + select["OnTrueAction"])["AttackIndex"] == "1"
            and fields(text, "ACTION." + select["OnFalseAction"])["AttackIndex"] == "0"
            and body["AttackSequence"] == "[0,1]", "Check squad attack selection")
    action = fields(text, "ACTION." + name + "_Bayonet_Attack")
    damage = fields(text, "ACTION." + action["ActionToExecute"] + ".Damage")
    stats = ranged_stats({**row, "SummonCharacter": name}, body, projectile, scale)
    stats["card"]["count"] = len(members)
    return {
        **stats, "members": members, "radius": int(body["CollisionRadius"]) / 1000,
        "melee": {"range": int(fields(text, "VARIABLE." + variable)["DefaultValue"]) / 1000,
                  "damage": int(damage["BaseDamage"]) * scale // 100},
        "muzzle": {"radius": int(body["ProjectileStartRadius"]), "z": int(body["ProjectileStartZ"]),
                   "y": int(body.get("ProjectileStartY", 0))},
    }


def extract_furnace(rows, table, scale):
    # The spell kept its old building-table key after it became a troop.
    row = next(r for r in rows("csv_logic/spells_buildings_base.csv") if r["Name"] == "FirespiritHut")
    name = row["SummonCharacter"]
    require(name == "Furnace_rework" and row["Rarity"] == "Rare", "Check Furnace replacement")
    text = table(f"csv_logic/characters/{name.lower()}.toml")
    body = fields(text, "CHARACTER." + name)
    projectile = fields(text, "PROJECTILE." + body["Projectile"])
    timer = fields(text, "ACTION." + body["OnStartingAction"])
    spawn = fields(text, "ACTION." + timer["ActionToExecute"])
    require(body["Rarity"] == projectile["Rarity"] == "Common" and body["DeployTime"] == "1000"
            and body["AttacksGround"] == body["AttacksAir"] == "true"
            and projectile.get("Homing", "false") == "false", "Check Furnace attack")
    require(timer["ClassType"] == "ActionInterval" and timer["AffectedBySpawnSpeed"] == "true"
            and spawn["ClassType"] == "ActionSpawnToLocation" and spawn["SpawnType"] == "CharacterType"
            and spawn["SpawnData"] == "FireSpirits" and spawn["MirroredX"] == "0",
            "Check Furnace wave")
    return {
        **ranged_stats(row, body, projectile, scale),
        "muzzle": {"radius": int(body["ProjectileStartRadius"]), "z": int(body["ProjectileStartZ"]),
                   "y": int(body.get("ProjectileStartY", 0)), "constantHeight": int(projectile["ConstantHeight"])},
        "radius": int(body["CollisionRadius"]) / 1000,
        "wave": {"source": name, "child": "fire-spirits", "count": 1, "interval": 0,
                 "start": int(timer["StartCounterAt"]) / 1000, "pause": int(timer["Interval"]) / 1000,
                 "deploy": int(spawn["DeployTime"]) / 1000, "radius": int(spawn["MirroredY"])},
    }


def extract_spirit(rows, table, scale):
    row = next(r for r in rows("csv_logic/spells_other_base.csv") if r["Name"] == "Heal")
    name = row["SummonCharacter"]
    text = table(f"csv_logic/characters/{name.lower()}.toml")
    body = fields(text, "CHARACTER." + name)
    shot = fields(text, "PROJECTILE." + body["Projectile"])
    area = fields(text, "AEO." + shot["SpawnAreaEffectObject"])
    buff = fields(text, "BUFF." + area["Buff"])
    heal = fields(text, "BUFF." + area["Buff"] + ".Heal")
    require(name == "HealSpirit" and row["Rarity"] == "Rare" and body["DeployTime"] == "1000"
            and body["Kamikaze"] == body["AttacksAir"] == body["AttacksGround"] == "true"
            and shot["AoeToAir"] == shot["AoeToGround"] == shot["OnlyEnemies"] == shot["Homing"] == "true"
            and body["Rarity"] == shot["Rarity"] == area["Rarity"] == buff["Rarity"] == "Common",
            "Check spirit combat profile")
    require(area["Filter"] == "friendly_troop_no_buildings" and buff["EnableStacking"] == "true"
            and area["LifeDuration"] == area["BuffTime"]
            and int(area["BuffTime"]) % int(buff["HitFrequency"]) == 0, "Check spirit healing")
    return {
        **ranged_stats(row, body, shot, scale),
        "radius": int(body["CollisionRadius"]) / 1000,
        "healing": {"amount": int(heal["BaseHealing"]) * scale // 100,
                    "duration": int(area["BuffTime"]) / 1000,
                    "interval": int(buff["HitFrequency"]) / 1000, "radius": int(area["Radius"]) / 1000},
    }


def section_body(text, name):
    section = re.search(rf"^ *\[{re.escape(name)}\] *$", text, re.M)
    require(section, f"Missing {name}")
    return re.split(r"^ *\[", text[section.end():], maxsplit=1, flags=re.M)[0]


def fields(text, name):
    # Only single-line fields from the pinned section, excluding nested sections.
    body = section_body(text, name)
    return {k: v.strip().strip("'") for k, v in re.findall(r"^ *(\w+) *= *(.+)$", body, re.M)}


def tournament_scale(rows):
    common = rows("csv_logic/rarities.csv")
    index = int(common[0]["TournamentLevelIndex"])
    require(common[0]["Name"] == "Common" and index == 10 and common[0]["RelativeLevel"] == "0",
            "Check tournament level")
    # Each row describes the upgrade to the following level.
    return index, int(common[index - 1]["PowerLevelMultiplier"])


def basic_attack(raw, body, scale):
    unit = body["Name"]
    hit = int(body["HitSpeed"])
    load = int(body.get("LoadTime", 0)) if unit == "Xbow" else int(body["LoadTime"])
    # The continuous beam uses its own clock. Its preload exceeds the hit interval.
    if unit == "InfernoTower":
        require(load == 1200, "Check Inferno Tower preload")
        load = hit
    require(body["Rarity"] == "Common" and 0 <= load <= hit and "AttackSequence" not in body,
            f"Check basic attack: {unit}")
    timing = {"windup": (hit - load) / 1000}
    attack = body
    card = {}
    if "Projectile" in body:
        attack = fields(raw, "PROJECTILE." + body["Projectile"])
        if "CustomFirstProjectile" in body:
            # The spread belongs to the four harmless arrows. Only the center deals damage.
            center = fields(raw, "PROJECTILE." + body["CustomFirstProjectile"])
            require(unit == "Princess" and body["MultipleProjectiles"] == "5"
                    and body["AreaDamageRadius"] == "2500" and "Damage" not in attack
                    and center["Speed"] == attack["Speed"], "Check Princess volley")
            attack = center
        require(attack["Rarity"] == "Common", f"Check projectile scaling: {unit}")
        timing["projectileSpeed"] = int(attack["Speed"]) / 60
    radius = attack.get("AreaDamageRadius" if attack is body else "Radius")
    if radius:
        card["splash"] = int(radius) / 1000
    card.update(hp=int(body["Hitpoints"]) * scale // 100,
                damage=int(attack["Damage"]) * scale // 100, interval=hit / 1000)
    if body.get("IsBuilding") == "true":
        card["lifetime"] = int(body["LifeTime"]) / 1000
    else:
        card["speed"] = int(body["Speed"]) / 60
    card["range"] = int(body["Range"]) / 1000
    return card, timing


def troop_stats(raw, body, scale):
    card, timing = basic_attack(raw, body, scale)
    timing.update(sight=int(body["SightRange"]) / 1000, ignoresKnockback=body.get("IgnorePushback") == "true")
    return card, timing


def character_filename(unit):
    return {"DarkPrince": "dark_prince", "SkeletonWarrior": "skeleton_warrior",
            "RageBarbarian": "rage_barbarian", "ElectroWizard": "electro_wizard",
            "IceWizard": "ice_wizard", "ThreeMusketeer_Rework": "three_musketeer_rework"}.get(
                unit, unit.lower())


def extract_bodies(mapping, rows, table):
    troops = {row["Name"]: row for row in rows("csv_logic/spells_characters_base.csv")}
    extras = {"furnace": "buildings", "heal": "other"}
    for key, kind in extras.items():
        troops[mapping[key]] = next(row for row in rows(f"csv_logic/spells_{kind}_base.csv")
                                    if row["Name"] == mapping[key])
    spells = table("csv_logic/spells_characters.toml")
    globals_ = {r["Name"]: r for r in rows("csv_logic/globals.csv")}
    crown = int(globals_["EXTRA_SIGHT_RANGE_TO_CROWN_TOWERS"]["NumberValue"])
    # Both generations share a single fast path. A future change needs a rules gate.
    require(crown == 2000 and globals_["EXTRA_SIGHT_RANGE_TO_BUILDING"]["NumberValue"] == "0" and
            globals_["ADD_CHARACTER_RANGE_TO_RADIUS"]["BooleanValue"] == "TRUE", "Check sight geometry")
    mass, deploy, clips, heights = {}, {}, {}, {}
    # The verification manifest stays out of the game bundle. Check the
    # fully resolved roster, including cards that still share archived data.
    checks = dict(projectileArt={}, projectileShadows={}, hitpoints={}, ranges={}, hitSpeedMs={}, gravity={}, flightHeights={}, collisionRadii={}, speeds={}, sights={}, windupMs={}, projectileSpeeds={},
                  nonHoming=[], ignoresKnockback=[], flying=[], buildingsOnly=[], attacksAir=[], jumpers=[])

    def record(key, raw, unit):
        body = fields(raw, "CHARACTER." + unit)
        checks["hitpoints"][key] = int(body["Hitpoints"])
        checks["ranges"][key] = int(body["Range"])
        checks["hitSpeedMs"][key] = int(body["HitSpeed"])
        checks["speeds"][key] = int(body["Speed"])
        checks["sights"][key] = int(body["SightRange"])
        # Moving units default to a one-tile rear clip, including Balloon.
        rear, side = int(body.get("SightClip", 1000)), int(body.get("SightClipSide", 0))
        if (rear, side) != (1000, 0):
            clips[key] = dict(rear=rear / 1000, side=side / 1000)
        # Inferno Dragon's continuous beam preloads longer than its hit interval.
        checks["windupMs"][key] = max(0, int(body["HitSpeed"]) - int(body["LoadTime"]))
        require(body["AttacksGround"] == "true", f"Check ground targeting: {key}")
        for field, group in (("JumpEnabled", "jumpers"), ("IgnorePushback", "ignoresKnockback"), ("TargetOnlyBuildings", "buildingsOnly"),
                             ("AttacksAir", "attacksAir")):
            if body.get(field) == "true":
                checks[group].append(key)
        if int(body.get("FlyingHeight", 0)) > 0:
            checks["flying"].append(key)
            checks["flightHeights"][key] = int(body["FlyingHeight"])
        if "Projectile" in body:
            shot = (squad_projectile(table, raw, body) if key == "three-musketeers"
                    else fields(raw, "PROJECTILE." + body["Projectile"]))
            checks["projectileArt"][key] = shot["ExportName"]
            if shot.get("ShadowExportName"):
                checks["projectileShadows"][key] = shot["ShadowExportName"]
            if "ConstantHeight" in shot:
                heights[key] = int(shot["ConstantHeight"])
            checks["gravity"][key] = int(shot.get("Gravity", 0))
            checks["projectileSpeeds"][key] = int(shot["Speed"])
            if shot.get("Homing") != "true":
                checks["nonHoming"].append(key)
        mass[key] = int(body["Mass"])
        radius = checks["collisionRadii"][key] = int(body["CollisionRadius"]) / 1000
        delay = int(body["DeployTime"])
        require(0 < mass[key] <= 255 and delay > 0 and radius > 0 and checks["speeds"][key] > 0,
                f"Invalid body: {key}")
        if delay != 1000:
            deploy[key] = delay / 1000

    for key, name in mapping.items():
        if name not in troops:
            continue
        row = troops[name]
        require(row["CustomDeployTime"] == ("1000" if key == "three-musketeers" else ""), f"Check spell deployment: {key}")
        unit = row["SummonCharacter"]
        if not unit:
            members = ast.literal_eval(fields(spells, name)["SummonCharactersList"])
            if key == "three-musketeers":
                unit = "ThreeMusketeer_Rework"
                raw = table(f"csv_logic/characters/{character_filename(unit)}.toml")
                for member in members:
                    override = fields(raw, "EXT." + member)
                    require(override["Base"] == "CHARACTER." + unit and
                            not {"Mass", "CollisionRadius", "DeployTime", "Speed"} & override.keys(),
                            f"Check squad body: {member}")
            else:
                require(members == [name], f"Check summon list: {key}")
                unit = name
        raw = table(f"csv_logic/characters/{character_filename(unit)}.toml")
        record(key, raw, unit)
        if key == "golem":
            record("golemite", raw, "Golemite")
        elif key == "lava-hound":
            record("lava-pup", raw, "LavaPups")
    require(set(deploy) == {"golem", "princess"}, "Check exceptional troop deployment times")
    require(set(heights) == {"executioner", "furnace", "royal-giant"}, "Check fixed projectile heights")
    return dict(mass=mass, deploy=deploy, clips=clips, crownSightExtra=crown / 1000,
                constantHeights=heights), checks


def troop_bodies(mapping, rows, table, keys):
    _, scale = tournament_scale(rows)
    spells = {r["Name"]: r for r in rows("csv_logic/spells_characters_base.csv") if r["Name"]}
    cards, combat, bodies = {}, {}, {}
    for key in keys:
        unit = spells[mapping[key]]["SummonCharacter"]
        filename = character_filename(unit)
        raw = table(f"csv_logic/characters/{filename}.toml")
        body = bodies[key] = fields(raw, "CHARACTER." + unit)
        cards[key], combat[key] = troop_stats(raw, body, scale)
    return {"cards": cards, "combat": combat}, bodies, spells, scale


def extract_troops(mapping, rows, table):
    keys = ("archers", "baby-dragon", "bats", "dart-goblin", "elite-barbarians", "giant",
            "hog-rider", "knight", "mega-minion", "mini-pekka", "minions", "musketeer",
            "pekka", "princess", "royal-giant", "valkyrie", "wizard")
    stats, _, spells, _ = troop_bodies(mapping, rows, table, keys)
    for group, primary in (("minion-horde", "minions"), ("goblin-gang", "goblins")):
        require(spells[mapping[group]]["SummonCharacter"] == spells[mapping[primary]]["SummonCharacter"],
                f"Check shared troop: {group}")
    return stats


def explosion(raw, name, scale):
    area = fields(raw, "AEO." + name)
    damage = fields(raw, "AEO." + name + ".Damage")
    require(area["Rarity"] == "Common" and area["Filter"] == "CommonAreaDamageFilter"
            and set(damage) == {"BaseDamage"}, f"Check area damage: {name}")
    return {"damage": int(damage["BaseDamage"]) * scale // 100, "radius": int(area["Radius"]) / 1000,
            "knockback": int(area.get("Pushback", 0)) / 1000}

def death_bomb(raw, body, scale):
    bomb = fields(raw, "BUILDING." + body["DeathSpawnCharacter"])
    require(bomb["AttacksGround"] == "true" and body.get("DeathSpawnCount", "1") == "1",
            f"Check bomb: {body['Name']}")
    return dict(explosion(raw, bomb["DeathAreaEffect"], scale), delay=int(bomb["DeployTime"]) / 1000,
                air=bomb["AttacksAir"] == "true")


def extract_crowns(rows, table):
    numbers = {r["Name"]: r["NumberValue"] for r in rows("csv_logic/globals.csv")}
    cap = numbers["TOURNAMENT_MAX_EXP_LEVEL"]
    level = next(r for r in rows("csv_logic/exp_levels.csv") if r["Name"] == cap)
    index, _ = tournament_scale(rows)
    require(int(level["TowerLevel"]) == int(level["SummonerLevel"]) == index + 1,
            "Check tournament Crown levels")
    threshold = int(numbers["TOWER_SCALING_START_EXP_LEVEL"])
    require(1 < threshold < index + 1, "Check tower scaling threshold")

    def multiplier(kind, stat):
        # Upgrade the integer percentage, truncating before the next upgrade.
        # The transition out of level 9 uses the cap rate, as do later upgrades.
        key = f"{stat}_INCREASE_PERCENT_PER_{kind}_LEVEL"
        percent = 100
        for base in range(1, index + 1):
            suffix = "" if base < threshold else (
                "_AT_TOURNAMENTCAP" if base == threshold else "_AFTER_TOURNAMENTCAP")
            percent = percent * (100 + int(numbers[key + suffix])) // 100
        return percent

    def tower(raw, name, kind):
        body = fields(raw, "BUILDING." + name)
        shot = fields(raw, "PROJECTILE." + body["Projectile"])
        require(body["Rarity"] == shot["Rarity"] == "Common" and
                body["AttacksAir"] == body["AttacksGround"] == shot["Homing"] ==
                shot["OnlyEnemies"] == "true" and shot["DamageScalingMode"] == name,
                "Check Crown projectile and target rules")
        return dict(hp=int(body["Hitpoints"]) * multiplier(kind, "HITPOINT") // 100,
                    damage=int(shot["Damage"]) * multiplier(kind, "DAMAGE") // 100,
                    radius=int(body["CollisionRadius"]) / 1000,
                    range=int(body["Range"]) / 1000,
                    interval=int(body["HitSpeed"]) / 1000,
                    sight=int(body["SightRange"]) / 1000,
                    windup=(int(body["HitSpeed"]) - int(body.get("LoadTime", 0))) / 1000,
                    projectileSpeed=int(shot["Speed"]) / 60)

    king = table("csv_logic/characters/king_tower.toml")
    princess = table("csv_logic/characters/princesstower.toml")
    wait = fields(king, "ACTION.WaitForKingTowerActivation")
    activation = fields(king, "ACTION.WaitForKingTowerActivation.OnActivateAction")
    require("king_tower_damaged()" in wait["Condition"] and "tower_destroyed()" in wait["Condition"]
            and activation["GameTagsToSet"] == "ACTIVATING", "Check King activation")
    return dict(king=tower(king, "KingTower", "KING"),
                princess=tower(princess, "PrincessTower", "TOWER"),
                activation=int(activation["ActionDuration"]) / 1000)


def extract_mirror(mapping, rows, table):
    name = mapping["mirror"]
    spell = next(r for r in rows("csv_logic/spells_other_base.csv") if r["Name"] == name)
    globals_ = {r["Name"]: r for r in rows("csv_logic/globals.csv") if r["Name"].startswith("MIRROR_")}
    offset = int(globals_["MIRROR_LEVEL_OFFSET"]["NumberValue"])
    flags = fields(table("csv_logic/spells_other.toml"), name)
    require(spell["Mirror"] == "TRUE" and flags["OmitFromStartingHand"] == "true" and
            globals_["MIRROR_CAP_TO_MAX_LEVEL"]["BooleanValue"] == "FALSE" and offset == 1,
            "Check Mirror level, cap and opening hand")
    index, power = tournament_scale(rows)
    rarity = rows("csv_logic/rarities.csv")[index + offset - 1]
    bonus = int(rarity["PowerLevelMultiplier"])
    require(not rarity["Name"] and 100 < power < bonus, "Check Common upgrade curve")
    # Mirror can exceed the collection cap. Retain the complete Common power
    # curve up to the next rarity, including levels unavailable for purchase.
    common = [100]
    for row in rows("csv_logic/rarities.csv"):
        if row["Name"] and row["Name"] != "Common":
            break
        common.append(int(row["PowerLevelMultiplier"]))
    require(len(common) >= 17 and common[index + offset] == bonus, "Check copied levels")
    return dict(surcharge=int(spell["ManaCost"]), level=index + offset + 1, powerPercent=bonus,
                offset=offset, power=common)


def extract_wizards(mapping, rows, table):
    _, scale = tournament_scale(rows)
    spells = table("csv_logic/spells_characters.toml")
    cards, combat = {}, {}
    for key in ("electro-wizard", "ice-wizard"):
        name = mapping[key]
        spell = fields(spells, name)
        require(ast.literal_eval(spell["SummonCharactersList"]) == [name] and
                spell["SummonCharactersDelayList"] == "[50]", f"Check deployment: {key}")
        raw = table("csv_logic/characters/" + key.replace("-", "_") + ".toml")
        body = fields(raw, "CHARACTER." + name)
        require(body["DeployTime"] == "1000" and body["CollisionRadius"] == "500" and
                body["SightRange"] == "5500" and body["AttacksAir"] == body["AttacksGround"] == "true",
                f"Check target geometry: {key}")
        cards[key], combat[key] = basic_attack(raw, body, scale)
        if key == "electro-wizard":
            require(body["MultipleTargets"] == "2" and body["AllTargetsHit"] == "true" and
                    body["BuffOnDamage"] == "ZapFreeze" and body["BuffOnDamageTime"] == "500",
                    "Check Electro Wizard bolts")
            continue
        area = fields(raw, "AEO." + spell["AreaEffectObject"])
        shot = fields(raw, "PROJECTILE." + body["Projectile"])
        damage = fields(raw, "DAMAGE_TYPE." + area["Damage"])
        require(area["Filter"] == "CommonAreaDamageFilter" and area["LifeDuration"] == "1" and
                area["Rarity"] == "Common" and area["BuffTime"] == shot["BuffTime"] and
                shot["TargetBuff"] == "IceWizardSlowDown", "Check Ice Wizard cold")
        cold = fields(raw, "BUFF." + area["Buff"])
        slow = fields(raw, "BUFF." + shot["TargetBuff"])
        for buff in (cold, slow):
            require(buff["HitSpeedMultiplier"] == buff["SpawnSpeedMultiplier"] ==
                    buff["SpeedMultiplier"] == slow["SpeedMultiplier"] and
                    buff["AudioPitchModifier"] == "75", "Check shared slow modifiers")
        spawn = dict(damage=int(damage["BaseDamage"]) * scale // 100,
                     towerDamage=int(damage["TowerDamage"]) * scale // 100,
                     radius=int(area["Radius"]) / 1000)
    return dict(cards=cards, combat=combat, spawn=spawn, slowDuration=int(area["BuffTime"]) / 1000,
                slowMultiplier=(100 + int(slow["SpeedMultiplier"])) / 100)


def extract_clone(mapping, rows, table):
    row = next(r for r in rows("csv_logic/spells_other_base.csv") if r["Name"] == mapping["clone"])
    name = row["AreaEffectObject"]
    raw = table(f"csv_logic/characters/{name.lower()}.toml")
    area = fields(raw, "AEO." + name)
    targets = fields(table("csv_logic/game_object_filters.toml"), area["Filter"])
    require(area["Clone"] == row["OnlyOwnTroops"] == targets["MatchTeamOwn"] ==
            targets["MatchTypeCharacters"] == "true" and area["Radius"] == row["Radius"] and
            set(ast.literal_eval(targets["Filters"])) ==
            {"Buildings", "Summoner", "PrincessTowers", "Clones", "Underground"}, "Check Clone targets")
    action = fields(raw, "ACTION." + area["OnHitAction"])
    spawn = fields(raw, "ACTION." + action["OnClonedAction"])
    buff = fields(raw, "BUFF." + spawn["SpawnData"])
    require(action["ClassType"] == "ActionClone" and spawn["ClassType"] == "ActionSpawn" and
            spawn["SpawnType"] == "BuffType" and buff["Clone"] == "true" and
            buff["HitSpeedMultiplier"] == buff["SpeedMultiplier"] == buff["SpawnSpeedMultiplier"]
            == "-100", "Check Clone deployment")
    settings = {r["Name"][6:]: r for r in rows("csv_logic/globals.csv") if r["Name"].startswith("CLONE_")}
    for expected, keys in (("TRUE", ("MOVE_PARENT", "PRESERVE_SHIELD", "DEATH_SPAWN_UNITS",
                                     "DEATH_SPAWN_BUILDINGS")),
                           ("FALSE", ("CLONED_UNITS", "RESET_TARGET", "RESET_CHARGE", "INHERIT_CHARGE"))):
        require(all(settings[key]["BooleanValue"] == expected for key in keys), "Check Clone inheritance")
    require(settings["DISTANCE_X"]["NumberValue"] == settings["LEVEL_OFFSET"]["NumberValue"] == "0",
            "Check Clone lateral offset and level")
    return dict(cost=int(row["ManaCost"]), radius=int(area["Radius"]) / 1000,
                duration=int(area["LifeDuration"]) / 1000, buffDuration=int(spawn["SpawnTime"]) / 1000,
                split=int(settings["DISTANCE_Y"]["NumberValue"]) / 1000)


def extract_log(mapping, rows, table):
    _, scale = tournament_scale(rows)
    row = next(r for r in rows("csv_logic/spells_other_base.csv") if r["Name"] == mapping["log"])
    name = row["Projectile"]
    raw = table(f"csv_logic/characters/{name.lower()}.toml")
    launch = fields(raw, "PROJECTILE." + name)
    roll = fields(raw, "PROJECTILE." + launch["SpawnProjectile"])
    require(row["OnlyEnemies"] == "true" and launch["SpawnChain"] == "1" and
            all(p["Rarity"] == "Common" and p["OnlyEnemies"] == "true" and
                p["AoeToGround"] == "true" and p.get("AoeToAir") != "true" for p in (launch, roll)),
            "Check Log target filters or launch chain")
    require(launch["Radius"] == roll["ProjectileRadius"] and
            launch["RadiusY"] == roll["ProjectileRadiusY"] and roll["PushbackAll"] == "true" and
            int(roll["ProjectileRange"]) >= int(roll["MinDistance"]), "Check Log collision and push")
    return dict(damage=int(roll["Damage"]) * scale // 100,
                towerPercent=int(roll["CrownTowerDamagePercent"]),
                launchMinimumDistance=int(launch["MinDistance"]) / 1000,
                launchSpeed=int(launch["Speed"]) / 60, rollingSpeed=int(roll["Speed"]) / 60,
                rollingRange=int(roll["ProjectileRange"]) / 1000,
                collisionRadius=int(roll["ProjectileRadius"]) / 1000,
                collisionHalfWidth=int(roll["ProjectileRadiusY"]) / 1000,
                knockback=int(roll["Pushback"]) / 1000)


def enemy_areas(mapping, rows, table):
    spells = {r["Name"]: r for r in rows("csv_logic/spells_other_base.csv") if r["Name"]}

    def load(key):
        row = spells[mapping[key]]
        name = row["AreaEffectObject"]
        raw = table(f"csv_logic/characters/{name.lower()}.toml")
        area = fields(raw, "AEO." + name)
        require(row["OnlyEnemies"] == "true" and area["Rarity"] == "Common" and
                (not row["Radius"] or row["Radius"] == area["Radius"]), f"Check {name} area")
        return raw, area, dict(radius=int(area["Radius"]) / 1000, cost=int(row["ManaCost"]))

    return load


def extract_clouds(mapping, rows, table):
    _, scale = tournament_scale(rows)
    load = enemy_areas(mapping, rows, table)
    cards, effects = {}, {}
    for key in ("poison", "tornado"):
        raw, area, card = load(key)
        name = area["Buff"]
        buff = fields(raw, "BUFF." + name)
        damage = fields(raw, "BUFF." + name + ".Damage")
        require(buff["Rarity"] == "Common" and area["Filter"] == "CommonAreaDamageFilter" and
                buff["EnableStacking"] == "true", f"Check {name} contacts")
        pulse, life, frequency, linger = (int(area["HitSpeed"]), int(area["LifeDuration"]),
                                           int(buff["HitFrequency"]), int(area["BuffTime"]))
        require(int(area["HitSpeedOffset"]) == pulse and pulse >= 34 and life % pulse == 0
                and linger >= pulse and frequency >= 34, f"Check {name} clocks")
        card["damage"] = int(damage["BaseDamage"]) * scale // 100
        card["interval"] = frequency / 1000
        effect = dict(duration=life / 1000, areaHitInterval=pulse / 1000, buffDuration=linger / 1000,
                      towerDamage=int(damage["TowerDamage"]) * scale // 100)
        if key == "poison":
            require(not area.get("ControlsBuff") and linger == frequency and life % frequency == 0 and
                    -100 < int(buff["SpeedMultiplier"]) < 0, "Check Poison movement and retention")
            effect["speedMultiplier"] = (100 + int(buff["SpeedMultiplier"])) / 100
        else:
            require(area["ControlsBuff"] == buff["ControlledByParent"] == "true" and
                    buff["PushSpeedFactor"] == "100", "Check Tornado control")
            effect["attractPercentage"] = int(buff["AttractPercentage"]) / 100
        cards[key], effects[key] = card, effect
    return dict(cards=cards, **effects)


def extract_strike(mapping, rows, table):
    _, scale = tournament_scale(rows)
    load = enemy_areas(mapping, rows, table)
    raw, area, lightning = load("lightning")
    shot = fields(raw, "PROJECTILE." + area["Projectile"])
    require(area["HitBiggestTargets"] == area["OneHitPerTarget"] == "true" and
            area["MaximumTargets"] == "1" and area["Filter"] == "CommonAreaDamageFilter" and
            shot["OnlyEnemies"] == "true" and shot["TargetBuff"] == "ZapFreeze" and
            shot["Rarity"] == "Common", "Check Lightning selection")
    interval = int(area["HitSpeed"])
    duration = int(area["LifeDuration"])
    require(interval == int(area["HitSpeedOffset"]) and interval >= 34 and duration % interval == 0,
            "Check Lightning cadence")
    lightning["damage"] = int(shot["Damage"]) * scale // 100
    strikes = dict(interval=interval / 1000, duration=duration / 1000, stunDuration=int(shot["BuffTime"]) / 1000,
                   towerPercent=int(shot["CrownTowerDamagePercent"]))

    raw, area, freeze = load("freeze")
    buff = fields(raw, "BUFF." + area["Buff"])
    require(area["Filter"] == "aeo_enemy_affects_hidden" and area["LifeDuration"] == area["BuffTime"]
            and buff["HitSpeedMultiplier"] == buff["SpawnSpeedMultiplier"] == buff["SpeedMultiplier"] == "-100",
            "Check Freeze effects")
    damage = fields(raw, "AEO." + area["Name"] + ".Damage")
    freeze["damage"] = int(damage["BaseDamage"]) * scale // 100
    frost = dict(duration=int(area["BuffTime"]) / 1000, towerDamage=int(damage["TowerDamage"]) * scale // 100)
    return dict(cards=dict(lightning=lightning, freeze=freeze), lightning=strikes, freeze=frost)


def extract_graveyard(mapping, rows, table):
    spell = next(r for r in rows("csv_logic/spells_other_base.csv") if r["Name"] == mapping["graveyard"])
    name = spell["AreaEffectObject"]
    raw = table(f"csv_logic/characters/{name.lower()}.toml")
    area = fields(raw, "AEO." + name)
    require(area["Radius"] == spell["Radius"], "Check Graveyard targeting radius")
    group = "ACTION." + area["OnStartingAction"]
    require(fields(raw, group)["ClassType"] == "ActionGroup", "Check Graveyard action group")
    body = section_body(raw, group)

    def sequence(key):
        match = re.search(rf"^ *{key} *= *(\[[^\]]*\])", body, re.M)
        require(match, f"Missing {group}.{key}")
        return ast.literal_eval(match[1])

    actions, delays = sequence("SubActions"), sequence("SubActionsDelay")
    require(len(actions) == len(delays) > 0 and delays[0] > 0 and delays[-1] < int(area["LifeDuration"])
            and all(b - a >= 34 for a, b in zip(delays, delays[1:])), "Check Graveyard cadence")
    points, deploy = {}, None
    for action in dict.fromkeys(actions):
        ext = fields(raw, "EXT." + action)
        base = fields(raw, ext["Base"])
        require(ext["ClassType"] == base["ClassType"] == "ActionSpawnToLocation" and
                base["UseDeploy"] == "true" and base["SpawnType"] == "CharacterType" and
                fields(raw, "EXT." + base["SpawnData"])["Base"] == "CHARACTER.Skeleton", f"Check summon: {action}")
        require(deploy is None or deploy == int(base["DeployTime"]), "Mixed Graveyard deploy times")
        deploy = int(base["DeployTime"])
        # Accept only the two mirrored expressions. Never evaluate package code.
        x = re.fullmatch(r"x \+ \((-?\d+) \* select\(x > \(map_width / 2\), -1, 1\)\)", ext["XPositionExpression"])
        y = re.fullmatch(r"y - \((-?\d+) \* team_y_direction\(team_index\)\)", ext["YPositionExpression"])
        require(x and y, f"Check Graveyard position: {action}")
        points[action] = dict(x=int(x[1]) / 1000, forward=int(y[1]) / 1000)
    return dict(radius=int(area["Radius"]) / 1000, duration=int(area["LifeDuration"]) / 1000,
                spawnDeployTime=deploy / 1000,
                spawns=[dict(at=ms / 1000, **points[key]) for key, ms in zip(actions, delays)])


def extract_direct(mapping, rows, table):
    _, scale = tournament_scale(rows)
    spells = {r["Name"]: r for r in rows("csv_logic/spells_other_base.csv") if r["Name"]}
    cards, shots = {}, {}
    for key in ("fireball", "rocket", "arrows"):
        row = spells[mapping[key]]
        name = row["Projectile"]
        file = "arrows" if key == "arrows" else name.lower()
        raw = table(f"csv_logic/characters/{file}.toml")
        shot = fields(raw, "PROJECTILE." + name)
        require(shot["Rarity"] == "Common" and shot["OnlyEnemies"] == shot["AoeToAir"] ==
                shot["AoeToGround"] == "true", f"Check spell targets: {name}")
        waves = int(row["ProjectileWaves"] or 1)
        require(waves > 0 and (waves == 1) == (key != "arrows"), f"Check waves: {name}")
        damage = int(shot["Damage"]) * scale // 100
        cards[key] = dict(damage=damage * waves, radius=int(row["Radius"] or shot["Radius"]) / 1000)
        shots[key] = dict(damage=damage, towerPercent=int(shot["CrownTowerDamagePercent"]),
                          speed=int(shot["Speed"]) / 60, knockback=int(shot.get("Pushback", 0)) / 1000)
        if key == "arrows":
            volley = dict(waves=waves, gap=int(row["ProjectileWaveInterval"]) / 1000,
                          count=int(row["MultipleProjectiles"]), impactRadius=int(shot["Radius"]) / 1000)

    def shock(raw, name):
        area = fields(raw, "AEO." + name)
        require(area["Rarity"] == "Common" and area["Buff"] == "ZapFreeze" and
                area["Filter"] == "CommonAreaDamageFilter" and area["LifeDuration"] == "1",
                f"Check stun: {name}")
        values = fields(raw, "DAMAGE_TYPE." + area["Damage"] if "Damage" in area else "AEO." + name + ".Damage")
        require(set(values) == {"BaseDamage", "TowerDamage"}, f"Check shock damage: {name}")
        return dict(damage=int(values["BaseDamage"]) * scale // 100,
                    towerDamage=int(values["TowerDamage"]) * scale // 100,
                    radius=int(area["Radius"]) / 1000, stun=int(area["BuffTime"]) / 1000)

    zap = shock(table("csv_logic/characters/zap.toml"), spells[mapping["zap"]]["AreaEffectObject"])
    shots["zap"] = dict(damage=zap["damage"], towerDamage=zap.pop("towerDamage"), knockback=0, speed=0)
    cards["zap"] = zap
    wizard = fields(table("csv_logic/spells_characters.toml"), mapping["electro-wizard"])
    spawn = shock(table("csv_logic/characters/electro_wizard.toml"), wizard["AreaEffectObject"])
    return dict(cards=cards, shots=shots, volley=volley, spawn=spawn)


def extract_defenses(mapping, rows, table):
    _, scale = tournament_scale(rows)
    muzzles = json.loads((ROOT / "src/game/projectile-muzzle-data.json").read_text())["muzzles"]
    names = {r["Name"]: r["SummonCharacter"] for r in rows("csv_logic/spells_buildings_base.csv") if r["Name"]}
    cards, combat, deploy = {}, {}, {}
    stats = dict(cards=cards, combat=combat, deploy=deploy)
    for key in ("cannon", "tesla", "bomb-tower", "inferno-tower", "mortar", "x-bow"):
        unit = names[mapping[key]]
        raw = table("csv_logic/characters/" + unit.lower() + ".toml")
        body = fields(raw, "BUILDING." + unit)
        beam = key in ("tesla", "inferno-tower")
        require(body["IsBuilding"] == body["AttacksGround"] == "true"
                and (body.get("AttacksAir") == "true") == beam and ("Projectile" in body) != beam
                and int(body["CollisionRadius"]) == (500 if key == "tesla" else 600),
                f"Check defense targets and radius: {unit}")
        cards[key], combat[key] = basic_attack(raw, body, scale)
        combat[key]["sight"] = int(body["SightRange"]) / 1000
        deploy[key] = int(body["DeployTime"]) / 1000
        if not beam:
            shot = fields(raw, "PROJECTILE." + body["Projectile"])
            splash = key in ("mortar", "bomb-tower")
            require(shot["OnlyEnemies"] == "true" and (shot.get("Homing") == "true") != splash
                    and (shot.get("AoeToGround") == "true") == splash and "AoeToAir" not in shot,
                    f"Check defense projectile: {unit}")
            muzzle = dict(radius=int(body.get("ProjectileStartRadius", 0)),
                          z=int(body["ProjectileStartZ"]), y=int(body.get("ProjectileStartY", 0)))
            if key == "mortar":
                stats["minimumRange"] = int(body["MinimumRange"]) / 1000
                stats["mortarMuzzle"] = muzzle
            else:
                require(muzzles.get(unit) == muzzle, f"Check shared defense muzzle: {unit}")
        if key == "tesla":
            require(body["HidesWhenNotAttacking"] == "true", "Check Tesla hiding")
            stats["tesla"] = dict(rise=int(body["UpTimeMs"]) / 1000, hide=int(body["HideTimeMs"]) / 1000)
        elif key == "bomb-tower":
            stats["bomb"] = death_bomb(raw, body, scale)
        elif key == "inferno-tower":
            require(body["VariableDamageTime1"] == body["VariableDamageTime2"] == "2000", "Check beam stages")
            stats["infernoStages"] = [cards[key]["damage"]] + [
                int(body["VariableDamage" + stage]) * scale // 100 for stage in ("2", "3")]
    return stats


def extract_death(mapping, rows, table):
    keys = ("balloon", "giant-skeleton", "golem", "lava-hound", "ice-golem", "ice-spirit")
    stats, bodies, _, scale = troop_bodies(mapping, rows, table, keys)

    def source(key):
        return table("csv_logic/characters/" + bodies[key]["Name"].lower() + ".toml")

    bombs = {key: death_bomb(source(key), bodies[key], scale) for key in ("balloon", "giant-skeleton")}
    splits, blasts = {}, {}
    for key, child, unit in (("golem", "golemite", "Golemite"), ("lava-hound", "lava-pup", "LavaPups")):
        raw, parent = source(key), bodies[key]
        require(parent["DeathSpawnCharacter"] == unit and parent["DeathSpawnPushback"] == "true",
                f"Check death spawn: {key}")
        body = bodies[child] = fields(raw, "CHARACTER." + unit)
        stats["cards"][child], stats["combat"][child] = troop_stats(raw, body, scale)
        splits[key] = {"count": int(parent["DeathSpawnCount"]), "radius": int(parent["DeathSpawnRadius"]) / 1000,
                       "deploy": int(body["DeployTime"]) / 1000}
        if key == "golem":
            for target in (key, child):
                blasts[target] = dict(explosion(raw, bodies[target]["DeathAreaEffect"], scale),
                                      air=bodies[target]["AttacksAir"] == "true")
    raw, ice = source("ice-golem"), bodies["ice-golem"]
    action = fields(raw, "ACTION." + ice["OnDeathAction"])
    slow = fields(raw, "AEO." + ice["DeathAreaEffect"])
    burst = explosion(raw, action["SpawnData"], scale)
    require(action["SpawnType"] == "AreaEffectType" and slow["Buff"] == "IceWizardSlowDown"
            and slow["Filter"] == "aeo_enemy_affects_hidden" and int(slow["Radius"]) / 1000 == burst["radius"]
            and burst["knockback"] == 0, "Check Ice Golem effects")
    freeze = fields(source("ice-spirit"), "PROJECTILE." + bodies["ice-spirit"]["Projectile"])
    require(freeze["TargetBuff"] == "Freeze", "Check Ice Spirit freeze")
    flight = {k: {"source": body["Name"], "flyingHeight": int(body["FlyingHeight"]) / 1000,
                  "projectileStartZ": int(body["ProjectileStartZ"]) / 1000}
              for k, body in bodies.items() if "FlyingHeight" in body}
    return dict(stats, flight=flight, radii={k: int(b["CollisionRadius"]) / 1000 for k, b in bodies.items()},
                bombs=bombs, splits=splits, blasts=blasts, freeze=int(freeze["BuffTime"]) / 1000,
                ice=dict(damage=burst["damage"], radius=burst["radius"], duration=int(slow["LifeDuration"]) / 1000,
                         slow=int(slow["BuffTime"]) / 1000))


def extract_special(mapping, rows, table):
    stats, bodies, spells, scale = troop_bodies(mapping, rows, table, ("bowler", "executioner", "sparky"))
    ranges = {}
    for key, body in bodies.items():
        raw = table("csv_logic/characters/" + body["Name"].lower() + ".toml")
        shot = fields(raw, "PROJECTILE." + body["Projectile"])
        require(shot["OnlyEnemies"] == "true" and shot["AoeToGround"] == "true"
                and (shot.get("AoeToAir") == "true") == (key == "executioner"),
                f"Check projectile targets: {key}")
        if key == "sparky":
            require(body["LoadFirstHit"] == "true" and shot["Homing"] == "true"
                    and "Pushback" not in shot, "Check Sparky preload and recoil")
            continue
        require(shot.get("Homing") != "true", f"Check projectile range: {key}")
        ranges[key] = {"projectileRadius": int(shot["ProjectileRadius"]),
                       "projectileRange": int(shot["ProjectileRange"]), "homing": False,
                       "minimum": int(shot.get("MinDistance", 0)), "maximum": int(shot.get("MaxDistance", 0))}
        if key == "executioner":
            # The browser attack cycle includes the outbound and return animation.
            visual = int(shot["PingpongVisualTime"])
            stats["cards"][key]["interval"] = (int(body["HitSpeed"]) + visual) / 1000
            require(shot["ConstantHeight"] == "3000", "Check axe height")
        else:
            pushback = int(shot["Pushback"]) / 1000
            # A rolling hit is a segment contact, never a separate splash packet.
            boulder_radius = stats["cards"][key].pop("splash")

    # Variable damage uses a continuous lock. Its load is longer than a tick,
    # so the ordinary hit-minus-load windup is inapplicable.
    unit = spells[mapping["inferno-dragon"]]["SummonCharacter"]
    raw = table("csv_logic/characters/" + unit.lower() + ".toml")
    dragon = bodies["inferno-dragon"] = fields(raw, "CHARACTER." + unit)
    require(unit == "InfernoDragon" and dragon["Rarity"] == "Common"
            and dragon["LoadTime"] == dragon["VisualHitSpeed"] and dragon["HitSpeed"] == "400"
            and dragon["VariableDamageTime1"] == dragon["VariableDamageTime2"] == "2000",
            "Check Inferno Dragon lock timing")
    stages = [int(dragon[k]) * scale // 100 for k in ("Damage", "VariableDamage2", "VariableDamage3")]
    stats["cards"]["inferno-dragon"] = {"hp": int(dragon["Hitpoints"]) * scale // 100,
        "damage": stages[0], "interval": int(dragon["HitSpeed"]) / 1000,
        "speed": int(dragon["Speed"]) / 60, "range": int(dragon["Range"]) / 1000}
    stats["combat"]["inferno-dragon"] = {"windup": 0, "sight": int(dragon["SightRange"]) / 1000,
                                         "ignoresKnockback": dragon.get("IgnorePushback") == "true"}
    sparky = bodies["sparky"]
    # The two stages of both beams use the same delay (also checked in extract_defenses).
    return dict(stats, ranges=ranges, infernoStages=stages,
                infernoStageSeconds=int(dragon["VariableDamageTime1"]) / 1000, axeVisualTime=visual / 1000,
                boulderRadius=boulder_radius, boulderPushback=pushback,
                sparky={"load": int(sparky["LoadTime"]) / 1000, "recoil": int(sparky["AttackPushBack"]) / 1000},
                radii={k: int(b["CollisionRadius"]) / 1000 for k, b in bodies.items()})


def extract_rage(mapping, rows, table):
    stats, bodies, _, scale = troop_bodies(mapping, rows, table, ("lumberjack",))
    body = bodies["lumberjack"]
    troop = table("csv_logic/characters/rage_barbarian.toml")
    trigger = fields(troop, "AEO." + body["DeathAreaEffect"])
    spawn = fields(troop, "ACTION." + trigger["OnStartingAction"])
    require(spawn["ClassType"] == "ActionSpawn" and body["CollisionRadius"] == "500",
            "Check Lumberjack bottle spawn and radius")
    spell = next(r for r in rows("csv_logic/spells_other_base.csv") if r["Name"] == mapping["rage"])
    raw = table("csv_logic/characters/" + spell["SummonCharacter"].lower() + ".toml")
    filters = table("csv_logic/game_object_filters.toml")
    friendly = fields(filters, "all_friendly_troops")
    enemy = fields(filters, "aeo_enemy_affects_hidden")
    require(friendly == {"MatchTeamOwn": "true", "MatchTypeCharacters": "true"}
            and enemy["MatchTeamEnemy"] == enemy["MatchTypeCharacters"] == "true"
            and ast.literal_eval(enemy["Filters"]) == ["Underground", "NoHitpointComponent", "DashImmune"],
            "Check Rage target filters")
    durations = {}
    shared = None
    for key, text, name in (("rage", raw, spell["SummonCharacter"]), ("lumberjack", troop, spawn["SpawnData"])):
        bottle = fields(text, "BUILDING." + name)
        area = fields(text, "AEO." + bottle["DeathAreaEffect"])
        burst = fields(text, "AEO." + area["SpawnAreaEffectObject"])
        require(area["Buff"] == "Rage" and area["CapBuffTimeToAreaEffectTime"] == "true"
                and area["Filter"] == "all_friendly_troops" and burst["Filter"] == "aeo_enemy_affects_hidden"
                and burst["LifeDuration"] == "1" and burst["Damage"] == "RageDamage"
                and area["Radius"] == burst["Radius"] == spell["Radius"]
                and area["Rarity"] == burst["Rarity"] == "Common", "Check Rage impact")
        timing = dict(deploy=int(bottle["DeployTime"]) / 1000, buffDuration=int(area["BuffTime"]) / 1000,
                      areaHitInterval=int(area["HitSpeed"]) / 1000)
        require(shared is None or shared == timing, "Rage bottle timings diverged")
        shared = timing
        durations[key] = int(area["LifeDuration"]) / 1000
    damage = fields(raw, "DAMAGE_TYPE.RageDamage")
    buff = fields(raw, "BUFF.Rage")
    require(buff["SpeedMultiplier"] == buff["HitSpeedMultiplier"] == buff["SpawnSpeedMultiplier"],
            "Check separate Rage rates")
    stats["cards"]["rage"] = dict(radius=int(spell["Radius"]) / 1000,
                                  damage=int(damage["BaseDamage"]) * scale // 100)
    return dict(stats, **shared, durations=durations, speedMultiplier=int(buff["SpeedMultiplier"]) / 100,
                audioPitchMultiplier=int(buff["AudioPitchModifier"]) / 100,
                towerDamage=int(damage["TowerDamage"]) * scale // 100)


def extract_movement(table, jumpers):
    require(set(jumpers) == {"hog-rider", "prince", "dark-prince"}, "Check river jump eligibility")
    motion = {}
    jump = None
    for key, filename, unit in (("prince", "prince", "Prince"), ("dark-prince", "dark_prince", "DarkPrince"),
                                ("battle-ram", "battleram", "BattleRam"), ("hog-rider", "hogrider", "HogRider")):
        body = fields(table(f"csv_logic/characters/{filename}.toml"), "CHARACTER." + unit)
        if "ChargeRange" in body:
            motion[key] = {"range": int(body["ChargeRange"]) / 100,
                           "multiplier": int(body["ChargeSpeedMultiplier"]) / 100}
        if key in jumpers:
            profile = dict(speed=int(body["JumpSpeed"]) / 60, height=int(body["JumpHeight"]) / 1000,
                           landing=body["LandingEffect"])
            require(jump is None or profile == jump, "Check distinct river jump profiles")
            jump = profile
    require(jump["landing"] == "hog_rider_landing" and jump["speed"] > 0 and jump["height"] > 0,
            "Check river jump geometry and landing effect")
    return dict(motion, jump=jump)


def extract_charge(mapping, rows, table):
    keys = ("prince", "dark-prince", "battle-ram", "guards", "bandit", "miner")
    stats, bodies, spells, scale = troop_bodies(mapping, rows, table, keys)
    charge, shields, radii = {}, {}, {}
    for key, body in bodies.items():
        require(body["AttacksGround"] == "true" and body.get("AttacksAir") != "true"
                and body["DeployTime"] == "1000" and "Projectile" not in body, f"Check melee: {key}")
        radii[key] = int(body["CollisionRadius"]) / 1000
        if "ShieldHitpoints" in body:
            shields[key] = int(body["ShieldHitpoints"]) * scale // 100
        if "ChargeRange" in body:
            # Scale the special hit independently of ordinary damage.
            charge[key] = int(body["DamageSpecial"]) * scale // 100
    require(set(charge) == {"prince", "dark-prince", "battle-ram"}
            and set(shields) == {"guards", "dark-prince"}, "Check chargers and shields")
    ram, bandit, miner = bodies["battle-ram"], bodies["bandit"], bodies["miner"]
    require(ram["TargetOnlyBuildings"] == "true" and ram["DeathSpawnCount"] == "2" and
            ram["DeathSpawnCharacter"] == spells[mapping["barbarians"]]["SummonCharacter"]
            and ram["SpawnAngleShift"] == "180", "Check ram breakup")
    require(bandit["JumpSpeed"] == "500" and bandit["DashMaxRange"] == "6000" and
            bandit["LoadTime"] == "600" and bandit["HitSpeed"] == "1000", "Check dash and recovery")
    tunnel = json.loads((ROOT / "src/game/miner-data.json").read_text())
    require(int(miner["SpawnPathfindSpeed"]) / 60 == tunnel["travelSpeed"],
            "Miner flight speed changed, split live and replay timing")
    return dict(stats, chargeDamage=charge, shields=shields, radii=radii,
                ram={"count": int(ram["DeathSpawnCount"]), "radius": int(ram["DeathSpawnRadius"]) / 1000,
                     "deploy": int(ram["DeathSpawnDeployTime"]) / 1000},
                dash={"minimum": int(bandit["DashMinRange"]) / 1000, "maximum": int(bandit["DashMaxRange"]) / 1000,
                      "damage": int(bandit["DashDamage"]) * scale // 100, "chargeMs": int(bandit["DashCooldown"])},
                minerCrownPercent=int(miner["CrownTowerDamagePercent"]))


def extract_cards(rows, table):
    portraits = json.loads((ROOT / "public/assets/ui/cards/cards.json").read_text())["portraits"]
    mapping = {key: record["row"] for key, record in sorted(portraits.items())}
    spells = {r["Name"]: r for kind in ("characters", "buildings", "other")
              for r in rows(f"csv_logic/spells_{kind}_base.csv") if r["Name"]}
    require(len(mapping) == 74 and set(mapping.values()) <= spells.keys(), "Check roster mapping")
    require(spells[mapping["heal"]]["SummonCharacter"] == "HealSpirit", "Check Heal replacement")
    extras = table("csv_logic/spells_characters.toml")
    index, scale = tournament_scale(rows)
    cards, radii, combat, stagger_ms = {}, {}, {}, {}
    barrel = fields(table("csv_logic/spells_other.toml"), mapping["goblin-barrel"])
    projectile_name = spells[mapping["goblin-barrel"]]["Projectile"]
    raw = table(f"csv_logic/characters/{projectile_name.lower()}.toml")
    projectile = fields(raw, "PROJECTILE." + projectile_name)
    extension = fields(raw, "EXT." + projectile["SpawnCharacter"])
    flight = json.loads((ROOT / "src/game/goblin-barrel-data.json").read_text())
    require(int(projectile["Speed"]) / 60 == flight["speed"]
            and int(projectile["Radius"]) / 1000 == flight["landingRadius"]
            and int(projectile["Gravity"]) == flight["gravity"]
            and int(projectile["SpawnCharacterCount"]) == flight["spawnCount"],
            "Barrel flight changed, split live and replay settings")
    require(extension["Base"] == "CHARACTER.Goblin" and flight["spawnCard"] == "goblins",
            "Check Barrel child")
    goblin = fields(table("csv_logic/characters/goblin.toml"), extension["Base"])
    goblin.update(extension)
    barrel_x = json.loads(barrel["SummonCharactersOffsetsX"])
    barrel_y = json.loads(barrel["SummonCharactersOffsetsY"])
    require(len(barrel_x) == len(barrel_y) == int(projectile["SpawnCharacterCount"]) == 3, "Check Barrel formation")
    barrel_data = {"offsets": list(zip(barrel_x, barrel_y)),
                   "deploy": int(projectile["SpawnCharacterDeployTime"]) / 1000,
                   "windup": (int(goblin["HitSpeed"]) - int(goblin["LoadTime"])) / 1000}
    musketeers = fields(extras, mapping["three-musketeers"])
    xs = json.loads(musketeers["SummonCharactersOffsetsX"])
    ys = json.loads(musketeers["SummonCharactersOffsetsY"])
    size = len(musketeers["SummonCharactersList"].split(","))
    require(len(xs) == len(ys) == size == 3 and musketeers["CharactersOffsetsXMirrored"] == "true",
            "Check Musketeer formation")
    for key, name in mapping.items():
        if key == "heal":  # The legacy area spell has no compatible body.
            continue
        row = spells[name]
        count = int(row["SummonNumber"] or 1) + int(row["SummonCharacterSecondCount"] or 0)
        if key == "three-musketeers":
            count = size
        card = cards[key] = {"cost": int(row["ManaCost"]), "count": count}
        if count > 1 and row["SummonDeployDelay"]:
            delay = int(row["SummonDeployDelay"])
            require(0 < (count - 1) * delay < 1000, f"Check deployment timing: {name}")
            stagger_ms[key] = delay
        if count > 1 and key not in ("three-musketeers", "skeleton-army"):
            radius = fields(extras, name).get("SummonRadius", row["SummonRadius"])
            if radius:
                radii[key] = int(radius)
        if key not in ("barbarians", "bomber", "fire-spirits", "goblins", "skeletons", "spear-goblins"):
            continue
        unit = row["SummonCharacter"]
        raw = table(f"csv_logic/characters/{unit.lower()}.toml")
        body = fields(raw, "CHARACTER." + unit)
        stats, combat[key] = basic_attack(raw, body, scale)
        card.update(stats)
        if key == "goblins":
            shared = ("Hitpoints", "Damage", "Range", "Speed", "HitSpeed", "SightRange", "Mass", "CollisionRadius")
            require(all(goblin[k] == body[k] for k in shared),
                    "Barrel and hand Goblins now need separate base stats")
    # The Army is rendered with its own ID but summons the same Skeleton.
    require(spells[mapping["skeleton-army"]]["SummonCharacter"] == "Skeleton", "Check Army")
    return {"level": index + 1, "commonPercent": scale, "cards": cards, "combat": combat,
            "radii": radii, "barrel": barrel_data, "musketeers": list(zip(xs, ys)),
            "summonDelayMs": stagger_ms}, mapping, {key: spells[name]["Rarity"] for key, name in mapping.items()}


def extract_production(mapping, rows, table, scale):
    """Follow the pinned spell's actual building, controller and child overrides."""
    spells = {r["Name"]: r for kind in ("buildings", "characters")
              for r in rows(f"csv_logic/spells_{kind}_base.csv") if r["Name"]}
    children = {"Barbarian": "barbarians", "Skeleton": "skeletons",
                "SpearGoblin": "spear-goblins", "Bat": "bats"}
    cards, waves, combat = {}, {}, {}
    for key in ("barbarian-hut", "goblin-hut", "tombstone", "elixir-collector", "witch", "night-witch"):
        name = spells[mapping[key]]["SummonCharacter"]
        file = "goblin_hut_rework" if key == "goblin-hut" else name.lower()
        text = table(f"csv_logic/characters/{file}.toml")
        tower = key not in ("witch", "night-witch")
        body = fields(text, ("BUILDING." if tower else "CHARACTER.") + name)
        require(body["Rarity"] == "Common" and int(body["DeployTime"]) == 1000, f"Check {name}")
        card = cards[key] = {"hp": int(body["Hitpoints"]) * scale // 100}
        if tower:
            card["lifetime"] = int(body["LifeTime"]) / 1000
        else:
            attack = body
            hit = int(body["HitSpeed"])
            timing = combat[key] = {"windup": (hit - int(body["LoadTime"])) / 1000}
            if "Projectile" in body:
                attack = fields(text, "PROJECTILE." + body["Projectile"])
                timing["projectileSpeed"] = int(attack["Speed"]) / 60
                card["splash"] = int(attack["Radius"]) / 1000
            card.update(damage=int(attack["Damage"]) * scale // 100, interval=hit / 1000,
                        speed=int(body["Speed"]) / 60, range=int(body["Range"]) / 1000)
        if key == "elixir-collector":
            collector = {"amount": int(body["ManaCollectAmount"]), "onDeath": int(body["ManaOnDeath"]),
                         "interval": int(body["ManaGenerateTimeMs"]) / 1000}
            card["interval"] = collector["interval"]
            continue
        if key == "goblin-hut":
            action = fields(text, "ACTION." + body["OnStartingAction"])
            require(action["ClassType"] == "ActionGoblinHutLifeState" and
                    action["ObjectFilter"] == "DefaultCharacterTargets", "Check hut targeting")
            dummy = fields(text, "EXT." + action["SpawnData"])
            child = dummy["Base"].split(".")[1]
            require(action["ActionDelay"] == body["DeployTime"], "Check hut opening")
            wave = {"count": int(action["SpawnNumber"]), "start": 0, "interval": 0,
                    "pause": int(action["SpawnInterval"]) / 1000,
                    "reach": int(body["Range"]) / 1000, "radius": int(action["SpawnOffset"]) / 1000,
                    "angle": int(action["SingleDeployOffsetAngle"]), "deploy": int(dummy["DeployTime"]) / 1000}
            require(body["AttacksGround"] == body["AttacksAir"] == "true", "Check hut target types")
            card.update(range=wave["reach"], hitsAir=True)
        else:
            child = body["SpawnCharacter"]
            wave = {"count": int(body["SpawnNumber"]), "start": int(body.get("SpawnStartTime", 0)) / 1000,
                    "interval": int(body.get("SpawnInterval", 0)) / 1000,
                    "pause": int(body["SpawnPauseTime"]) / 1000}
            if "SpawnRadius" in body:
                wave["radius"] = int(body["SpawnRadius"]) / 1000
                wave["angle"] = int(body.get("SpawnAngleShift", 0))
        if tower:
            card["interval"] = wave["pause"] + (wave["count"] - 1) * wave["interval"]
        require(body.get("DeathSpawnCharacter", child) == child, f"Check death spawn for {name}")
        waves[key] = dict(source=name, child=children[child], **wave,
                          deathCount=int(body.get("DeathSpawnCount", 0)),
                          deathRadius=int(body.get("DeathSpawnRadius", 0)) / 1000)
    return {"cards": cards, "waves": waves, "combat": combat, "collector": collector}


if __name__ == "__main__":
    run(extract, __doc__)
