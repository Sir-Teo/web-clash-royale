"""Extract secondary attacks, transformation stats and form effects from the pinned split."""
from functools import lru_cache
import json
import lzma
import re
from lib.apk import require, run


def extract(pack):
    @lru_cache(None)
    def read(file):
        path, = (k for k in pack.hashes if k.startswith("csv_logic/characters/") and k.endswith("/" + file + ".toml"))
        data = pack.read(path)
        return lzma.decompress(data[:9] + bytes(4) + data[9:], format=lzma.FORMAT_ALONE,
                               memlimit=64 << 20).decode("utf-8-sig")

    def stats(file, keys, section=None):
        text = read(file)
        if section:
            text = text.split("[" + section + "]", 1)[1].split("\n [", 1)[0]
        result = {}
        for key in keys.split():
            values = set(re.findall(r"^ +" + key + r"=(-?\d+|\[[-\d, ]+\])\s*$", text, re.M))
            require(len(values) == 1, f"Check {file} {section} {key}: {values}")
            result[key] = json.loads(values.pop())
        return result

    data = dict(
        tombGuard=[stats("tombstone_hero", "DeployTime RelativeX RelativeY", f"ACTION.TombstoneHero_Monster_DeathSpawn_{i}") for i in range(1,5)],
        spearClock=stats("angry_barbarian_evo","Interval StartCounterAt","ACTION.AngryBarbarian_EV1_timer_action"),
        beamDamage=[int(n) for n in re.findall(r"^ +Damage=(\d+)$", read("inferno_dragon_ev1"), re.M)],
        beamThresholds=[int(n) for n in re.findall(r"InfernoDragon_EV1_AttackCount < (\d+)", read("inferno_dragon_ev1"))[:3]],
        ghost=stats("ghost_ev1", "Damage Hitpoints DeployTime HitSpeed", "EXT.Ghost_EV1_Summon_Base"),
        ghostArea=stats("ghost_ev1", "BaseDamage Radius", "AEO.Ghost_EV1_Summon_Damage_Area"),
        ghostSpawn=stats("ghost_ev1", "SummonDistance DamageAEOSpawnDelay"),
        ghostLife=stats("rage_barbarian_evo","SpawnTime","ACTION.add_buff_for_count_lifetime"),
        poisonClock=stats("blowdart_goblin_evo","SpawnInterval Duration CrownTowerDuration","ACTION.blowdart_evo_darts_controller"),
        veilLife=stats("minion_horde_ev1","SpawnTime","ACTION.MinionHorde_EV1_ApplyGhostBuff"),
        mortarInterval=int(re.search(r"HitSpeed=\['=',(\d+)\]",read("mortar_ev1"))[1]),
        rolls=stats("snowball_ev1","Speed DistanceY Radius BuffTime","ACTION.SnowballSpell_EV1_rolling_projectile"),
        giant=stats("giant_ev1","LifeDuration HealthPercentages"),
        giantClock=stats("giant_ev1","Interval","ACTION.giant_evo_start_interval"),
        giantRadii=[int(n) for n in re.findall(r"^ +Radius=(\d+)$",read("giant_ev1"),re.M)],
        uppercut=stats("mega_knight_ev1","PushBackStrength Duration"),
        wind=stats("baby_dragon_ev1","Height Width LifeDuration OffsetY SpawnTime StayAliveAfterParentDiesDuration"),
        tailwind=stats("baby_dragon_ev1","SpeedMultiplier","BUFF.BabyDragon_EV1_wind_buff_positive"),
        headwind=stats("baby_dragon_ev1","SpeedMultiplier","BUFF.BabyDragon_EV1_wind_buff_negative"),
        drillGuards=[stats("goblin_drill_ev1","DeployTime RelativeX",f"ACTION.GoblinDrill_EV1_Spawn_Goblin{i}") for i in range(1,4)],
        furnace=stats("furnace_ev1","Interval","ACTION.Furnace_EV1_Quick_Spawn"),
        trap=stats("hunter","MultipleProjectiles ProjectileRange ProjectileRadius RandomDelay"),
        pellet=stats("hunter","Speed","PROJECTILE.HunterProjectile"),
        rocket=stats("firecracker","AttackPushBack"),
        fragments=stats("firecracker","Speed SpawnCount ProjectileRange ProjectileRadius","PROJECTILE.FirecrackerExplosion"),
        sparkEnds=stats("firecracker_ev1","Radius LifeDuration","AEO.FirecrackerFireworksSmall_EV1"),
        lightning=stats("electro_dragon_ev1","Speed Damage BuffTime","PROJECTILE.electro_dragon_ev1_lightning_1"),
        healer=stats("battlehealer", "Radius BuffTime HitFrequency"),
        arrival=stats("battlehealer", "BaseHealing", "BUFF.BattleHealerSpawnBuff.Heal"),
        healing=stats("battlehealer", "BaseHealing", "BUFF.BattleHealerAll.Heal"),
        drill=stats("goblindrilldig", "BaseDamage TowerDamage Radius Pushback SpawnPauseTime SpawnStartTime"),
        demolisher=stats("goblin_demolisher", "Damage Radius Pushback", "PROJECTILE.GoblinDemolisherDeathProjectile"),
        phoenix=stats("phoenix", "Damage Radius Pushback", "PROJECTILE.PhoenixFireball"),
        hatch=stats("phoenix", "DeployTime", "CHARACTER.PhoenixNoRespawn"),
        barrel=stats("skeleton_balloon", "BaseDamage Radius Pushback Count SpawnRadius"),
        breaker=stats("wallbreaker", "Damage Radius"),
        queen=stats("archer_queen", "BuffTime HitSpeedMultiplier SpeedMultiplier"),
        bear=stats("berserker_hero", "HitSpeedMultiplier SpeedMultiplier DamageMultiplier CharacterCrownTowerDamagePercent"),
        wizard=stats("wizard_hero", "SpeedMultiplier Radius BaseDamage HitFrequency AttractPercentage"),
        airShot=stats("wizard_hero", "Damage", "EXT.WizardHeroAbilityProjectile"),
        vortex=stats("wizard_hero", "LifeDuration", "AEO.WizardHero_MiniTornadoAEO"),
        general=stats("skeleton_army_ev1", "Hitpoints ShieldHitpoints Damage Range HitSpeed CollisionRadius DeployDelay", "CHARACTER.SkeletonArmy_EV1_General_Base"),
        spectral=stats("skeleton_army_ev1", "Hitpoints Speed", "EXT.SkeletonArmy_EV1_Spectral"),
        hog=stats("royal_hog_ev1", "BaseDamage Radius"),
        skeletonBarrel=stats("skeleton_balloon_ev1", "Hitpoints HealthPercentages"),
        runner=stats("wallbreaker_ev1", "Hitpoints Speed DeployTime", "CHARACTER.Wallbreaker_mini"),
        runnerHit=stats("wallbreaker_ev1", "Damage Radius", "PROJECTILE.WallbreakerMiniProjectile"),
        brokenBarrel=stats("wallbreaker_ev1", "Damage Radius CrownTowerDamagePercent", "PROJECTILE.WallbreakerBarrelExplosion_EV1"),
        recoil=stats("royalgiant_ev1", "BaseDamage TowerDamage Pushback"),
        charge=stats("recruit_ev1", "ChargeSpeedMultiplier DamageSpecial OverrideChargeRange"),
        dragon=stats("electro_dragon_ev1", "ChainRange MaximumTargetsToRememberForRepeatChecks"),
        chain=stats("electro_dragon_ev1", "Damage Speed BuffTime", "EXT.electro_dragon_ev1_lightning_2"),
        tank=stats("inferno_dragon_ev1", "DefaultValue"),
        goblins=stats("goblin_giant_ev1", "Interval"),
        axe=stats("axeman_ev1", "Damage StrongDamage StrongDamageRange FirstStrongHitPushback", "ACTION.AxeMan_EV1_Projectile_Controller"),
        mortar=stats("mortar_ev1", "SpawnCharacterDeployTime Damage Speed Radius"),
        bomber=stats("bomber_ev1", "SpawnChain ProjectileRange Damage Speed Radius"),
        musketeer=stats("musketeer_ev1", "AmmoCount SnipeSideClip SnipeMaxRange SnipeMinRange Speed"),
        net=stats("hunter_ev1", "Cooldown InitialCooldown TrapCastTime Range TotalDuration Speed"),
        witch=stats("witch_ev1", "ConstantFlightDuration BaseHealing MaxHealPercent"),
        veil=stats("minion_horde_ev1", "HitSpeedMultiplier SpeedMultiplier"),
        cage=stats("goblin_cage_ev1", "CaptureRadius HitFrequency DamagePerHit CaptureDragTime CaptureCooldown"),
        drillEvo=stats("goblin_drill_ev1", "HideTime HideHpThresholds SpawnCharaterRadius"),
        pulse=stats("electro_giant_ev1", "Interval StartCounterAt MaxRadius LifeDuration"),
        tesla=stats("tesla_ev1", "MaxRadius BaseDamage TowerDamage SpawnTime LifeDuration"),
        cannon=stats("cannon_ev1", "BombAbsoluteHorizontalOffsets BombVerticalOffsets BaseDamage TowerDamage Pushback"),
        cannonShot=stats("cannon_ev1", "Radius", "EXT.Cannon_EV1_barrage_projectile"),
        princess=stats("princess_ev1", "Radius BuffTime HitSpeed LifeDuration", "AEO.Princess_EV1_DeathFreeze"),
        frost=stats("princess_ev1", "BaseDamage"),
        ice=stats("icespirits_ev1", "HitSpeedOffset BuffTime BaseDamage Radius"),
        poison=stats("blowdart_goblin_evo", "DamageList StackAmountChecks CrownDamageDamageMultiplier"),
        fire=stats("firecracker_ev1", "BaseDamage TowerDamage HitFrequency SpeedMultiplier"),
        sparks=stats("firecracker_ev1", "Radius LifeDuration", "AEO.FirecrackerFireworksBig_EV1"),
        ram=stats("battleram_ev1", "AttackPushBack BaseDamage PushBackStrength PushBackRadius"),
        spear=stats("angry_barbarian_evo", "CustomRange Radius LifeDuration"),
        spearHit=stats("angry_barbarian_evo", "Damage", "EXT.AngryBarbarian_EV1_RangedProjectile"),
    )
    require(len(data["beamThresholds"]) == 3 and len(data["beamDamage"]) == 4, "Inferno stages changed")
    barrage = read("cannon_ev1").split("BombAreaEffectObjects=[")[1].split("]")[0]
    data["cannonDelays"] = [stats("cannon_ev1", "LifeDuration", "AEO."+name)["LifeDuration"]
                            for name in re.findall(r"'([^']+)'", barrage)]
    require(len(data["cannonDelays"]) == 9, "Check barrage positions")
    return {"src/game/apk-card-effects.json": json.dumps(data, indent=2) + "\n"}


if __name__ == "__main__":
    run(extract, __doc__)
