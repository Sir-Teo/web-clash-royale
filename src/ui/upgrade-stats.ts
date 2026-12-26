import { WIND_RULES, CARD_EFFECT_RULES, REROLL_RULES, WARP_RULES, CADET_RULES, CUBE_RULES, HURL_RULES, SURGE_RULES, WHIRLWIND_RULES, STORM_RULES, ARCHER_HERO_RULES, BANNER_RULES, BREAKFAST_RULES, CURRENT_RULES, SIEGE_RULES } from "../game/match-pacing";
import { drillStats } from "../game/champions";
import { copyLevel } from "../game/mirror";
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

function heroAmounts(id: Hero): Values {
  return (heroValues[id] ?? []).map(([label, base]) => [label, Math.floor(base * 256 / 100)]);
}

export function heroDetails(id: Hero, version: number = CURRENT_RULES) {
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
    const { boosts, interval, hit } = stats.breakfast;
    return [`Levels · +${boosts.join(" / +")}`, `Cooking time · ${interval/1000} s per stage`,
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
  const rows = heroAmounts(id).map(([label, amount]) => label + " · " + amount);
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
  if (clock) rows.push(clock[0] + " · " + clock[1] / 1000 + " s");
  return rows;
}

// Show per-body values, and per-wave spell hits. All members of a mixed
// squad use the purchased card's rarity curve.
export function collectionStats(id: CardId, level: number, form: CardForm = ""): Values {
  const rows: Values = [];
  function body(member: CardId, prefix = "") {
    const card = CARD_MAP[member];
    rows.push([prefix + "Hitpoints", card.hp], [prefix + "Damage", card.damage],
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
  if (id === "mighty-miner") rows.push(["Stage 2 damage", drillStats.middle],
    ["Stage 3 damage", drillStats.maximum], ["Bomb damage", drillStats.bomb]);
  if (form === "hero" && id === "wizard") {
    rows.push(["Air shot damage", fireVortex.shot], ["Vortex per hit", fireVortex.damage]);
  } else if (form === "hero" && isHero(id)) rows.push(...heroAmounts(id));
  if (form === "evo" && id === "valkyrie")
    rows.push(["Whirlwind per hit", whirlwind.damage], ["Tower per hit", whirlwind.towerDamage]);
  if (form === "evo" && id === "wizard")
    rows.push(["Shield", evo.shield], ["Shield blast", evo.burst]);
  const values: Values = rows.filter(([, amount]) => amount > 0)
    .map(([label, amount]) => [label, levelAmount(id, level, amount)]);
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
