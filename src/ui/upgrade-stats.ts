import { barrage, closeAxe, hunterVolley, powerShot, rageSpear, sniper } from "../game/evolution-aim";
import { barrelDrop, deathBlastFor, deathBombFor, deathEffects } from "../game/death-effects";
import charge from "../game/apk-charge-settings.json" with { type: "json" };
import { summonProfile } from "../game/summon-clock";
import { breakfastStages } from "../game/breakfast";
import { HERO_COMBAT_RULES, WIND_RULES, CARD_EFFECT_RULES, REROLL_RULES, WARP_RULES, CADET_RULES, CUBE_RULES, HURL_RULES, SURGE_RULES, WHIRLWIND_RULES, STORM_RULES, ARCHER_HERO_RULES, BANNER_RULES, BREAKFAST_RULES, CURRENT_RULES, SIEGE_RULES } from "../game/match-pacing";
import { beamStages } from "../game/inferno";
import { championHits, isChampion } from "../game/champions";
import { copyLevel } from "../game/mirror";
import { nativeCrownAmount } from "../game/crown-damage";
import { surgeTowerDamage } from "../game/electro-bolts";
import { levelAmount } from "../game/battle-levels";
import { CARD_MAP, type CardId } from "../game/cards";
import { cardShieldHitpoints } from "../game/combat";
import { freezeDamage } from "../game/freeze";
import { lightningDamage } from "../game/strike-spells";
import { fireVortex, tornadoRules, whirlwind } from "../game/tornado-clock";
import { poisonRules } from "../game/poison-clock";
import { logTowerDamage } from "../game/log-roll";
import { fields, isExtraSpell } from "../game/extra-spells";
import bottle from "../game/apk-rage-settings.json" with { type: "json" };
import { directShot } from "../game/direct-spells";
import { heroStats as stats, isHero, type Hero } from "../game/heroes";
import { healingStats } from "./healing-stats";
import { evo, evolvedBatHp } from "../game/evolutions";

export type CardForm = "hero" | "evo" | "";
type Values = [string, number][];
const heroValues: Partial<Record<Hero, Values>> = {
  bowler: [["Siege damage", stats.siegeShot.Damage]],
  knight: [["Shield", stats.shield.ShieldHitpoints]],
  musketeer: [["Turret hitpoints", stats.turret.Hitpoints], ["Turret damage", stats.shot.Damage]],
  balloon: [["Cadet hitpoints", stats.cadet.Hitpoints], ["Landing damage", stats.landing.BaseDamage]],
  "dark-prince": [["Rhino hitpoints", stats.rhino.Hitpoints], ["Rhino damage", stats.rhino.Damage]],
  valkyrie: [["Damage per spin", stats.spinDamage.BaseDamage], ["Tower damage per spin", stats.spinDamage.TowerDamage]],
  "electro-wizard": [["Surge damage per beam", stats.surge.Damage]],
  "ice-golem": [["Damage per hit", stats.stormDamage.BaseDamage], ["Tower damage per hit", stats.stormDamage.TowerDamage]],
  "ice-wizard": [["Snowman hitpoints", stats.snowman.Hitpoints], ["Freeze damage", stats.freeze.BaseDamage]],
  "magic-archer": [["Decoy hitpoints", stats.decoy.Hitpoints], ["Damage per arrow", stats.triple.Damage]],
  "mega-minion": [["Warp damage", stats.warp.Damage]],
  tombstone: [["Queen hitpoints", stats.queen.Hitpoints], ["Queen damage", stats.queen.Damage]],
  giant: [["Landing damage", stats.slap.BaseDamage]],
  wizard: [["Tornado damage", stats.tornado.BaseDamage]],
};

