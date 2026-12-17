import wizards from "./apk-wizard-settings.json" with { type: "json" };
import direct from "./apk-direct-settings.json" with { type: "json" };
import defense from "./apk-defense-settings.json" with { type: "json" };
import bottle from "./apk-rage-settings.json" with { type: "json" };
import special from "./apk-special-settings.json" with { type: "json" };
import death from "./apk-death-settings.json" with { type: "json" };
import melee from "./apk-charge-settings.json" with { type: "json" };
import troops from "./apk-troop-settings.json" with { type: "json" };
import squad from "./apk-musketeers-settings.json" with { type: "json" };
import mobileFurnace from "./apk-furnace-settings.json" with { type: "json" };
import spirit from "./apk-spirit-settings.json" with { type: "json" };
import strike from "./apk-strike-settings.json" with { type: "json" };
import freeze from "./freeze-data.json" with { type: "json" };
import cloud from "./apk-cloud-settings.json" with { type: "json" };
import poison from "./poison-data.json" with { type: "json" };
import heal from "./heal-data.json" with { type: "json" };
import rage from "./rage-data.json" with { type: "json" };
import rocket from "./rocket-data.json" with { type: "json" };
import lightning from "./lightning-data.json" with { type: "json" };
import roll from "./apk-log-settings.json" with { type: "json" };
import log from "./log-data.json" with { type: "json" };
import tornado from "./tornado-data.json" with { type: "json" };
import goblinBarrel from "./goblin-barrel-data.json" with { type: "json" };
import scheduled from "./apk-graveyard-settings.json" with { type: "json" };
import graveyard from "./graveyard-data.json" with { type: "json" };
import clone from "./clone-data.json" with { type: "json" };
import mirror from "./apk-mirror-settings.json" with { type: "json" };
import swarms from "./swarm-cards-data.json" with { type: "json" };
import goblinGang from "./goblin-gang-data.json" with { type: "json" };
import barbarians from "./barbarians-data.json" with { type: "json" };
import eliteBarbarians from "./elite-barbarians-data.json" with { type: "json" };
import iceSpirit from "./ice-spirit-data.json" with { type: "json" };
import fireSpirits from "./fire-spirits-data.json" with { type: "json" };
import iceGolem from "./ice-golem-data.json" with { type: "json" };
import giantSkeleton from "./giant-skeleton-data.json" with { type: "json" };
import guards from "./guards-data.json" with { type: "json" };
import mortar from "./mortar-data.json" with { type: "json" };
import bombTower from "./bomb-tower-data.json" with { type: "json" };
import infernoTower from "./inferno-tower-data.json" with { type: "json" };
import { infernoDamage } from "./inferno";
import xBow from "./x-bow-data.json" with { type: "json" };
import elixirCollector from "./elixir-collector-data.json" with { type: "json" };
import goblinHut from "./goblin-hut-data.json" with { type: "json" };
import tombstone from "./tombstone-data.json" with { type: "json" };
import furnace from "./furnace-data.json" with { type: "json" };
import barbarianHut from "./barbarian-hut-data.json" with { type: "json" };
import royalGiant from "./royal-giant-data.json" with { type: "json" };
import megaMinion from "./mega-minion-data.json" with { type: "json" };
import dartGoblin from "./dart-goblin-data.json" with { type: "json" };
import iceWizard from "./ice-wizard-data.json" with { type: "json" };
import princess from "./princess-data.json" with { type: "json" };
import infernoDragon from "./inferno-dragon-data.json" with { type: "json" };
import electroWizard from "./electro-wizard-data.json" with { type: "json" };
import miner from "./miner-data.json" with { type: "json" };
import bowler from "./bowler-data.json" with { type: "json" };
import darkPrince from "./dark-prince-data.json" with { type: "json" };
import battleRam from "./battle-ram-data.json" with { type: "json" };
import executioner from "./executioner-data.json" with { type: "json" };
import sparky from "./sparky-data.json" with { type: "json" };
import lumberjack from "./lumberjack-data.json" with { type: "json" };
import bats from "./bats-data.json" with { type: "json" };
import nightWitch from "./night-witch-data.json" with { type: "json" };
import bandit from "./bandit-data.json" with { type: "json" };
import golem from "./golem-data.json" with { type: "json" };
import lavaHound from "./lava-hound-data.json" with { type: "json" };
import apk from "./apk-card-settings.json" with { type: "json" };
import production from "./apk-production-settings.json" with { type: "json" };
import { APK_CARD_RULES, PRODUCTION_RULES, SPIRIT_RULES, FURNACE_RULES, SQUAD_RULES, TROOP_RULES, CHARGE_RULES, DEATH_RULES, SPECIAL_RULES, RAGE_RULES, WIZARD_RULES, DEFENSE_RULES, DIRECT_RULES, GRAVEYARD_RULES, STRIKE_RULES, POISON_RULES, TORNADO_RULES, LOG_RULES, CURRENT_RULES } from "./match-pacing";
import archivedStats from "./archived-card-stats.json" with { type: "json" };
import archivedVitals from "./archived-card-vitals.json" with { type: "json" };
import archivedSplash from "./archived-card-splash.json" with { type: "json" };

