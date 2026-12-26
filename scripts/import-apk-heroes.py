"""Extract the dedicated Hero spell definitions and action clocks."""
import csv
import io
import json
import lzma
import re
import runpy
from lib.apk import ROOT, require, run


# Explicit fields avoid treating display tags, dummy characters or inactive
# attack sequences as the combat values for an ability.
combat = {
    "reroll": ("ACTION.BarbLogHero_spawn_reroll", "OffsetY DeployDuration SpawnDelay"),
    "rerollHeal": ("VARIABLE.BarbLog_hero_heal_percent", "DefaultValue"),
    "rerollShot": ("EXT.BarbLogHeroProjectileReRolling", "ProjectileRange CrownTowerDamagePercent"),
    "surgeBuff": ("BUFF.ElectroWizardHero_Ability_Buff", "SpeedMultiplier CharacterCrownTowerDamagePercent"),
    "surgeTime": ("ACTION.ElectroWizardHero_Apply_Ability_Buff", "SpawnTime"),
    "whirlwind": ("AEO.ValkyrieHero_AEO", "Radius LifeDuration"),
    "spinDamage": ("AEO.ValkyrieHero_AEO.Damage", "BaseDamage TowerDamage"),
    "spinClock": ("VARIABLE.ValkyrieHero_Max_SpinDuration", "DefaultValue"),
    "spinPulse": ("ACTION.ValkyrieHero_Spawn_AEO_Interval", "Interval"),
    "spinDefense": ("BUFF.ValkyrieHero_Damage_Reduction_Buff", "DamageReduction"),
    "spinCharge": ("BUFF.ValkyrieHero_Charge", "SpeedMultiplier"),
    "spinMove": ("BUFF.ValkyrieHero_AttackChain", "SpeedMultiplier"),
    "spinRange": ("SHAPE.ValkyrieHero_Charge_Shape", "Radius CheckOrigin"),
    "spinChain": ("ACTION.ValkyrieHero_Execute_Charge", "ChainCount"),
    "spinRecovery": ("ACTION.ValkyrieHero_Apply_Forbid_Attack_After_Whirlwind", "SpawnTime"),
    "storm": ("AEO.IceGolemiteHero_Damage_AEO", "LifeDuration HitSpeed Radius StayAfterParentDies"),
    "stormChill": ("AEO.IceGolemiteHero_Slow_AEO", "LifeDuration HitSpeed StayAfterParentDies"),
    "stormDamage": ("DAMAGE_TYPE.IceGolemiteHero_AEO_Damage", "BaseDamage TowerDamage"),
    "stormBuff": ("BUFF.IceGolemiteHero_Slow_Buff_Base", "SpeedMultiplier HitSpeedMultiplier SpawnSpeedMultiplier"),
    "breakfastHeal": ("VARIABLE.MiniPekka_hero_heal_percent", "DefaultValue"),
    "shield": ("EXT.KnightHero", "ShieldHitpoints"),
    "shieldBuff": ("ACTION.Knight_hero_ApplySelfBuff", "SpawnTime"),
    "taunt": ("ACTION.Knight_hero_ApplyTaunt", "ValidDuration CrownTowerDuration"),
    "tauntArea": ("AEO.Knight_hero_TauntAEO", "Radius"),
    "turret": ("BUILDING.MusketeerTurret", "Hitpoints HitSpeed Range LifeTime AttacksAir"),
    "shot": ("EXT.MusketeerTurret_Projectile", "Damage"),
    "turretDeploy": ("PROJECTILE.MusketeerTurret_KnockBack", "Damage Radius Pushback"),
    "cadet": ("CHARACTER.SkeletonTrooper", "Hitpoints HitSpeed Range Speed Damage CrownTowerDamagePercent CollisionRadius SightRange LoadTime"),
    "dropRange": ("SHAPE.BalloonHero_Skeletrooper_Range_Shape", "Radius"),
    "dropShot": ("PROJECTILE.BalloonHero_Skeletrooper_Projectile", "Speed SpawnCharacterDeployTime Homing"),
    "dropMuzzle": ("ACTION.BalloonHero_Skeletrooper_Spawner", "ProjectileStartOffset StartPositionZOffset"),
    "dropRamp": ("ACTION.BalloonHero_Skeletrooper_Speed_Up_Interval", "StartCounterAt Interval"),
    "dropFallback": ("ACTION.BalloonHero_Failsafe_Spawn_Delayer", "StartCounterAt"),
    "landing": ("AEO.SkeletonTrooper_Landing_AEO.Damage", "BaseDamage TowerDamage"),
    "landingArea": ("AEO.SkeletonTrooper_Landing_AEO", "Radius"),
    "walker": ("CHARACTER.DarkPrinceHero_Walking", "Hitpoints HitSpeed Range Speed Damage DamageSpecial"),
    "rhino": ("CHARACTER.DarkPrinceHero_Mount", "Hitpoints HitSpeed Range Speed Damage DamageSpecial"),
    "dismount": ("PROJECTILE.DarkPrinceHero_Mount_Spawn_Damage", "Damage Radius CrownTowerDamagePercent"),
    "snowman": ("CHARACTER.IceWizardHero_IceCube", "Hitpoints LifeTime DeployTime DeployDelay CollisionRadius"),
    "cubeScan": ("ACTION.IceWizardHero_interval_find_valid_target", "Interval"),
    "cubeDummy": ("EXT.IceWizardHero_FreezeAeo_Dummy", "LifeDuration BuffTime"),
    "cubeSlow": ("ACTION.IceWizardHero_spawn_slow_buff", "SpawnTime"),
    "freeze": ("AEO.IceWizardHero_FreezeAeo.Damage", "BaseDamage TowerDamage"),
    "freezeArea": ("AEO.IceWizardHero_FreezeAeo", "Radius"),
    "queen": ("CHARACTER.TombstoneHero_Monster_Active", "Hitpoints HitSpeed Range Speed Damage"),
    "decoy": ("CHARACTER.EliteArcherHero_Dummy", "Hitpoints DeployTime CollisionRadius"),
    "decoyDuration": ("ACTION.EliteArcherHero_Dummy_Duration", "Interval"),
    "decoyReaction": ("ACTION.EliteArcherHero_Dummy_Hit_Threshold", "TimeThreshold"),
    "archerWarp": ("ACTION.EliteArcherHero_Ability_Warp", "WarpY ResetTarget"),
    "archerDelay": ("ACTION.EliteArcherHero_Ability_Action", "WarpDelay"),
    "archerHide": ("ACTION.EliteArcherHero_Ability_Spawn_Buff", "SpawnTime"),
    "triple": ("EXT.EliteArcherHero_Ability_Triple_Shot_Projectile", "Damage ProjectileRange ProjectileRadius"),
    "tripleMiddle": ("EXT.EliteArcherHero_Ability_Power_Shot_Projectile_Middle", "Speed"),
    "tripleGroup": ("ACTION.EliteArcherHero_Triple_Shot_Action", "ProjectileCount ProjectileDistance"),
    "tripleWindow": ("ACTION.EliteArcherHero_Enable_Triple_Shot", "ActionDuration"),
    "warpFlight": ("ACTION.MegaMinion_hero_teleport_action", "Speed Acceleration ForceKeepTargetAfterWarp"),
    "warpBack": ("ACTION.MegaMinion_hero_return_action", "Speed Acceleration"),
    "warpWindow": ("ACTION.MegaMinion_hero_ability_action", "ReturnDelay ReturnOnTargetDeath ReturnToOrigin"),
    "warpBuff": ("ACTION.MegaMinion_hero_DamageBuff_Spawn", "SpawnTime"),
    "warp": ("EXT.MegaMinionSpit_DoubleDamage", "Damage"),
    "stun": ("ACTION.GiantHero_Slap_Apply_Stun", "SpawnTime"),
    "hurlRange": ("SHAPE.GiantHero_Slap_Shape", "Radius"),
    "hurlImpact": ("SHAPE.GiantHero_LandingAEO_Shape", "Radius"),
    "hurlPush": ("ACTION.GiantHero_Slap_Pushback", "PushbackDelay PushbackStrength"),
    "hurlFlight": ("ACTION.GiantHero_Slap_Knockback", "Duration Height"),
    "hurlLock": ("ACTION.GiantHero_Slap_Stop_Moving_And_Attacking", "ActionDuration"),
    "slap": ("AEO.GiantHero_LandingAEO.Damage", "BaseDamage"),
    "siegeShot": ("EXT.BowlerHero_SiegeProjectile", "Damage CrownTowerDamagePercent Speed Radius Gravity"),
    "siegeClose": ("EXT.BowlerHero_SiegeProjectile_CloseRange", "Gravity ConstantHeight"),
    "siegeLock": ("ACTION.Bowler_hero_no_attack_while_casting", "ActionDuration"),
    "siege": ("ACTION.BowlerHero_spawn_ability_buff", "SpawnTime"),
    "rage": ("ACTION.BerserkerHero_spawn_buff", "SpawnTime"),
    "flight": ("ACTION.WizardHero_self_buff", "SpawnTime"),
    "tornado": ("AEO.WizardHero_DamageAEO.Damage", "BaseDamage"),
}