function heroAmounts(id: Hero, level: number): Values {
  const amount = (base: number) => levelAmount(id, level, Math.floor(base * 256 / 100));
  const rows: Values = (heroValues[id] ?? []).map(([label, base]) => [label, amount(base)]);
  // Crown modifiers on these projectiles apply after level scaling. Other
  // effects have their own authored tower amounts, scaled independently.
  switch (id) {
    case "mini-pekka": {
      const max = breakfastStages(level).at(-1)!;
      rows.push(["Max boost level", max.level], ["Max boost HP", max.maxHp], ["Max boost damage", max.damage]);
      break;
    }
    case "bowler":
      rows.push(["Siege tower damage", nativeCrownAmount(amount(stats.siegeShot.Damage), stats.siegeShot.CrownTowerDamagePercent)]);
      break;
    case "electro-wizard":
      rows.push(["Tower damage per beam", surgeTowerDamage(amount(stats.surge.Damage))]);
      break;
    case "balloon":
      rows.push(["Landing tower damage", amount(stats.landing.TowerDamage)],
        ["Cadet damage", amount(stats.cadet.Damage)],
        ["Cadet tower damage", Math.floor(amount(stats.cadet.Damage) * (100 + stats.cadet.CrownTowerDamagePercent) / 100)]);
      break;
    case "ice-wizard":
      rows.push(["Freeze tower damage", amount(stats.freeze.TowerDamage)]);
      break;
    case "musketeer":
      rows.push(["Turret deploy damage", amount(stats.turretDeploy.Damage)]);
      break;
    case "dark-prince":
      rows.push(["Dismount damage", amount(stats.dismount.Damage)],
        ["Rider hitpoints", amount(stats.walker.Hitpoints)], ["Rider damage", amount(stats.walker.Damage)]);
      break;
  }
  return rows;
}