import type { CardId } from "./playable-cards";
export type { CardId } from "./playable-cards";
export interface Card {
  id: CardId;
  name: string;
  cost: number;
  rarity: "Common" | "Rare" | "Epic" | "Legendary";
  portrait?: string;
  kind: "troop" | "spell" | "building";
  hp: number;
  damage: number;
  speed: number;
  range: number;
  interval: number;
  count: number;
  air?: boolean;
  hitsAir?: boolean;
  buildingsOnly?: boolean;
  splash?: number;
  radius?: number;
  lifetime?: number;
  stun?: number;
  description: string;
}
const troop = (
  id: CardId,
  name: string,
  cost: number,
  hp: number,
  damage: number,
  speed: number,
  range: number,
  interval: number,
  description: string,
  extra: Partial<Card> = {},
): Card => ({
  id,
  name,
  cost,
  hp,
  damage,
  speed,
  range,
  interval,
  description,
  rarity: "Common",
  kind: "troop",
  count: 1,
  ...extra,
});
const originalCards: Card[] = [
  troop(
    "knight",
    "Knight",
    3,
    1666,
    202,
    1,
    0.75,
    1.2,
    "A tough melee fighter. A dependable defender with a magnificent moustache.",
  ),
  troop(
    "barbarians",
    "Barbarians",
    barbarians.cost,
    // Match this roster's level-11 Common Knight normalization of the
    // archived level-one hitpoints and damage.
    Math.round((barbarians.sourceHitpoints * 1666) / 660),
    Math.round((barbarians.sourceDamage * 202) / 75),
    barbarians.sourceSpeed / 60,
    barbarians.sourceRange / 1000,
    barbarians.sourceHitSpeed / 1000,
    "Four sturdy melee fighters charge into battle together.",
    { count: barbarians.count },
  ),
  troop(
    "elite-barbarians",
    "Elite Barbarians",
    eliteBarbarians.cost,
    Math.round((eliteBarbarians.sourceHitpoints * 1666) / 660),
    Math.round((eliteBarbarians.sourceDamage * 202) / 75),
    eliteBarbarians.sourceSpeed / 60,
    eliteBarbarians.sourceRange,
    eliteBarbarians.sourceHitSpeed,
    "Two swift elite fighters charge into battle together.",
    { count: eliteBarbarians.count },
  ),
  troop(
    "ice-spirit",
    "Ice Spirit",
    iceSpirit.cost,
    Math.round((iceSpirit.sourceHitpoints * 1666) / 660),
    Math.round((iceSpirit.sourceProjectileDamage * 202) / 75),
    iceSpirit.sourceSpeed / 60,
    iceSpirit.sourceRange,
    iceSpirit.sourceHitSpeed,
    "A tiny one-use attacker that freezes ground and air enemies in a splash.",
    { hitsAir: true, splash: iceSpirit.splashRadius },
  ),
  troop(
    "fire-spirits",
    "Fire Spirits",
    fireSpirits.cost,
    Math.round((fireSpirits.sourceHitpoints * 1666) / 660),
    Math.round((fireSpirits.sourceProjectileDamage * 202) / 75),
    fireSpirits.sourceSpeed / 60,
    fireSpirits.sourceRange,
    fireSpirits.sourceHitSpeed,
    "Three one-use attackers throw fiery splash projectiles at ground and air enemies.",
    {
      count: fireSpirits.count,
      hitsAir: true,
      splash: fireSpirits.splashRadius,
    },
  ),
  troop(
    "ice-golem",
    "Ice Golem",
    iceGolem.cost,
    Math.round((iceGolem.sourceHitpoints * 720) / 340),
    Math.round((iceGolem.sourceDamage * 218) / 100),
    iceGolem.sourceSpeed / 60,
    iceGolem.sourceRange,
    iceGolem.sourceHitSpeed,
    "A building hunter that bursts on defeat and slows nearby ground and air enemies.",
    { rarity: "Rare", buildingsOnly: iceGolem.targetsBuildings, hitsAir: true },
  ),
  troop(
    "archers",
    "Archers",
    3,
    304,
    107,
    1,
    5,
    0.9,
    "A pair of lightly armored ranged attackers. Together, they cover the ground and the skies.",
    { count: 2, hitsAir: true },
  ),
  troop(
    "giant",
    "Giant",
    5,
    4091,
    254,
    0.65,
    0.8,
    1.5,
    "Slow but durable, he only attacks buildings. Put a ranged troop behind him.",
    { rarity: "Rare", buildingsOnly: true },
  ),
  troop(
    "giant-skeleton",
    "Giant Skeleton",
    giantSkeleton.cost,
    Math.round(giantSkeleton.sourceHitpoints * 1.1 ** 5),
    Math.round(giantSkeleton.sourceDamage * 1.1 ** 5),
    giantSkeleton.sourceSpeed / 60,
    giantSkeleton.sourceRange,
    giantSkeleton.sourceHitSpeed,
    "A huge melee fighter who drops a devastating timed bomb when defeated.",
    { rarity: "Epic" },
  ),
  troop(
    "golem",
    "Golem",
    golem.cost,
    Math.round(golem.golem.sourceHitpoints * 1.1 ** 5),
    Math.round(golem.golem.sourceDamage * 1.1 ** 5),
    golem.golem.sourceSpeed / 60,
    golem.golem.sourceRange,
    golem.golem.sourceHitSpeed,
    "A towering building hunter that explodes and splits into two Golemites.",
    { rarity: "Epic", buildingsOnly: true },
  ),
  troop(
    "lava-hound",
    "Lava Hound",
    lavaHound.cost,
    Math.round(lavaHound.hound.sourceHitpoints * 1.1 ** 2),
    Math.round(lavaHound.hound.sourceDamage * 1.1 ** 2),
    lavaHound.hound.sourceSpeed / 60,
    lavaHound.hound.sourceRange,
    lavaHound.hound.sourceHitSpeed,
    "A flying building hunter that splits into six Lava Pups when defeated.",
    { rarity: "Legendary", air: true, hitsAir: true, buildingsOnly: true },
  ),
  troop(
    "royal-giant",
    "Royal Giant",
    royalGiant.cost,
    // Normalize archival level-one values against this roster's Common Knight.
    Math.round((royalGiant.sourceHitpoints * 1666) / 660),
    Math.round((royalGiant.sourceDamage * 202) / 75),
    royalGiant.sourceSpeed / 60,
    royalGiant.sourceRange / 1000,
    royalGiant.sourceHitSpeed / 1000,
    "A cannon-toting giant who fires from afar and targets buildings.",
    { buildingsOnly: royalGiant.buildingsOnly },
  ),
  troop(
    "musketeer",
    "Musketeer",
    4,
    720,
    218,
    1,
    6,
    1,
    "One shot, a whole lot of damage. A long-range defender against ground and air.",
    { rarity: "Rare", hitsAir: true },
  ),
  troop(
    "three-musketeers",
    "Three Musketeers",
    swarms.ThreeMusketeers.cost,
    720,
    218,
    1,
    6,
    1,
    "Three long-range Musketeers enter together. Split their deployment across lanes.",
    { rarity: "Rare", hitsAir: true, count: swarms.ThreeMusketeers.count },
  ),
  troop(
    "mini-pekka",
    "Mini P.E.K.K.A",
    4,
    1361,
    720,
    1.3,
    0.7,
    1.6,
    "A little suit of armor with a very big punch. Perfect for stopping tanks.",
    { rarity: "Rare" },
  ),
  troop(
    "fireball",
    "Fireball",
    4,
    0,
    689,
    0,
    0,
    1,
    "Incinerates a small area, dealing damage to troops and buildings. Reduced Crown Tower damage.",
    { kind: "spell", rarity: "Rare", radius: 2.5, hitsAir: true },
  ),
  troop(
    "rocket",
    "Rocket",
    rocket.cost,
    0,
    // Normalize archived spell damage through the same level-11 Fireball
    // ratio used by this curated roster (source 325 -> playable 689).
    Math.round((rocket.sourceDamage * 689) / 325),
    0,
    0,
    1,
    "A powerful, slow projectile that blasts a tight area and knocks enemies back.",
    {
      kind: "spell",
      rarity: "Rare",
      radius: rocket.radius,
      hitsAir: rocket.hitsAir,
    },
  ),
  troop(
    "lightning",
    "Lightning",
    lightning.cost,
    0,
    // Match the curated level-11 Fireball ratio (source 325 -> 689).
    Math.round((lightning.sourceDamage * 689) / 325),
    0,
    0,
    1,
    "Three bolts strike the strongest enemies in an area and briefly stun survivors.",
    {
      kind: "spell",
      rarity: "Epic",
      radius: lightning.radius,
      hitsAir: lightning.hitsAir,
    },
  ),
  troop(
    "log",
    "The Log",
    log.cost,
    0,
    Math.round((log.sourceDamage * 689) / 325),
    0,
    0,
    1,
    "Rolls through ground enemies, knocking them back as it goes.",
    { kind: "spell", rarity: "Legendary", radius: log.collisionRadius },
  ),
  troop(
    "tornado",
    "Tornado",
    tornado.cost,
    0,
    Math.round((tornado.damagePerSecond * tornado.damageInterval * 689) / 325),
    0,
    0,
    tornado.damageInterval,
    "Pulls enemy troops toward its center and deals damage over time.",
    {
      kind: "spell",
      rarity: "Epic",
      radius: tornado.radius,
      hitsAir: tornado.hitsAir,
    },
  ),
  troop(
    "goblin-barrel",
    "Goblin Barrel",
    goblinBarrel.cost,
    0,
    0,
    0,
    0,
    1,
    "Flings a barrel across the arena, releasing three Goblins where it lands.",
    { kind: "spell", rarity: "Epic", radius: goblinBarrel.landingRadius },
  ),
  troop(
    "graveyard",
    "Graveyard",
    graveyard.cost,
    0,
    0,
    0,
    0,
    1,
    "Summons Skeletons over time in a large area anywhere in the arena.",
    { kind: "spell", rarity: "Legendary", radius: graveyard.radius },
  ),
  troop(
    "clone",
    "Clone",
    clone.cost,
    0,
    0,
    0,
    0,
    1,
    "Duplicates friendly troops in an area. The copies have one hitpoint.",
    { kind: "spell", rarity: "Epic", radius: clone.radius },
  ),
  troop(
    "mirror",
    "Mirror",
    mirror.surcharge,
    0,
    0,
    0,
    0,
    1,
    "Repeats your last played card for one extra elixir.",
    { kind: "spell", rarity: "Epic" },
  ),
  troop(
    "arrows",
    "Arrows",
    3,
    0,
    366,
    0,
    0,
    1,
    "Pepper a large area with arrows. An excellent answer to swarms.",
    { kind: "spell", radius: 4, hitsAir: true },
  ),
  troop(
    "goblins",
    "Goblins",
    2,
    202,
    120,
    1.8,
    0.55,
    1.1,
    "Three speedy melee attackers. Small, mean, green and very good value.",
    { count: 3 },
  ),
  troop(
    "goblin-gang",
    "Goblin Gang",
    goblinGang.cost,
    202,
    120,
    1.8,
    0.55,
    1.1,
    "Three melee Goblins lead three Spear Goblins into battle.",
    { count: goblinGang.count, radius: goblinGang.radius },
  ),
  troop(
    "spear-goblins",
    "Spear Goblins",
    2,
    133,
    81,
    1.7,
    5,
    1.7,
    "Three unarmored ranged attackers. They can hit flying enemies, too.",
    { count: 3, hitsAir: true },
  ),
  troop(
    "dart-goblin",
    "Dart Goblin",
    dartGoblin.cost,
    // Match this roster's level-11 Rare Musketeer normalization.
    Math.round((dartGoblin.sourceHitpoints * 720) / 340),
    Math.round((dartGoblin.sourceDamage * 218) / 100),
    dartGoblin.sourceSpeed / 60,
    dartGoblin.sourceRange / 1000,
    dartGoblin.sourceHitSpeed / 1000,
    "A fast-moving Goblin who fires darts at ground and air targets.",
    { rarity: "Rare", hitsAir: dartGoblin.hitsAir },
  ),
  troop(
    "ice-wizard",
    "Ice Wizard",
    iceWizard.cost,
    // Archived Legendary level one maps to collection level nine. Two
    // approximate 10% upgrades bring its baseline to the level-11 roster.
    Math.round(iceWizard.sourceHitpoints * 1.1 ** 2),
    Math.round(iceWizard.sourceDamage * 1.1 ** 2),
    iceWizard.sourceSpeed / 60,
    iceWizard.sourceRange / 1000,
    iceWizard.sourceHitSpeed / 1000,
    "An icy mage whose splash attacks slow troops and towers for two seconds.",
    {
      rarity: "Legendary",
      hitsAir: iceWizard.hitsAir,
      splash: iceWizard.projectileRadius,
    },
  ),
  troop(
    "princess",
    "Princess",
    princess.cost,
    Math.round(princess.sourceHitpoints * 1.1 ** 2),
    Math.round(princess.sourceDamage * 1.1 ** 2),
    princess.sourceSpeed / 60,
    princess.sourceRange / 1000,
    princess.sourceHitSpeed / 1000,
    "A long-range archer whose flaming volley splashes ground and air targets.",
    { rarity: "Legendary", hitsAir: princess.hitsAir, splash: princess.splash },
  ),
  troop(
    "skeletons",
    "Skeletons",
    1,
    81,
    81,
    1.3,
    0.5,
    1,
    "Four tiny distractions. Cycle your deck and pull enemies off course.",
    { count: 4 },
  ),
  troop(
    "skeleton-army",
    "Skeleton Army",
    3,
    81,
    81,
    1.3,
    0.5,
    1,
    "Fifteen skeletons overwhelm single-target attackers. Watch out for splash damage.",
    { rarity: "Epic", count: 15 },
  ),
  troop(
    "guards",
    "Guards",
    guards.cost,
    Math.round(guards.sourceHitpoints * 1.1 ** 5),
    Math.round(guards.sourceDamage * 1.1 ** 5),
    guards.sourceSpeed / 60,
    guards.sourceRange,
    guards.sourceHitSpeed,
    "Three shielded skeletons. Their shields absorb a hit before their bodies are exposed.",
    { rarity: "Epic", count: guards.count },
  ),
  troop(
    "bomber",
    "Bomber",
    3,
    332,
    222,
    1,
    4.5,
    1.8,
    "A skeleton with a bomb. Deals area damage to ground troops.",
    { splash: 1.6 },
  ),
  troop(
    "valkyrie",
    "Valkyrie",
    4,
    1908,
    267,
    1,
    0.8,
    1.5,
    "A whirlwind of steel. Her spinning axe hits every ground enemy around her.",
    { rarity: "Rare", splash: 1.6 },
  ),
  troop(
    "hog-rider",
    "Hog Rider",
    4,
    1696,
    318,
    1.9,
    0.8,
    1.6,
    "Fast melee troop that targets buildings and jumps over the river. Hoooog Rider!",
    { rarity: "Rare", buildingsOnly: true },
  ),
  troop(
    "baby-dragon",
    "Baby Dragon",
    4,
    1152,
    160,
    1.3,
    3.5,
    1.5,
    "A flying baby dragon that belches splash damage. Cute, hungry, and dangerous.",
    { rarity: "Epic", air: true, hitsAir: true, splash: 1.5 },
  ),
  troop(
    "minions",
    "Minions",
    3,
    230,
    102,
    1.6,
    1,
    1,
    "Three fast, flying attackers. A great way to deal with enemies that cannot hit air.",
    { air: true, hitsAir: true, count: 3 },
  ),
  troop(
    "bats",
    "Bats",
    bats.cost,
    Math.round(bats.sourceHitpoints * 1.1 ** 10),
    Math.round(bats.sourceDamage * 1.1 ** 10),
    bats.sourceSpeed / 60,
    bats.sourceRange,
    bats.sourceHitSpeed,
    "Five fast flying Bats that can attack ground and air.",
    { air: true, hitsAir: true, count: bats.count, radius: bats.summonRadius },
  ),
  troop(
    "night-witch",
    "Night Witch",
    nightWitch.cost,
    Math.round(nightWitch.sourceHitpoints * 1.1 ** 2),
    Math.round(nightWitch.sourceDamage * 1.1 ** 2),
    nightWitch.sourceSpeed / 60,
    nightWitch.sourceRange,
    nightWitch.sourceHitSpeed,
    "Summons Bats while alive and releases four more when defeated.",
    { rarity: "Legendary", hitsAir: nightWitch.hitsAir },
  ),
  troop(
    "bandit",
    "Bandit",
    bandit.cost,
    Math.round(bandit.sourceHitpoints * 1.1 ** 2),
    Math.round(bandit.sourceDamage * 1.1 ** 2),
    bandit.sourceSpeed / 60,
    bandit.sourceRange,
    bandit.sourceHitSpeed,
    "Charges briefly, then dashes toward a distant target for a heavy hit. Evades ordinary hits; existing Poison and dash strikes can still hurt her.",
    { rarity: "Legendary", hitsAir: bandit.hitsAir },
  ),
  troop(
    "mega-minion",
    "Mega Minion",
    megaMinion.cost,
    // Match this roster's level-11 Rare Musketeer normalization.
    Math.round((megaMinion.sourceHitpoints * 720) / 340),
    Math.round((megaMinion.sourceDamage * 218) / 100),
    megaMinion.sourceSpeed / 60,
    megaMinion.sourceRange / 1000,
    megaMinion.sourceHitSpeed / 1000,
    "An armored flying Minion that attacks ground and air targets.",
    { rarity: "Rare", air: true, hitsAir: megaMinion.hitsAir },
  ),
  troop(
    "inferno-dragon",
    "Inferno Dragon",
    infernoDragon.cost,
    Math.round(infernoDragon.sourceHitpoints * 1.1 ** 2),
    infernoDamage("inferno-dragon", 0, SPECIAL_RULES - 1),
    infernoDragon.sourceSpeed / 60,
    infernoDragon.sourceRange / 1000,
    infernoDragon.sourceHitSpeed / 1000,
    "A flying dragon whose focused beam grows stronger the longer it stays locked on.",
    { rarity: "Legendary", air: true, hitsAir: infernoDragon.hitsAir },
  ),
  troop(
    "electro-wizard",
    "Electro Wizard",
    electroWizard.cost,
    Math.round(electroWizard.sourceHitpoints * 1.1 ** 2),
    Math.round(electroWizard.sourceDamage * 1.1 ** 2),
    electroWizard.sourceSpeed / 60,
    electroWizard.sourceRange / 1000,
    electroWizard.sourceHitSpeed / 1000,
    "Fires two stunning bolts, concentrating both on a lone target, and Zaps enemies when he arrives.",
    { rarity: "Legendary", hitsAir: electroWizard.hitsAir },
  ),
  troop(
    "miner",
    "Miner",
    miner.cost,
    Math.round(miner.sourceHitpoints * 1.1 ** 2),
    Math.round(miner.sourceDamage * 1.1 ** 2),
    miner.sourceSpeed / 60,
    miner.sourceRange / 1000,
    miner.sourceHitSpeed / 1000,
    "Tunnels beneath the arena and emerges anywhere to attack ground targets.",
    { rarity: "Legendary" },
  ),
  troop(
    "bowler",
    "Bowler",
    bowler.cost,
    Math.round(bowler.sourceHitpoints * 1.1 ** 5),
    Math.round(bowler.projectile.damage * 1.1 ** 5),
    bowler.sourceSpeed / 60,
    bowler.sourceRange / 1000,
    bowler.sourceHitSpeed / 1000,
    "Rolls a huge boulder through ground troops, damaging and pushing them back.",
    { rarity: "Epic" },
  ),
  troop(
    "dark-prince",
    "Dark Prince",
    darkPrince.cost,
    Math.round(darkPrince.sourceHitpoints * 1.1 ** 5),
    Math.round(darkPrince.sourceDamage * 1.1 ** 5),
    darkPrince.sourceSpeed / 60,
    darkPrince.sourceRange / 1000,
    darkPrince.sourceHitSpeed / 1000,
    "Charges into ground troops with a shield and a sweeping mace attack.",
    { rarity: "Epic", splash: darkPrince.splash },
  ),
  troop(
    "battle-ram",
    "Battle Ram",
    battleRam.cost,
    Math.round((battleRam.sourceHitpoints * 720) / 340),
    Math.round((battleRam.sourceDamage * 218) / 100),
    battleRam.sourceSpeed / 60,
    battleRam.sourceRange / 1000,
    battleRam.sourceHitSpeed / 1000,
    "Charges buildings and releases two Barbarians when the ram breaks.",
    { rarity: "Rare", buildingsOnly: battleRam.targetsBuildings },
  ),
  troop(
    "executioner",
    "Executioner",
    executioner.cost,
    Math.round(executioner.sourceHitpoints * 1.1 ** 5),
    Math.round(executioner.projectile.damage * 1.1 ** 5),
    executioner.sourceSpeed / 60,
    executioner.sourceRange,
    executioner.sourceHitSpeed + executioner.projectile.visualTime,
    "Throws an axe through ground and air enemies, striking again on its return.",
    { rarity: "Epic", hitsAir: true, splash: executioner.projectile.radius },
  ),
  troop(
    "sparky",
    "Sparky",
    sparky.cost,
    Math.round(sparky.sourceHitpoints * 1.1 ** 2),
    Math.round(sparky.projectile.damage * 1.1 ** 2),
    sparky.sourceSpeed / 60,
    sparky.sourceRange,
    sparky.sourceHitSpeed,
    "Charges a powerful cannon blast that splashes ground enemies.",
    { rarity: "Legendary", hitsAir: false, splash: sparky.projectile.radius },
  ),
  troop(
    "lumberjack",
    "Lumberjack",
    lumberjack.cost,
    Math.round(lumberjack.sourceHitpoints * 1.1 ** 2),
    Math.round(lumberjack.sourceDamage * 1.1 ** 2),
    lumberjack.sourceSpeed / 60,
    lumberjack.sourceRange,
    lumberjack.sourceHitSpeed,
    "A fast axe fighter who drops a Rage bottle when defeated.",
    { rarity: "Legendary" },
  ),
  troop(
    "minion-horde",
    "Minion Horde",
    swarms.MinionHorde.cost,
    230,
    102,
    1.6,
    1,
    1,
    "Six flying Minions overwhelm targets that cannot fight back against air.",
    { air: true, hitsAir: true, count: swarms.MinionHorde.count },
  ),
  troop(
    "witch",
    "Witch",
    5,
    838,
    134,
    1,
    5.5,
    1.1,
    "Ranged splash attacks and a fresh batch of skeletons every seven seconds.",
    { rarity: "Epic", hitsAir: true, splash: 1.2 },
  ),
  troop(
    "wizard",
    "Wizard",
    5,
    720,
    281,
    1,
    5.5,
    1.4,
    "A handsome fire-thrower. His fireballs damage clusters of ground and air troops.",
    { rarity: "Rare", hitsAir: true, splash: 1.6 },
  ),
  troop(
    "prince",
    "Prince",
    5,
    1920,
    392,
    1.3,
    0.8,
    1.4,
    "Once he gets going, his charge deals double damage. Point him toward a tower.",
    { rarity: "Epic" },
  ),
  troop(
    "pekka",
    "P.E.K.K.A",
    7,
    3760,
    816,
    0.65,
    0.9,
    1.8,
    "A heavily armored, slow melee fighter. One huge hit at a time.",
    { rarity: "Epic" },
  ),
  troop(
    "balloon",
    "Balloon",
    5,
    1680,
    Math.round(600 * 1.1 ** 5),
    0.85,
    0.1,
    3,
    "Floats over the river to drop enormous bombs on buildings. Explodes when defeated.",
    { rarity: "Epic", air: true, buildingsOnly: true },
  ),
  troop(
    "cannon",
    "Cannon",
    3,
    824,
    175,
    0,
    5.5,
    0.8,
    "A defensive building with a powerful ground attack. Distracts building-targeting troops.",
    { kind: "building", lifetime: 30 },
  ),
  troop(
    "tesla",
    "Tesla",
    4,
    1152,
    230,
    0,
    5.5,
    0.8,
    "Hides underground when idle, then emerges to shock enemies on the ground and in the air.",
    { kind: "building", lifetime: 40, hitsAir: true },
  ),
  troop(
    "mortar",
    "Mortar",
    mortar.cost,
    Math.round((mortar.sourceHitpoints * 1666) / 660),
    Math.round((mortar.sourceDamage * 202) / 75),
    0,
    mortar.range,
    mortar.hitSpeed,
    "A long-range siege building with a blind spot. Lobs shells that damage ground troops in an area.",
    { kind: "building", lifetime: mortar.lifetime, splash: mortar.splash },
  ),
  troop(
    "bomb-tower",
    "Bomb Tower",
    bombTower.cost,
    Math.round(bombTower.sourceHitpoints * 1152 / 450),
    Math.round(bombTower.sourceDamage * 1152 / 450),
    0,
    bombTower.range,
    bombTower.hitSpeed,
    "A defensive tower with a Bomber on top. Its bombs splash ground enemies.",
    { kind: "building", rarity: "Rare", lifetime: bombTower.lifetime,
      splash: bombTower.splash },
  ),
  troop(
    "inferno-tower",
    "Inferno Tower",
    infernoTower.cost,
    Math.round(infernoTower.sourceHitpoints * 1152 / 450),
    infernoDamage("inferno-tower", 0, DEFENSE_RULES - 1),
    0,
    infernoTower.range,
    infernoTower.hitSpeed,
    "Locks onto one enemy, then intensifies its beam through three damage stages.",
    { kind: "building", rarity: "Rare", lifetime: infernoTower.lifetime,
      hitsAir: infernoTower.hitsAir },
  ),
  troop(
    "x-bow",
    "X-Bow",
    xBow.cost,
    Math.round(xBow.sourceHitpoints * 1.1 ** 5),
    Math.round(xBow.sourceDamage * 1.1 ** 5),
    0,
    xBow.range,
    xBow.hitSpeed,
    "A long-range siege building that rapidly fires at ground targets and Crown Towers.",
    { kind: "building", rarity: "Epic", lifetime: xBow.lifetime },
  ),
  troop(
    "elixir-collector",
    "Elixir Collector",
    elixirCollector.cost,
    Math.round(elixirCollector.sourceHitpoints * 1152 / 450),
    0,
    0,
    0,
    elixirCollector.generateInterval,
    "Produces one elixir every 8.5 seconds while it stands. Protect it to get ahead.",
    { kind: "building", rarity: "Rare", lifetime: elixirCollector.lifetime },
  ),
  troop(
    "goblin-hut",
    "Goblin Hut",
    goblinHut.cost,
    Math.round(goblinHut.sourceHitpoints * 1152 / 450),
    0,
    0,
    0,
    goblinHut.spawnPause,
    "Releases a Spear Goblin every 4.95 seconds while the hut stands.",
    { kind: "building", rarity: "Rare", lifetime: goblinHut.lifetime },
  ),
  troop(
    "tombstone",
    "Tombstone",
    tombstone.cost,
    Math.round(tombstone.sourceHitpoints * 1152 / 450),
    0,
    0,
    0,
    tombstone.spawnPause,
    "Releases a Skeleton every 2.95 seconds and four more when destroyed.",
    { kind: "building", rarity: "Rare", lifetime: tombstone.lifetime },
  ),
  troop(
    "furnace",
    "Furnace",
    furnace.cost,
    Math.round(furnace.sourceHitpoints * 1152 / 450),
    0,
    0,
    0,
    furnace.spawnPause + furnace.spawnInterval,
    "Releases two Fire Spirits per wave, half a second apart.",
    { kind: "building", rarity: "Rare", lifetime: furnace.lifetime },
  ),
  troop(
    "barbarian-hut",
    "Barbarian Hut",
    barbarianHut.cost,
    Math.round(barbarianHut.sourceHitpoints * 1152 / 450),
    0,
    0,
    0,
    barbarianHut.spawnPause + barbarianHut.spawnInterval,
    "Releases two Barbarians per wave, half a second apart.",
    { kind: "building", rarity: "Rare", lifetime: barbarianHut.lifetime },
  ),
  troop(
    "zap",
    "Zap",
    2,
    0,
    192,
    0,
    0,
    1,
    "A quick blast of electricity. Stuns enemies and resets their attacks.",
    { kind: "spell", radius: 2.5, hitsAir: true, stun: 0.5 },
  ),
  troop(
    "freeze",
    "Freeze",
    freeze.cost,
    0,
    0,
    0,
    0,
    1,
    "Freezes enemies in an area, stopping their movement and attacks.",
    {
      kind: "spell",
      rarity: "Epic",
      radius: freeze.radius,
      hitsAir: freeze.hitsAir,
    },
  ),
  troop(
    "poison",
    "Poison",
    poison.cost,
    0,
    121,
    0,
    0,
    poison.damageInterval,
    "Damages enemies in its lingering cloud. Troops leaving the cloud remain poisoned briefly.",
    {
      kind: "spell",
      rarity: "Epic",
      radius: poison.radius,
      hitsAir: poison.hitsAir,
    },
  ),
  troop(
    "heal",
    "Heal",
    heal.cost,
    0,
    0,
    0,
    0,
    heal.healInterval,
    "Restores friendly ground and air troops over time inside its glowing area.",
    {
      kind: "spell",
      rarity: "Rare",
      radius: heal.radius,
      hitsAir: heal.hitsAir,
    },
  ),
  troop(
    "rage",
    "Rage",
    rage.cost,
    0,
    0,
    0,
    0,
    1,
    "Boosts friendly troop movement, attacks, and building production.",
    {
      kind: "spell",
      rarity: "Epic",
      radius: rage.radius,
      hitsAir: rage.hitsAir,
    },
  ),
];
type BasicStats = Pick<Card, "speed" | "range" | "interval">;
const sourceStats = archivedStats as Record<string, BasicStats>;
const sourceVitals = archivedVitals as Record<string, Partial<Pick<Card, "hp" | "damage">>>;
const sourceSplash = archivedSplash as Record<string, number>;
// Replay rules 1–6 retain the original curated stats. Rule 7 uses the
// archive's movement, attack reach, and attack interval where directly mapped.
export const LEGACY_CARD_STATS = Object.fromEntries(
  originalCards.filter((card) => {
    const source = sourceStats[card.id];
    return source && (card.speed !== source.speed ||
      card.range !== source.range || card.interval !== source.interval);
  }).map(({ id, speed, range, interval }) => [id, { speed, range, interval }]),
) as Partial<Record<CardId, BasicStats>>;
// Version 8 corrects these two source-backed defenses. Older recordings
// retain their original attack interval and Tesla lifetime.
export const LEGACY_BUILDING_STATS: Partial<Record<CardId, Partial<Card>>> = {
  cannon: { interval: 0.9 },
  tesla: { interval: 1.2, lifetime: 30 },
};
// Earlier replays keep the curated values before the source-normalized
// health and damage projection introduced in version 9.
export const LEGACY_CARD_VITALS = Object.fromEntries(
  originalCards.filter((card) => sourceVitals[card.id])
    .map(({ id, hp, damage }) => [id, {
      ...(sourceVitals[id].hp !== undefined ? { hp } : {}),
      ...(sourceVitals[id].damage !== undefined ? { damage } : {}),
    }]),
) as Partial<Record<CardId, Partial<Pick<Card, "hp" | "damage">>>>;
// Version 14 uses the archive's hit radii. Earlier replays keep curated areas.
export const LEGACY_CARD_SPLASH = Object.fromEntries(
  originalCards.filter((card) => sourceSplash[card.id] !== undefined)
    .map(({ id, splash }) => [id, splash]),
) as Partial<Record<CardId, number>>;
export const LEGACY_BALLOON_STATS = {
  damage: 640,
  range: 0.9,
  interval: 2,
} as const;
const archivedCards: Card[] = originalCards.map((card) => ({
  ...card,
  ...sourceStats[card.id],
  ...sourceVitals[card.id],
  ...(sourceSplash[card.id] === undefined ? {} : { splash: sourceSplash[card.id] }),
}));
export const ARCHIVED_CARD_MAP = {
  ...Object.fromEntries(archivedCards.map((c) => [c.id, c])),
  // Spawned by Golem; never offered as a deck card.
  golemite: troop(
    "golemite",
    "Golemite",
    0,
    Math.round(golem.golemite.sourceHitpoints * 1.1 ** 5),
    Math.round(golem.golemite.sourceDamage * 1.1 ** 5),
    golem.golemite.sourceSpeed / 60,
    golem.golemite.sourceRange,
    golem.golemite.sourceHitSpeed,
    "A fragment of Golem that targets buildings and explodes on defeat.",
    { rarity: "Epic", buildingsOnly: true },
  ),
  // Spawned by Lava Hound; never offered as a deck card.
  "lava-pup": troop(
    "lava-pup",
    "Lava Pup",
    0,
    Math.round(lavaHound.pup.sourceHitpoints * 1.1 ** 2),
    Math.round(lavaHound.pup.sourceDamage * 1.1 ** 2),
    lavaHound.pup.sourceSpeed / 60,
    lavaHound.pup.sourceRange,
    lavaHound.pup.sourceHitSpeed,
    "A flying attacker released when Lava Hound is defeated.",
    { rarity: "Legendary", air: true, hitsAir: true },
  ),
} as Record<CardId, Card>;
// Keep stable IDs for saved decks, portraits, and recorded actions.
const currentCopy: Partial<Record<CardId, Partial<Pick<Card, "name" | "description">>>> = {
  "fire-spirits": {
    name: "Fire Spirit",
    description: "A single Spirit leaps at ground or air enemies and explodes on contact.",
  },
  barbarians: { description: "Five sturdy melee fighters charge into battle together." },
  goblins: { description: "Four speedy melee attackers. Small, mean, green and very good value." },
  skeletons: { description: "Three tiny distractions. Cycle your deck and pull enemies off course." },
};
const { count: armyCount, cost: armyCost } = apk.cards["skeleton-army"];
const overrides: Partial<Record<CardId, Partial<Card>>> = {
  ...apk.cards,
  "goblin-gang": { ...apk.cards["goblin-gang"], radius: apk.radii["goblin-gang"] / 1000 },
  "skeleton-army": { ...apk.cards.skeletons, count: armyCount, cost: armyCost },
};
type Roster = Record<CardId, Card>;
type Revision = { version: number; previous: Card[] };