def extract(pack):
    def read(path):
        data = pack.read(path)
        return lzma.decompress(data[:9]+bytes(4)+data[9:], format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode("utf-8-sig")

    mapping = json.loads((ROOT/"reference/client/apk-card-manifest.json").read_text())["rows"]
    mapping.update(json.loads((ROOT/"src/game/apk-extra-roster.json").read_text())["mapping"])
    ids = {v:k for k,v in mapping.items()}
    texts = {r["Name"]:r["EN"].replace("\\n"," ") for r in
             csv.DictReader(io.StringIO(read("csv_client/texts.csv")))}
    heroes = {}
    stats = {"refundMs":{}}
    files = {}
    if not pack.data_only:
        sc = runpy.run_path(str(ROOT / "scripts/import-apk-sprites.py"))
    for path in sorted(pack.hashes):
        if not path.startswith("csv_logic/characters/hero_form/") or not path.endswith("_hero_spell.toml"):
            continue
        spell = read(path)
        key = ids[re.search(r"\[SPELL_HERO\.(\w+)_hero\]", spell, re.I)[1]]
        if not pack.data_only:
            icon = re.search(r"IconSWF='([^']+)'", spell)[1]
            clip = re.search(r"IconFile='([^']+)'", spell)[1]
            parts = sc["animation"](pack.read(icon), 0, 0, None, still={clip})[clip]
            # Some portraits trim the transparent corners with an octagon.
            u, v = zip(*parts[0][0]["uv"])
            require(len(parts) == 1 and parts[0][0]["sheet"] == 0 and
                    min(u) == min(v) == 0 and max(u) > .995 and max(v) == 1,
                    "Hero card no longer fills its texture")
            face, w, h = sc["texture"](pack.read(icon[:-3]+"_0.sctx"), 8)
            require((w,h) == (197,250), "Unexpected Hero card dimensions")
            files["public/assets/ui/cards/portrait-hero-"+key+".webp"] = face
        unit = read(path.replace("_spell.toml",".toml"))
        if key == "barbarian-barrel":
            require("CanBePreCasted=true" in unit and "StateToSet='Ready'" in unit and
                    "(max_hp - hp) * BarbLog_hero_heal_percent / 100" in unit and
                    "NO_CLONE, NO_ATTACK, UNTARGETABLE" in unit, "Review Rowdy Reroll")
            launch,base = read("csv_logic/characters/barblogprojectile.toml").split("[PROJECTILE.BarbLogProjectileRolling]")
            require("DeflectBehaviour='NoDeflect'" in launch and
                    "DeflectBehaviour='InvertDirection,UseSpellsTowerDamageMul'" in base and
                    "DeflectedCharacterSpawn='BarbLogBarbarianHeroNaked'" in unit and
                    "OnDeflectedAction='barblog_hero_change_data'" in unit, "Review barrel deflection")
            globals_rows = csv.DictReader(io.StringIO(read("csv_logic/globals.csv")))
            stats["barrelLaunch"] = dict(distance=int(re.search(r"MinDistance=(\d+)",launch)[1]),
                speed=int(re.search(r"Speed=(\d+)",launch)[1]),
                reflectedTowerPercent=next(int(r["NumberValue"]) for r in globals_rows
                                           if r["Name"]=="DEFLECTED_SPELL_TOWERS_DMG_MUL"))
            stats["barrel"] = {field:int(re.search(r"^ +"+field+r"=(\d+)$",base,re.M)[1])
                               for field in ("Speed","ProjectileRange","ProjectileRadius","ProjectileRadiusY","SpawnCharacterDeployTime")}
        if key == "mega-minion":
            require("Filter='default_targets_no_towers'" in unit and
                    "StrategyList=['RESOLVER_STRATEGY_LOWEST_MAX_HP','RESOLVER_STRATEGY_FURTHEST_TARGET']" in unit
                    and "RemoveOnAttack=true" in unit and "Invisible=true" in unit, "Review Wounding Warp")
            stats["warpMark"] = dict(
                start=int(re.search(r"SubActionsDelay=\[(\d+),1500,0\]",unit)[1]),
                search=int(re.search(r"DelayBeforeSearchForNextTarget=(\d+)",unit)[1]),
                reach=int(re.search(r"target_in_range\((\d+)\)",unit)[1]))
            if not pack.data_only:
                source = re.search(r"SpellTargetIndicatorFilename='([^']+)'",unit)[1]
                indicator = re.search(r"SpellTargetIndicatorClipName='([^']+)'",unit)[1]
                parts = sc["animation"](pack.read(source),0,0,None,still={indicator})[indicator]
                require(parts and all(p[0]["sheet"]==0 for p in parts), "Unexpected Warp marker sheets")
                fields = runpy.run_path(str(ROOT/"scripts/import-apk-fields.py"))
                files["public/assets/ui/abilities/warp-target.png"] = fields["rasterize"](pack,[(source,0)],parts)
        if key == "balloon":
            require("TargetFilter='default_targets_no_towers_no_flying'" in unit
                    and "DeflectBehaviour='NoDeflect'" in unit and "RefundUntilDelivered=true" in unit
                    and "SubActionsDelay=[0,0,0,50,0]" in unit and "Delays=[50]" in unit
                    and "SpeedOverride='logX10000(max(5, BalloonHero_Skeletrooper_Speed_Rampup - 1)) / 80'" in unit
                    and "BalloonHero_Skeletrooper_Speed_Rampup + 2" in unit, "Review Balloon drop")
        if key == "ice-wizard":
            require("FilterIfNotBuffed=['IceWizardHeroCold','IceWizardHeroSlow']" in unit
                    and "FilterIfNotBuffedConditions=['CreatedByChecker']" in unit
                    and "LinkToInstigatorLife=true" in unit and "RefundUntilDelivered=true" in unit,
                    "Review Frosty Fella targeting")
            stats["cube"] = dict(
                delay=int(re.search(r"SubActionsDelay=\[0,(\d+),0\]",unit)[1]),
                offset=int(re.search(r"as_int\(#Radius\) \+ (\d+)",unit)[1]),
                emptyDelay=int(re.search(r"cube_wait_to_kill.OnActivateAction\][^\[]*SubActions=\[[^\]]*\]\s+SubActionsDelay=\[(\d+)\]",unit)[1]))
        if key == "giant":
            require("TargetSelectionMode='HighestCurrentHpIncludeShields'" in unit and
                    "WaitForTarget=true" in unit and "RefundUntilDelivered=true" in unit and
                    "DirectionMode='ToHorizontalCenterFromInstigator'" in unit, "Review Heroic Hurl")
        if key == "electro-wizard":
            attacks = re.findall(r"\[\[CHARACTER\.ElectroWizardHero\.AttackSequenceList\]\]([^\[]+)",unit)
            normal, first, repeat = [dict((k,int(v)) for k,v in re.findall(r"^ +(\w+)=(\d+)$",s,re.M))
                                     for s in attacks]
            require(first == repeat and first["CustomMultipleTargets"] == normal["CustomMultipleTargets"] == 2
                    and first["CustomRememberMultipleTargets"] == 1 and "KeepIconEvenWhenOutOfCharges=true" in unit, "Review Surging Strikes targeting")
            stats["surge"] = dict(**first, instantRange=int(re.search(r"target_in_range\((\d+)\)",unit)[1]))
        if key == "valkyrie":
            require("RefundUntilDelivered=true" in unit and "WaitForTarget=true" in unit
                    and "GroundCharacterTargetsNoInactive" in unit and "ValkyrieHero_SpinDuration + 250" in unit,
                    "Review Wild Whirlwind actions")
            stats["spinStart"] = dict(delay=int(re.search(r"SubActionsDelay=\[0,0,(\d+),0,50\]",unit)[1]))
        if key == "ice-golem":
            times = re.findall(r"\[\[ACTION.IceGolemiteHero_Select_Slow_Buff.SubActions\]\][^[]+?SpawnTime=(\d+)",unit)
            require(len(times)==4 and len(set(times))==1 and unit.count("FollowBehaviour='FollowParent'")==2
                    and unit.count("StayAfterParentDies=true")==2, "Review Snowstorm clocks")
            stats["stormSlow"] = dict(duration=int(times[0]))
        if key == "magic-archer":
            require("NO_MOVE_ALLOW_ATTRACT, AVOIDANCE_AS_OBSTACLE, NO_GIANTBUFFER_CHEF_ENCHANTMENT, NO_ATTACK" in unit
                    and "SubActionsDelay=[50,50,0,0,0,0,0,7000]" in unit, "Review Triple Threat actions")
            base = read("csv_logic/characters/elitearcher.toml")
            arrow = base.split("[PROJECTILE.EliteArcherArrow]")[1]
            stats["magicArrow"] = {field:int(re.search(r"^ +"+field+r"=(\d+)$",arrow,re.M)[1])
                                   for field in ("ProjectileRange","ProjectileRadius","Speed","ConstantHeight")}
            stats["magicArrow"]["start"] = int(re.search(r"ProjectileStartRadius=(\d+)",base)[1])
            stats["magicArrow"]["heroStart"] = int(re.search(r"ProjectileStartRadius=(\d+)",unit)[1])
            stats["magicArrow"]["buffDelay"] = 50
        if key == "goblins":
            group = unit.split("[ACTION.GoblinHero_Ability_Activated_Group]")[1].split(".StatsTags]")[0]
            waves = re.findall(r"Spawn_Second_Wave_(\d+)",group)
            require(waves == ["0","1"] and "NO_DAMAGE,NO_CHECKCOLLISIONS,UNTARGETABLE" in unit,
                    "Review Banner Brigade actions")
            delays = json.loads(re.search(r"SubActionsDelay=(.+)",group)[1])
            offsets = []
            for wave in waves:
                block = unit.split("[ACTION.GoblinHero_Spawn_Second_Wave_"+wave+"]")[1].split("[")[0]
                require("UseDeploy=true" in block and "SpawnData='Goblin_dummy'" in block and
                        "y - (-500 * team_y_direction(team_index))" in block, "Review Goblin deployment")
                sign, x = re.search(r"XPositionExpression='x ([+-]) \((\d+) ",block).groups()
                offsets.append(int(sign+x))
            stats["banner"] = dict(window=int(re.search(r"Intervals=\[(\d+)\]",unit)[1]),
                deploy=int(re.search(r"\[EXT.Goblin_dummy\][^[]+DeployTime=(\d+)",unit)[1]),
                offsets=offsets, forward=500, delays=delays[1:-1], remove=delays[-1])
        if key == "mini-pekka":
            quest = re.search(r"\[ACTION.MiniPekkaHero_run_timer_continuous\](.*?)\n *\[ACTION",unit,re.S)[1]
            def field(name):
                return json.loads(re.search(r"^ +"+name+"=(.+)$",quest,re.M)[1])
            boosts = field("AbilityButtonTextFieldValues")
            require(boosts == list(map(int,re.findall(r"RelativeLevelAdjustmentExpression='(\d+)'",unit)))
                    and len(boosts)==field("MaxResets")+1, "Check Breakfast Boost levels")
            interval, = field("Intervals")
            hit, = field("AmountToIncreaseOnUpgradeBarList")
            rare = []
            for row in csv.DictReader(io.StringIO(read("csv_logic/rarities.csv"))):
                if row["Name"]=="Rare":
                    rare = [100]
                    first = int(row["RelativeLevel"])+1
                elif row["Name"] and rare:
                    break
                if rare and row["PowerLevelMultiplier"]:
                    rare.append(int(row["PowerLevelMultiplier"]))
            require(len(rare)>=14, "Missing Rare power curve")
            stats["breakfast"] = dict(delay=field("StartTimerDelay"), interval=interval, hit=hit,
                                      boosts=boosts, first=first, power=rare)
        if key == "bowler":
            sequences = re.findall(r"\[\[EXT\.BowlerHero\.AttackSequenceList\]\]([^\[]+)",unit)
            require(len(sequences)==3 and "SpeedMultiplier=-100" in unit, "Check siege mode")
            far, close = [dict((k,int(v)) for k,v in re.findall(r"^ +(\w+)=(\d+)$",s,re.M))
                          for s in sequences[1:]]
            for field in ("CustomRange","CustomSightRange","HitSpeedMultiplier"):
                require(far[field] == close[field], "Check siege mode "+field)
            stats["siegeAttack"] = dict(**far, closeRadius=close["CustomProjectileStartRadius"],
                                         closeHeight=close["CustomProjectileStartZ"],
                                         closeRange=int(re.search(r"target_in_range\((\d+)\)",unit)[1]))
        for name, (source, keys) in combat.items():
            block = re.search(r"\[" + re.escape(source) + r"\]([^\[]+)", unit)
            if name == "cadet":
                # The client health-bar array occurs before CollisionRadius.
                block = re.search(r"\[CHARACTER\.SkeletonTrooper\](.*?)(?=\n +\[)",unit,re.S)
            if block:
                require(name not in stats, "Duplicate Hero combat source: "+source)
                values = dict(re.findall(r"^ +(\w+)=(-?\d+|true|false)$", block[1], re.M))
                stats[name] = {key:json.loads(values[key]) for key in keys.split()}
        section = re.search(r"\[ABILITY\.[^\]]+\]([^\[]+)",unit,re.I)[1]
        fields = dict(re.findall(r"^ *(\w+)='?([^'\n]+)",section,re.M))
        if "RefundWindow" in fields:
            stats["refundMs"][key] = int(fields["RefundWindow"])
        heroes[key] = dict(name=texts[fields["TID"]], description=texts[fields["TID_INFO"]],
                           cost=int(fields["ManaCost"]), cast=int(fields["CastTime"]),
                           trigger=int(fields["TriggerDelay"]), charges=int(fields["MaxCharges"]))
    expected = combat.keys() | {"siegeAttack","breakfast","banner","magicArrow","stormSlow","spinStart","surge","refundMs","cube","warpMark","barrel","barrelLaunch"}
    require(stats.keys() == expected, "Missing Hero combat section: "+str(expected-stats.keys()))
    files["src/game/apk-hero-combat.json"] = json.dumps(stats, indent=2, sort_keys=True)+"\n"
    require(len(heroes)==18,"Hero spell count changed")
    files["src/game/apk-heroes.json"] = json.dumps(heroes,indent=2,ensure_ascii=False)+"\n"
    return files


if __name__ == "__main__":
    run(extract, __doc__)