export function heroDetails(id: Hero, version: number = CURRENT_RULES, level = 11, { boostTable = false } = {}) {
  if (id === "electro-wizard" && version < SURGE_RULES) return [];
  if (id === "valkyrie" && version < WHIRLWIND_RULES) return [];
  if (id === "ice-golem" && version < STORM_RULES) return [];
  if (id === "magic-archer" && version < ARCHER_HERO_RULES)
    return ["Decoy hitpoints · " + Math.floor(stats.decoy.Hitpoints*256/100)];
  if (id === "bowler" && version < SIEGE_RULES) return [];
  if (id === "goblins" && version >= BANNER_RULES) {
    const { window, offsets, deploy } = stats.banner;
    return [`Banner · ${window/1000} s`, `Reinforcements · ${offsets.length} Goblins`, `Deploy time · ${deploy/1000} s`];
  }
  if (id === "mini-pekka" && version >= BREAKFAST_RULES) {
    const { delay, interval, hit } = stats.breakfast;
    const boosts = breakfastStages(level).map(stage => stage.gain);
    const maxStats = version === CURRENT_RULES && !boostTable ? heroAmounts(id, level).map(([label,n]) => label + " · " + n) : [];
    return [...maxStats, `Levels · +${boosts.join(" / +")}`, `Cooking starts after ${delay/1000} s`, `Cooking time · ${interval/1000} s per stage`,
      `Progress per hit · ${hit/1000} s`, `Heal · ${stats.breakfastHeal.DefaultValue}% of missing health`];
  }
  const clocks: Partial<Record<Hero, [string, number]>> = {
    knight: ["Taunt", stats.taunt.ValidDuration],
    musketeer: ["Turret lifetime", stats.turret.LifeTime],
    "ice-wizard": ["Snowman lifetime", stats.snowman.LifeTime],
    giant: ["Stun", stats.stun.SpawnTime],
    bowler: ["Siege", stats.siege.SpawnTime],
    berserker: [version >= CARD_EFFECT_RULES ? "Cannot fall below 1 HP" : "Invulnerability", stats.rage.SpawnTime],
    wizard: ["Flight", stats.flight.SpawnTime],
  };
  const clock = clocks[id];
  if (id === "wizard" && version >= WIND_RULES) return [
    `Flight · ${stats.flight.SpawnTime / 1000} s`,
    "Each shot leaves a fire vortex at the point of impact.",
  ];
  const amounts: Values = version === CURRENT_RULES ? heroAmounts(id, level)
    : (heroValues[id] ?? []).map(([label, base]) => [label, Math.floor(base * 256 / 100)]);
  const rows = amounts.map(([label, amount]) => label + " · " + amount);
  if (id === "barbarian-barrel" && version >= REROLL_RULES) rows.push(
    `Restores ${stats.rerollHeal.DefaultValue}% of missing hitpoints`,
    `Second roll · ${stats.rerollShot.ProjectileRange/1000} tiles · ${stats.rerollShot.CrownTowerDamagePercent}% Crown Tower damage`,
    `Launch delay · ${stats.reroll.SpawnDelay/1000} s · Redeploy · ${stats.reroll.DeployDuration/1000} s`);
  if (id === "mega-minion" && version >= WARP_RULES) rows.push(
    "Lowest maximum hitpoints · Farthest breaks ties",
    `First mark · ${stats.warpMark.start/1000} s · Retarget · ${stats.warpMark.search/1000} s`,
    `Return · On target death or after ${stats.warpWindow.ReturnDelay/1000} s`);
  if (id === "balloon" && version >= CADET_RULES) rows.push(
    `Ground target range · ${stats.dropRange.Radius/1000} tiles`,
    `Landing radius · ${stats.landingArea.Radius/1000} tiles`,
    `Deploy time · ${stats.dropShot.SpawnCharacterDeployTime/1000} s`);
  if (id === "ice-wizard" && version >= CUBE_RULES) rows.push(
    "Targets the nearest enemy slowed by this Ice Wizard",
    `Freeze radius · ${stats.freezeArea.Radius/1000} tiles`,
    `Slow after release · ${stats.cubeSlow.SpawnTime/1000} s`);
  if (id === "giant" && version >= HURL_RULES) rows.push(
    `Target range · ${stats.hurlRange.Radius/1000} tiles`,
    "Highest hitpoints including shields",
    `Flight · ${stats.hurlFlight.Duration/1000} s · Landing radius · ${stats.hurlImpact.Radius/1000} tile`,
    "Elixir refunded if defeated before finding a troop");
  if (id === "electro-wizard") rows.push(
    `Surging Strikes · ${stats.surgeTime.SpawnTime/1000} s · ${stats.surge.CustomMultipleTargets} beams`,
    `Attack speed · ${stats.surge.HitSpeedMultiplier/100}×`,
    `Stun · ${stats.surge.CustomBuffOnDamageTime/1000} s`,
    `Crown Tower damage · ${stats.surgeBuff.CharacterCrownTowerDamagePercent}%`);
  if (id === "valkyrie") rows.push(
    `Wild Whirlwind · ${stats.spinClock.DefaultValue/1000} s · ${stats.whirlwind.Radius/1000} tiles`,
    `Target range · ${stats.spinRange.Radius/1000} tiles`,
    `Hit interval · ${stats.spinPulse.Interval/1000} s`,
    `Damage reduction · ${stats.spinDefense.DamageReduction}%`,
    "Elixir refunded if defeated before finding a target");
  if (id === "ice-golem") rows.push(
    `Snowstorm · ${stats.storm.LifeDuration/1000} s · ${stats.storm.Radius/1000} tiles`,
    `Hit interval · ${stats.storm.HitSpeed/1000} s`,
    `Slow · ${-stats.stormBuff.SpeedMultiplier}% for ${stats.stormSlow.duration/1000} s`);
  if (id === "magic-archer") rows.push(
    `Decoy lifetime · ${stats.decoyDuration.Interval/1000} s`,
    `Retreat · ${-stats.archerWarp.WarpY/1000} tiles`,
    `Triple shot · ${stats.triple.ProjectileRange/1000} tiles within ${stats.tripleWindow.ActionDuration/1000} s`);
  if (id === "bowler") rows.push("Range · " + stats.siegeAttack.CustomRange / 1000 + " tiles",
    "Blast radius · " + stats.siegeShot.Radius / 1000 + " tiles");
  if (id === "knight" && version >= HERO_COMBAT_RULES)
    rows.push(`Shield duration · Up to ${stats.shieldBuff.SpawnTime/1000} s`, `Taunt radius · ${stats.tauntArea.Radius/1000} tiles`);
  if (clock) rows.push(clock[0] + " · " + clock[1] / 1000 + " s");
  return rows;
}