// Build the live roster once. Each update keeps only the definitions it
// replaced. Unchanged cards keep their identity across every replay version.
export const CARD_MAP: Roster = { ...ARCHIVED_CARD_MAP };
const revisions: Revision[] = [];
function replaceCard(version: number, card: Card) {
  let change = revisions[revisions.length - 1];
  if (change?.version !== version) {
    change = { version, previous: [] };
    revisions.push(change);
  }
  change.previous.push(CARD_MAP[card.id]);
  CARD_MAP[card.id] = card;
}

for (const card of archivedCards) {
  const stats = overrides[card.id], copy = currentCopy[card.id];
  if (stats || copy) replaceCard(APK_CARD_RULES, { ...card, ...stats, ...copy });
}
const productionStats: Partial<Record<CardId, Partial<Card>>> = production.cards;
const productionCopy: Partial<Record<CardId, string>> = {
  "goblin-hut": "Calls out Spear Goblins when enemies approach. One last Spear Goblin emerges when the hut falls.",
  "barbarian-hut": "Deploys three Barbarians per wave and one more when destroyed.",
  tombstone: "Releases Skeletons in pairs. Four more emerge when the Tombstone breaks.",
  "elixir-collector": "Produces elixir every 15 seconds and gives one last elixir when destroyed.",
  witch: "Summons four Skeletons at a time and blasts groups of enemies with splash damage.",
  "night-witch": "Summons pairs of Bats and releases one last Bat when defeated.",
};
for (const id of Object.keys(productionStats) as CardId[]) {
  const card = CARD_MAP[id];
  replaceCard(PRODUCTION_RULES, { ...card, ...productionStats[id], description: productionCopy[id] ?? card.description });
}
// A change of kind replaces the whole card so spell radii and building lifetimes disappear.
replaceCard(SPIRIT_RULES, {
  ...spirit.card, id: "heal", name: "Heal Spirit", portrait: "heal-spirit", kind: "troop", rarity: "Rare",
  description: "Leaps at an enemy, dealing splash damage and healing nearby friendly troops.",
});
replaceCard(FURNACE_RULES, {
  ...mobileFurnace.card, id: "furnace", name: "Furnace", portrait: "furnace-rework", kind: "troop", rarity: "Rare",
  description: "Walks into battle, firing at air and ground enemies and sending Fire Spirits ahead.",
});

function updateBodies(version: number, stats: Partial<Record<CardId, Partial<Card>>>) {
  for (const id of Object.keys(stats) as CardId[])
    replaceCard(version, { ...CARD_MAP[id], ...stats[id] });
}
updateBodies(SQUAD_RULES, {
  "three-musketeers": {
    ...squad.card, portrait: "three-musketeers-rework",
    description: "Three ranged fighters who switch to a stronger melee attack against nearby ground enemies.",
  },
});
const troopStats = {
  ...troops.cards,
  "minion-horde": troops.cards.minions,
  "goblin-gang": { ...apk.cards.goblins, ...apk.cards["goblin-gang"] },
};
updateBodies(TROOP_RULES, troopStats);
updateBodies(CHARGE_RULES, melee.cards);
updateBodies(DEATH_RULES, death.cards);
updateBodies(SPECIAL_RULES, special.cards);
updateBodies(RAGE_RULES, {
  ...bottle.cards,
  rage: { ...bottle.cards.rage,
    description: "Damages enemies on impact and speeds up friendly movement, attacks and production." },
});
updateBodies(DEFENSE_RULES, {
  ...defense.cards,
  "bomb-tower": { ...defense.cards["bomb-tower"],
    description: "Lobs bombs at ground enemies. When destroyed, drops a timed bomb that hits air and ground targets." },
});
updateBodies(DIRECT_RULES, direct.cards);
updateBodies(GRAVEYARD_RULES, { graveyard: { radius: scheduled.radius } });
updateBodies(STRIKE_RULES, {
  ...strike.cards,
  freeze: { ...strike.cards.freeze,
    description: "Damages and freezes enemies caught in the area, including buildings and hidden Teslas." },
});
updateBodies(POISON_RULES, {
  poison: { ...cloud.cards.poison,
    description: "Slows enemy movement and damages troops and buildings. Poison lingers briefly after enemies leave." },
});
updateBodies(TORNADO_RULES, {
  tornado: { ...cloud.cards.tornado,
    description: "Pulls enemy troops toward the center and damages troops and buildings." },
});
updateBodies(LOG_RULES, {
  log: { damage: roll.damage, radius: roll.collisionRadius },
});
updateBodies(WIZARD_RULES, {
  ...wizards.cards,
  "ice-wizard": { ...wizards.cards["ice-wizard"],
    description: "Chills nearby enemies on arrival. His splash attacks slow movement, attacks and troop production." },
});
// Preserve collection order and exclude units that can only be summoned.
export const CARDS = archivedCards.map(card => CARD_MAP[card.id]);
// Rules 6 changed prices and body counts before the later stat migrations.
const originalRoster = {
  ...ARCHIVED_CARD_MAP,
  bomber: { ...ARCHIVED_CARD_MAP.bomber, cost: 2 },
  goblins: { ...ARCHIVED_CARD_MAP.goblins, count: 4, description: CARD_MAP.goblins.description },
  skeletons: { ...ARCHIVED_CARD_MAP.skeletons, count: 3, description: CARD_MAP.skeletons.description },
};
// Index by the last change, so versions without balance changes share a
// cached roster. A seek builds at most one map even when it skips many rules.
const rosters: (Roster | undefined)[] = Array(CURRENT_RULES + 1).fill(CARD_MAP);
rosters.fill(originalRoster, 0, 6);
rosters.fill(ARCHIVED_CARD_MAP, 6, APK_CARD_RULES);
rosters.fill(undefined, APK_CARD_RULES, revisions[revisions.length - 1].version);
export function cardsForRules(version: number): Roster {
  const cached = rosters[version];
  if (cached) return cached;
  if (!Number.isInteger(version) || version < 0 || version > CURRENT_RULES) return CARD_MAP;
  const roster = { ...CARD_MAP };
  let i = revisions.length - 1;
  for (; revisions[i].version > version; i--) {
    for (const card of revisions[i].previous) roster[card.id] = card;
  }
  rosters.fill(roster, revisions[i].version, revisions[i + 1].version);
  return roster;
}