// Show per-body values, and per-wave spell hits. All members of a mixed
// squad use the purchased card's rarity curve.
export function collectionStats(id: CardId, level: number, form: CardForm = ""): Values {
  const rows: Values = [];
  function body(member: CardId, prefix = "") {
    const card = CARD_MAP[member];
    const hp = member === "skeleton-barrel" && form === "evo" ? barrelDrop.hp : card.hp;
    rows.push([prefix + "Hitpoints", hp], [member === "hunter" ? "Damage per pellet" : prefix + "Damage", card.damage],
      [prefix + "Shield", cardShieldHitpoints(member)]);
  }
  const shot = directShot(id);
  if (id === "mirror")
    return [["Copied level",copyLevel(level)]];
  if (shot) {
    const suffix = id === "arrows" ? " per wave" : "";
    rows.push(["Damage" + suffix, shot.damage], ["Tower damage" + suffix, shot.towerDamage]);
  } else if (id === "clone") {
    return [["Clone level",level]];
  } else if (id === "log" || id === "rage") {
    rows.push(["Damage", CARD_MAP[id].damage], ["Tower damage", id === "log" ? logTowerDamage : bottle.towerDamage]);
  } else if (id === "lightning" || id === "freeze") {
    const hit = (kind: "tower" | "troop") => id === "freeze" ? freezeDamage({kind}) : lightningDamage({kind},true);
    rows.push(["Damage", hit("troop")], ["Tower damage",hit("tower")]);
  } else if (id === "tornado" || id === "poison") {
    const profile = id === "tornado" ? tornadoRules : poisonRules;
    rows.push(["Damage per hit", profile.damage], ["Tower damage per hit", profile.towerDamage]);
  } else if (id === "void") {
    fields.void.tiers.forEach((tier,i)=>{
      const group = ["One target","2–4 targets","5+ targets"][i];
      rows.push([group,tier.BaseDamage],[group+" · Tower",tier.TowerDamage]);
    });
  } else if (id === "inferno-dragon" || id === "inferno-tower") {
    rows.push(["Hitpoints", CARD_MAP[id].hp]);
    beamStages(id, form === "evo").forEach((damage, i) => rows.push([`Stage ${i + 1} damage`, damage]));
  } else if (id === "goblin-gang") {
    body("goblins", "Goblin · ");
    body("spear-goblins", "Spear Goblin · ");
  } else if (id === "rascals") {
    body(id, "Boy · ");
    body("rascal-girl", "Girl · ");
  } else if (id === "goblinstein") {
    body(id, "Monster · ");
    body("goblinstein-doctor", "Doctor · ");
  } else if (id === "spirit-empress") {
    body("merge-maiden-normal", "Ground · ");
    body(id, "Flying · ");
  } else if (id === "goblin-barrel") body("goblins", "Goblin · ");
  else if (id === "barbarian-barrel") body("barbarians", "Barbarian · ");
  else if (id === "graveyard") body("skeletons", "Skeleton · ");
  else if (CARD_MAP[id].kind !== "spell") body(id === "minion-horde" ? "minions" : id);
  if (id === "royal-delivery") body("royal-recruits","Recruit · ");
  if (isExtraSpell(id) && id !== "void") rows.push(["Damage per hit", CARD_MAP[id].damage]);
  if (id==="earthquake") rows.push(["Building damage per hit",fields.quake.BuildingDamage],["Tower damage per hit",fields.quake.TowerDamage]);
  if (id==="goblin-curse") {
    rows.push(["Tower damage per hit",fields.curse.TowerDamage]);
    body("goblins","Goblin · ");
  }
  if (id==="vines") rows.push(["Tower damage per hit",fields.vines.TowerDamage]);
  const death = deathEffects();
  const bomb = deathBombFor(id);
  if (bomb) rows.push(["Death bomb damage", bomb.damage]);
  const blast = deathBlastFor(id);
  if (blast) rows.push([id === "skeleton-barrel" ? "Damage per drop" : "Death damage", blast.damage]);
  if (id === "golem")
    rows.push(["Death damage", death.blasts.golem.damage], ["Golemite death damage", death.blasts.golemite.damage]);
  if (id === "ice-golem") rows.push(["Death damage", death.ice.damage]);
  if (id === "lumberjack")
    rows.push(["Bottle damage", CARD_MAP.rage.damage], ["Bottle Crown Tower damage", bottle.towerDamage]);
  if (id === "battle-ram" || id === "prince" || id === "dark-prince")
    rows.push(["Charge damage", charge.chargeDamage[id]]);
  const spawn = id === "golem" || id === "lava-hound" ? death[id].card
    : id === "battle-ram" ? "barbarians"
    : id === "skeleton-barrel" ? "skeletons"
    : summonProfile(id)?.child as CardId | undefined;
  if (spawn) {
    const child = CARD_MAP[spawn];
    rows.push(["Spawn hitpoints", child.hp], ["Spawn damage per hit", child.damage]);
  }
  if (isChampion(id)) rows.push(...championHits(id));
  if (form === "hero" && id === "wizard") {
    rows.push(["Air shot damage", fireVortex.shot], ["Vortex per hit", fireVortex.damage]);
  }
  if (form === "evo" && id === "valkyrie")
    rows.push(["Whirlwind per hit", whirlwind.damage], ["Tower per hit", whirlwind.towerDamage]);
  if (form === "evo" && id === "wizard")
    rows.push(["Shield", evo.shield], ["Shield blast", evo.burst]);
  if (form === "evo" && id === "elite-barbarians")
    rows.push(["Spear damage", rageSpear.damage]);
  if (form === "evo" && id === "cannon")
    rows.push(["Barrage per shell", barrage.damage], ["Tower per shell", barrage.towerDamage]);
  const values: Values = rows.filter(([, amount]) => amount > 0)
    .map(([label, amount]) => [label, levelAmount(id, level, amount)]);
  if (id === "skeleton-barrel" && form === "evo")
    values.push(["First drop HP", Math.floor(levelAmount(id, level, barrelDrop.hp) * barrelDrop.threshold / 100)]);
  if (id === "hunter")
    values.push(["Full volley", levelAmount(id, level, CARD_MAP[id].damage) * hunterVolley.pellets]);
  if (form === "evo" && (id === "archers" || id === "musketeer" || id === "executioner")) {
    const hit = levelAmount(id, level, CARD_MAP[id].damage);
    if (id === "archers") values.push(["Power Shot", powerShot.damage(hit)]);
    if (id === "musketeer") values.push(["Sniper damage", sniper.damage(hit)]);
    if (id === "executioner") values.push(["Close hit", closeAxe.damage(hit)]);
  }
  if (form === "hero" && id !== "wizard" && isHero(id)) values.push(...heroAmounts(id, level));
  // Single troops start with the per-body HP row. Apply the Bat bonus
  // after leveling, in the same order as deployment.
  if (id === "bats" && form === "evo") values[0][1] = evolvedBatHp(values[0][1]);
  values.push(...healingStats(id, level, form === "evo", values[0]?.[1] ?? 0));
  return values;
}

export function upgradeStats(id: CardId, level: number, form: CardForm = "") {
  const next = collectionStats(id, level + 1, form);
  return collectionStats(id, level, form).map(([label, before], index) => ({
    label, before, after: next[index][1],
  })).filter(row => row.after > row.before);
}