export const STARTER_DECK: CardId[] = [
  "knight",
  "archers",
  "giant",
  "musketeer",
  "mini-pekka",
  "fireball",
  "arrows",
  "goblins",
];
export const PRESETS: { name: string; description: string; deck: CardId[] }[] =
  [
    {
      name: "Giant beatdown",
      description: "Build a push behind your Giant.",
      deck: STARTER_DECK,
    },
    {
      name: "Hog cycle",
      description: "Keep the pressure on with quick rotations.",
      deck: [
        "hog-rider",
        "musketeer",
        "cannon",
        "skeletons",
        "goblins",
        "fireball",
        "zap",
        "valkyrie",
      ],
    },
    {
      name: "Air assault",
      description: "Own the skies with a Balloon push.",
      deck: [
        "balloon",
        "baby-dragon",
        "minions",
        "knight",
        "archers",
        "arrows",
        "fireball",
        "skeletons",
      ],
    },
  ];
export function cardArt(id: CardId, version = CURRENT_RULES) {
  const portrait = cardsForRules(version)[id].portrait;
  return portrait
    ? `${import.meta.env.BASE_URL}assets/ui/cards/portrait-${portrait}.webp`
    : `${import.meta.env.BASE_URL}assets/cards/${id}.png`;
}
export function averageCost(deck: readonly CardId[], version = CURRENT_RULES) {
  const cards = cardsForRules(version);
  return deck.reduce((n, id) => n + cards[id].cost, 0) / deck.length;
}
