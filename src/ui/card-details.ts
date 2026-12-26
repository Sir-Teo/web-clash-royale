import interactions from "../game/apk-interactions.json" with {type:"json"};
import { heroStats } from "../game/heroes";
import { durations, fields, fieldPulses, isExtraSpell, pulses } from "../game/extra-spells";
import wizards from "../game/apk-wizard-settings.json" with { type: "json" };
import { specialAttacks } from "../game/special-attacks";
import squad from "../game/apk-musketeers-settings.json" with { type: "json" };
import { healingStats } from "./healing-stats";
import { barrage, closeAxe, hunterNet, hunterVolley, levelPulse, powerShot, rageSpear, relocation, sniper } from "../game/evolution-aim";
import { evolvedBatHp, evo } from "../game/evolutions";
import { EVOLUTION_RULES, CARD_EFFECT_RULES, HEALING_RULES, WIND_RULES } from "../game/match-pacing";
import cardEffects from "../game/apk-card-effects.json" with { type: "json" };
import { spiritHealing } from "../game/spirit-healing";
import { dashProfile } from "../game/bandit-startup";
import barrel from "../game/goblin-barrel-data.json" with { type: "json" };
import miner from "../game/miner-data.json" with { type: "json" };
import { barrelDeployTime } from "../game/barrel-formation";
import { minerCrownDamage, projectileCrownDamage } from "../game/crown-damage";
import { poisonTickDamage } from "../game/poison-damage";
import { collectorProfile, firingInterval, summonProfile, summonCycle } from "../game/summon-clock";
import { barrelDrop, deathBlastFor, deathBombFor, deathEffects } from "../game/death-effects";
import { canJumpRiver, riverJump } from "../game/river";
import { drillStats } from "../game/champions";
import { TUNNEL_RULES, ROLL_RULES, FIELD_RULES, INTERACTION_RULES, RIVER_JUMP_RULES, CURRENT_RULES, SQUAD_RULES, RAGE_RULES, DIRECT_RULES, STRIKE_RULES, POISON_RULES, TORNADO_RULES, WIZARD_RULES, MIRROR_RULES } from "../game/match-pacing";
import { cardsForRules, type Card, type CardId } from "../game/cards";
import {
  attackWindup,
  cardShieldHitpoints,
  combatTraits,
  HEAL_PER_TICK,
  leveledAreaDuration,
} from "../game/combat";
import { poisonForRules, poisonRules } from "../game/poison-clock";
import { rageForRules } from "../game/rage";
import bottle from "../game/apk-rage-settings.json" with { type: "json" };
import { directHit, directShot, directWaves, directKnockback, waveGap } from "../game/direct-spells";
import direct from "../game/apk-direct-settings.json" with { type: "json" };
import mirror from "../game/apk-mirror-settings.json" with { type: "json" };
import { graveyardRules } from "../game/graveyard";
import { logForRules, logTowerDamage } from "../game/log-roll";
import { lightningDamage, lightningRules } from "../game/strike-spells";
import { freezeDamage } from "../game/freeze";
import { tornadoForRules, tornadoRules, whirlwind } from "../game/tornado-clock";
import heal from "../game/heal-data.json" with { type: "json" };
import { chargeRange, chargedAttackDamage, ramBreakup } from "../game/charge";
import { cloneForRules, deployedBody, deploymentTime, mortarMinimum } from "../game/deployment";
import tombstone from "../game/tombstone-data.json" with { type: "json" };
import furnace from "../game/furnace-data.json" with { type: "json" };
import barbarianHut from "../game/barbarian-hut-data.json" with { type: "json" };
import nightWitch from "../game/night-witch-data.json" with { type: "json" };
import { beamStages, INFERNO_STAGE_SECONDS, tankDuration, tankThresholds } from "../game/inferno";
import electroWizard from "../game/electro-wizard-data.json" with { type: "json" };

const buildingSpawns = {
  "goblin-hut": { name: "Spear Goblin", deploy: 1 },
  tombstone: { name: "Skeleton", deploy: 1 },
  furnace: { name: "Fire Spirit", deploy: furnace.spiritDeployTime },
  "barbarian-hut": { name: "Barbarian", deploy: barbarianHut.unitDeployTime },
};
const quantity = (count: number, name: string) => `${count} ${name}${count === 1 ? "" : "s"}`;
const nightWitchSpawn = { card: "bats", name: "Bat", count: nightWitch.deathSpawn.count,
    deploy: deploymentTime("bats"),
    note: "The first Bat wave starts as deployment finishes. Rage and slow affect the spawn clock. Death releases the listed Bats immediately, with their own deployment time." } as const;

type StatIcon =
  "heart" | "swords" | "timer" | "scan" | "crosshair" | "users" | "droplet";
export interface CardStat {
  label: string;
  value: string;
  icon: StatIcon;
}
const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const number = (value: number) => formatter.format(value);
const seconds = (value: number) => `${number(value)} s`;
const tiles = (value: number) =>
  `${number(value)} tile${value === 1 ? "" : "s"}`;
const speed = (value: number) => tiles(value) + "/s";
const stat = (
  label: string,
  value: string | number,
  icon: StatIcon,
): CardStat => ({
  label,
  value: typeof value === "number" ? number(value) : value,
  icon,
});

function attackStats(card: Card, version: number, member?: string): CardStat[] {
  const id = deployedBody(card.id, version);
  const traits = combatTraits({ card: id }, version);
  const stats: CardStat[] = [];
  if (id === "three-musketeers") {
    const times = squad.members.map((_, squadSlot) =>
      attackWindup(card.interval, combatTraits({ card: id, squadSlot }, version)));
    stats.push(stat("Attack windup", `${number(Math.min(...times))}–${seconds(Math.max(...times))}`, "timer"));
  } else if (traits.windup) {
    stats.push(stat(member ? member + " windup" : "Attack windup",
      seconds(attackWindup(card.interval, traits)), "timer"));
  }
  if (traits.projectile && !(id === "hunter" && version >= CARD_EFFECT_RULES)) {
    stats.push(stat(member ? member + " shot speed" : "Projectile speed",
      speed(traits.projectile.speed), "timer"));
  }
  return stats;
}

/** Current normalized arena stats, including effect data consumed by Battle. */
export function cardDetails(id: CardId, version = CURRENT_RULES, evolved = false): { stats: CardStat[]; note?: string } {
  const cards = cardsForRules(version);
  const c = cards[id];
  const cost = stat("Elixir", c.cost, "droplet");
  const allegiance = c.kind === "spell" && ["rage", "heal", "clone"].includes(id)
    ? "Friendly "
    : c.kind === "spell"
      ? "Enemy "
      : "";
  const targetType = c.buildingsOnly
    ? "Buildings"
    : c.hitsAir
      ? "Air & ground"
      : "Ground";
  const targets = stat(
    "Targets",
    `${allegiance}${allegiance ? targetType.toLowerCase() : targetType}`,
    "crosshair",
  );
  const radius = stat("Radius", tiles(c.radius ?? 0), "scan");
  if (id === "rascals" || id === "goblinstein" || id === "spirit-empress") {
    const members: [string, Card][] = id === "rascals"
      ? [["Boy", c], ["Girl", cards["rascal-girl"]]]
      : id === "goblinstein"
        ? [["Monster", c], ["Doctor", cards["goblinstein-doctor"]]]
        : [["Ground (3 elixir)", cards["merge-maiden-normal"]], ["Flying (6 elixir)", c]];
    return {
      stats: [
        id === "spirit-empress" ? stat("Elixir", "3 / 6", "droplet") : cost,
        ...(id === "spirit-empress" ? [] : [stat("Move speed", speed(c.speed), "timer")]),
        stat("Deploy time", seconds(deploymentTime(id, version)), "timer"),
        stat("Count", c.count, "users"),
        ...members.flatMap(([name, body]) => [
          stat(name + " hitpoints", body.hp, "heart"),
          stat(name + " damage", body.damage, "swords"),
          stat(name + " hit interval", seconds(body.interval), "timer"),
          stat(name + " range", tiles(body.range), "scan"),
          ...(id === "spirit-empress" ? [stat(name + " move speed", speed(body.speed), "timer")] : []),
          ...attackStats(body, version, name),
          stat(name + " targets", body.buildingsOnly ? "Buildings" : body.hitsAir ? "Air & ground" : "Ground", "crosshair"),
        ]),
      ],
      note: id === "rascals" ? "One boy and two girls. Each girl has the listed stats."
        : id === "goblinstein" ? "The Monster and Doctor deploy together."
        : "Deploys on the ground below 6 elixir. At 6 or more, deploys in the air.",
    };
  }
  if (id === "elixir-collector") {
    const economy = collectorProfile(version);
    return {
      stats: [
        stat("Hitpoints", c.hp, "heart"),
        stat("Elixir per cycle", economy.amount, "droplet"),
        stat("Production interval", seconds(economy.interval), "timer"),
        ...(economy.onDeath ? [stat("Elixir on destruction", economy.onDeath, "droplet")] : []),
        stat("Deploy time", seconds(deploymentTime(id, version)), "timer"),
        stat("Lifetime", seconds(c.lifetime!), "timer"),
        cost,
      ],
      note: "Starts in the queue. The first collection occurs one production interval after deployment. Stored elixir is capped at 10. " +
        (economy.onDeath ? "Destruction or expiry grants one final elixir." : "Production stops when the building is destroyed or expires."),
    };
  }
  if (id === "furnace" && c.kind === "troop") {
    const wave = summonProfile(id, version)!;
    const child = cards[wave.child as CardId];
    return {
      stats: [
        stat("Hitpoints", c.hp, "heart"),
        stat("Damage", c.damage, "swords"),
        stat("Hit interval", seconds(c.interval), "timer"),
        ...attackStats(c, version),
        stat("Range", tiles(c.range), "scan"),
        targets,
        stat("Move speed", speed(c.speed), "timer"),
        stat("Spawns", quantity(wave.count, child.name), "users"),
        stat("First spawn delay", seconds(wave.start), "timer"),
        stat("Spawn interval", seconds(summonCycle(wave)), "timer"),
        ...(evolved && version >= CARD_EFFECT_RULES ? [stat("While attacking", seconds(firingInterval), "timer")] : []),
        stat("Spawn hitpoints", child.hp, "heart"),
        stat("Spawn damage per hit", child.damage, "swords"),
        stat("Troop deploy time", seconds(wave.deploy!), "timer"),
        stat("Deploy time", seconds(deploymentTime(id, version)), "timer"),
        cost,
      ],
      note: "The spawn clock starts after deployment. Rage speeds it up and slow delays it.",
    };
  }
  if (c.kind === "building" && Object.hasOwn(buildingSpawns, id)) {
    const spawn = buildingSpawns[id as keyof typeof buildingSpawns];
    const wave = summonProfile(id, version)!;
    const child = cards[wave.child as CardId];
    const deathCount = wave.deathCount ?? (id === "tombstone" ? tombstone.deathSpawnCount : 0);
    return {
      stats: [
        stat("Hitpoints", c.hp, "heart"),
        stat("Spawns", quantity(wave.count, spawn.name), "users"),
        stat("Spawn hitpoints", child.hp, "heart"),
        stat("Spawn damage per hit", child.damage, "swords"),
        stat("Spawn hit interval", seconds(child.interval), "timer"),
        stat("First spawn delay", seconds(wave.start), "timer"),
        stat(wave.interval ? "Wave interval" : "Spawn interval",
          seconds(summonCycle(wave)), "timer"),
        ...(wave.interval ? [stat("Troop spacing", seconds(wave.interval), "timer")] : []),
        stat("Deploy time", seconds(deploymentTime(id, version)), "timer"),
        stat("Troop deploy time", seconds(wave.deploy ?? spawn.deploy), "timer"),
        ...(wave.reach ? [stat("Activation range", tiles(wave.reach), "scan")] : []),
        ...(deathCount ? [stat("On destruction",
          quantity(deathCount, spawn.name), "users")] : []),
        stat("Lifetime", seconds(c.lifetime!), "timer"),
        cost,
      ],
      note: (wave.reach ? "Spawns only while enemy troops are in range. " : "The first wave starts as deployment finishes. ") +
        (deathCount
          ? "The listed death spawn also occurs when its lifetime expires."
          : wave.interval
            ? "The second troop does not appear if the building is destroyed before it spawns."
            : "Spawning stops when the building is destroyed or expires."),
    };
  }
  if (id === "goblin-gang")
    return {
      stats: [
        ...([
          { id: "goblins", name: "Goblin", group: "Goblins" },
          { id: "spear-goblins", name: "Spear Goblin", group: "Spear Goblins" },
        ] as const).flatMap(({ id: troop, name, group }) => {
          const unit = cards[troop];
          return [
            stat(group, c.count / 2, "users"),
            stat(`${name} hitpoints`, unit.hp, "heart"),
            stat(`${name} damage`, unit.damage, "swords"),
            stat(`${name} hit interval`, seconds(unit.interval), "timer"),
            ...attackStats(unit, version, name),
            stat(`${name} range`, tiles(unit.range), "scan"),
            stat(`${name} move speed`, speed(unit.speed), "timer"),
            stat(`${name} targets`, unit.hitsAir ? "Air & ground" : "Ground", "crosshair"),
          ];
        }),
        stat("Count", c.count, "users"),
        stat("Deploy time", seconds(deploymentTime(id, version)), "timer"),
        cost,
      ],
      note: "Hitpoints and damage are per troop of the named type. Each troop has its own hitpoints.",
    };
  if (id === "mirror")
    return {
      stats: [
        stat("Elixir", `Previous card + ${mirror.surcharge}`, "droplet"),
        stat("Effect", "Repeat previous card", "users"),
        ...(version >= MIRROR_RULES ? [stat("Copied card level", mirror.level, "users")] : []),
      ],
      note: "Starts in the queue. Copies the last card you played, including its targeting and deployment rules.",
    };
  if (id === "heal" && c.kind === "troop")
    return {
      stats: [
        stat("Hitpoints", c.hp, "heart"),
        stat("Damage", c.damage, "swords"),
        stat("Range", tiles(c.range), "scan"),
        stat("Damage radius", tiles(c.splash!), "scan"),
        ...attackStats(c, version),
        stat("Move speed", speed(c.speed), "timer"),
        stat("Deploy time", seconds(deploymentTime(id, version)), "timer"),
        ...healingStats(id, 11, false, c.hp).map(([label, value]) => stat(label, value, "heart")),
        stat("Pulse interval", seconds(spiritHealing.interval), "timer"),
        stat("Heal duration", seconds(spiritHealing.duration), "timer"),
        stat("Heal radius", tiles(spiritHealing.radius), "scan"),
        targets,
        cost,
      ],
      note: "Troops in range on impact keep healing as they move. Buildings are unaffected.",
    };
  if (id === "heal")
    return {
      stats: [
        stat("Healing per second", HEAL_PER_TICK / heal.healInterval, "heart"),
        stat("Duration", seconds(heal.duration), "timer"),
        stat("Linger", `Up to ${seconds(heal.buffDuration)}`, "timer"),
        radius,
        stat("Targets", "Friendly air & ground troops", "crosshair"),
        cost,
      ],
      note: "Restores troop health up to its maximum. Buildings are unaffected.",
    };
  if (id === "clone")
    return {
      stats: [
        stat("Copy hitpoints", 1, "heart"),
        radius,
        stat("Targets", "Friendly air & ground troops", "crosshair"),
        stat("Deploy delay", seconds(cloneForRules(version).buffDuration), "timer"),
        cost,
      ],
      note: "Intact shields and troops spawned by copies also have one hitpoint. Buildings and existing clones are unaffected.",
    };
  if (id === "goblin-barrel")
    return {
      stats: [
        stat("Summons", quantity(barrel.spawnCount, "Goblin"), "users"),
        stat("Flight speed", speed(barrel.speed), "timer"),
        stat("Deploy time", seconds(barrelDeployTime(version)), "timer"),
        stat("Hitpoints per Goblin", cards.goblins.hp, "heart"),
        stat("Damage per Goblin", cards.goblins.damage, "swords"),
        stat("Attack windup", seconds(combatTraits({ card: "goblins", barrelGoblin: true }, version).windup), "timer"),
        stat("Hit interval", seconds(cards.goblins.interval), "timer"),
        radius,
        cost,
      ],
      note: "The Goblins start deploying when the barrel lands. The impact deals no damage.",
    };
  if (id === "graveyard") {
    const graveyard = graveyardRules(version);
    return {
      stats: [
        stat("Summons", "Skeletons", "users"),
        stat("Duration", seconds(graveyard.duration), "timer"),
        stat("First spawn", seconds(graveyard.spawnInitialDelay), "timer"),
        ...("spawns" in graveyard ? [
          stat("Skeletons", graveyard.spawns.length, "users"),
          stat("Last spawn", seconds(graveyard.spawns[graveyard.spawns.length - 1].at), "timer"),
          stat("Deploy time", seconds(graveyard.spawnDeployTime), "timer"),
        ] : [stat("Spawn interval", seconds(graveyard.spawnInterval), "timer")]),
        radius,
        cost,
      ],
      note: "spawns" in graveyard
        ? "Skeletons emerge in a fixed sequence. The pattern flips across the center of the arena."
        : "Summons Skeletons throughout the area. The spell deals no direct damage.",
    };
  }
  if (id === "tornado") {
    const tornado = tornadoForRules(version);
    if (version >= TORNADO_RULES)
      return {
        stats: [
          stat("Damage per hit", c.damage, "swords"),
          stat("Crown Tower damage", tornadoRules.towerDamage, "swords"),
          stat("Duration", seconds(tornado.duration), "timer"),
          radius,
          targets,
          cost,
        ],
        note: "Each pulse damages troops and buildings. Only troops move toward the center.",
      };
    return {
      stats: [
        stat("Damage per second", c.damage / tornado.damageInterval, "swords"),
        stat("Duration", seconds(tornado.duration), "timer"),
        radius,
        stat("Targets", "Enemy air & ground troops", "crosshair"),
        cost,
      ],
      note: "Pulls troops toward the center. Buildings and Crown Towers are unaffected.",
    };
  }
  if (id === "lightning") {
    const lightning = lightningRules(version);
    return {
      stats: [
        stat("Damage per strike", c.damage, "swords"),
        stat(
          "Crown Tower damage",
          lightningDamage({ kind: "tower", nativeProjectileCrownDamage: version >= 44 ? true : undefined }, version >= STRIKE_RULES),
          "swords",
        ),
        stat("Maximum targets", Math.floor(lightning.duration / lightning.strikeInterval), "users"),
        stat("Strike interval", seconds(lightning.strikeInterval), "timer"),
        stat("Stun", seconds(lightning.stunDuration), "timer"),
        radius,
        targets,
        cost,
      ],
      note: "Strikes the highest-health eligible enemies in the area.",
    };
  }
  if (id === "log") {
    const log = logForRules(version);
    const towerDamage = "towerPercent" in log ? logTowerDamage : projectileCrownDamage(
      "log",
      { kind: "tower", nativeProjectileCrownDamage: true },
      c.damage,
      log.crownTowerDamageFraction,
    );
    return {
      stats: [
        stat("Damage", c.damage, "swords"),
        stat(
          "Crown Tower damage",
          towerDamage,
          "swords",
        ),
        stat("Rolling range", tiles(log.rollingRange), "scan"),
        stat("Knockback", tiles(log.knockback), "scan"),
        targets,
        cost,
      ],
      note: "Rolls through ground enemies and knocks eligible troops backward.",
    };
  }
  if (id === "freeze")
    return {
      stats: [
        stat("Effect", "Freeze", "timer"),
        ...(version >= STRIKE_RULES ? [
          stat("Damage", c.damage, "swords"),
          stat("Crown Tower damage", freezeDamage({ kind: "tower" }), "swords"),
        ] : []),
        stat("Duration", seconds(leveledAreaDuration(id, version)), "timer"),
        radius,
        targets,
        stat("Hidden Tesla", "Affected", "crosshair"),
        cost,
      ],
      note: version >= STRIKE_RULES
        ? "Deals damage once. Enemies entering after the cast are unaffected."
        : "Also freezes enemy buildings and Crown Towers.",
    };
  if (id === "rage") {
    const rage = rageForRules(version);
    return {
      stats: [
        stat(
          "Speed boost",
          `+${number((rage.speedMultiplier - 1) * 100)}%`,
          "timer",
        ),
        stat("Duration", seconds(leveledAreaDuration(id, version)), "timer"),
        stat("Linger", `Up to ${seconds(rage.buffDuration)}`, "timer"),
        radius,
        ...(version >= RAGE_RULES ? [
          stat("Impact damage", c.damage, "swords"),
          stat("Crown Tower damage", bottle.towerDamage, "swords"),
          stat("Impact delay", seconds(bottle.deploy), "timer"),
        ] : [stat("Targets", "Friendly troops & structures", "crosshair")]),
        cost,
      ],
      note: version >= RAGE_RULES
        ? "Hits air and ground enemies once, including hidden Tesla. Boosts friendly troops and visible structures until the area expires."
        : "Boosts troop movement, allied attacks and building production. Does not reach hidden Tesla. The boost ends when the area expires.",
    };
  }
  if (id === "poison") {
    const poison = poisonForRules(version);
    const stacked = version >= POISON_RULES;
    const dps = c.damage / poison.damageInterval;
    return {
      stats: [
        stat("Damage per second", dps, "swords"),
        stat(
          "Crown Tower / second",
          poisonTickDamage({ kind: "tower", nativeBuffCrownDamage: version >= 46 ? true : undefined }, stacked) /
            poison.damageInterval,
          "swords",
        ),
        ...(stacked ? [stat("Movement slow", Math.round((1 - poisonRules.speedMultiplier) * 100) + "%", "timer")] : []),
        stat("Duration", seconds(poison.duration), "timer"),
        stat("Linger", `Up to ${seconds(poison.buffDuration)}`, "timer"),
        radius,
        targets,
        cost,
      ],
      note: stacked
        ? "Each cast deals damage independently. Buried Teslas block new Poison applications."
        : "Damage lingers briefly after leaving the cloud. Buried Tesla blocks new Poison applications.",
    };
  }
  if (id==="barbarian-barrel" && version>=ROLL_RULES) {
    const {barrel,barrelLaunch}=heroStats;
    return {stats:[
      stat("Damage",c.damage,"swords"),
      stat("Launch distance",tiles(barrelLaunch.distance/1000),"scan"),
      stat("Rolling range",tiles(barrel.ProjectileRange/1000),"scan"),
      stat("Width",tiles(2*barrel.ProjectileRadius/1000),"scan"),
      stat("Deploy time",seconds(barrel.SpawnCharacterDeployTime/1000),"timer"),
      targets,cost,
    ],note:"A protected Monk can turn the rolling barrel back toward you."};
  }
  if (version>=FIELD_RULES && id==="void") {
    return {stats:[
      ...fields.void.tiers.map((tier,i)=>stat(["One target","2–4 targets","5+ targets"][i],
        tier.BaseDamage+" / "+tier.TowerDamage,"swords")),
      stat("Strikes",fieldPulses.void.length,"swords"),
      stat("First strike",seconds(fields.void.first/1000),"timer"),
      stat("Strike interval",seconds(fields.void.period/1000),"timer"),
      stat("Duration",seconds(fields.void.life/1000),"timer"),radius,targets,cost,
    ],note:"Each pair shows damage per strike to troops or buildings, then Crown Towers. Targets are counted again on every strike."};
  }
  if (version>=FIELD_RULES && id==="vines") {
    const v=fields.vines;
    return {stats:[
      stat("Damage per hit",v.BaseDamage,"swords"),stat("Crown Tower damage per hit",v.TowerDamage,"swords"),
      stat("Maximum targets",fieldPulses.vines.length,"scan"),
      stat("Hits per target",v.duration/v.tick,"swords"),
      stat("First snare",seconds(v.first/1000),"timer"),
      stat("Snare duration",seconds(v.duration/1000),"timer"),
      radius,targets,cost,
    ],note:"Each snare follows its target after the casting area disappears."};
  }
  if (version>=FIELD_RULES && (id==="earthquake" || id==="goblin-curse")) {
    const effect=id==="earthquake"?fields.quake:fields.curse;
    return {stats:[
      stat("Damage per hit",effect.BaseDamage,"swords"),
      ...(id==="earthquake"?[stat("Building damage per hit",fields.quake.BuildingDamage,"swords")]:[]),
      stat("Crown Tower damage per hit",effect.TowerDamage,"swords"),
      stat("Movement slow",-effect.slow+"%","timer"),
      stat("Hit interval",seconds(effect.tick/1000),"timer"),
      stat("Duration",seconds(effect.life/1000),"timer"),radius,targets,cost,
    ]};
  }
  if (isExtraSpell(id)) {
    return { stats: [
      stat(id === "void" ? "Maximum damage per strike" : "Damage per hit", c.damage, "swords"),
      ...(id === "earthquake" ? [stat("Building damage per hit", 286, "swords")] : []),
      ...(id !== "barbarian-barrel" && pulses[id].length > 1 ? [stat("Hits", pulses[id].length, "swords")] : []),
      stat("Duration", seconds(id==="royal-delivery" && version >= INTERACTION_RULES ? interactions.delivery/1000 : durations[id]), "timer"), radius, targets, cost,
    ] };
  }
  if (c.kind === "spell") {
    const shot = directShot(id, version);
    const waves = directWaves(id, version);
    const tower = directHit(c, { kind: "tower", nativeProjectileCrownDamage: version >= 44 ? true : undefined,
      nativeAreaCrownDamage: version >= 45 ? true : undefined }, version) * waves;
    return {
      stats: [
        stat(id === "arrows" ? "Volley damage" : "Damage", c.damage, "swords"),
        stat("Crown Tower damage", tower, "swords"),
        radius,
        targets,
        id === "arrows"
          ? stat("Waves", waves, "users")
          : id === "zap"
            ? stat("Stun", seconds(c.stun ?? 0), "timer")
            : stat(
                "Knockback",
                tiles(directKnockback(id, version)),
                "scan",
              ),
        ...(id === "arrows" && shot ? [
          stat("Damage per wave", shot.damage, "swords"),
          stat("Wave interval", seconds(waveGap(version)), "timer"),
        ] : []),
        cost,
      ],
      note:
        id === "arrows"
          ? waves > 1 ? "Each wave hits separately. A shield absorbs the hit that breaks it." :
            "A single flight of 15 arrows deals the full volley damage once."
          : id === "zap"
            ? "Stuns enemies and resets their attacks."
            : "Knockback applies to eligible troops.",
    };
  }
  const aim = evolved && version >= CARD_EFFECT_RULES;
  const pellets = id === "hunter" && version >= CARD_EFFECT_RULES;
  const powered = evolved && id === "archers" && version >= EVOLUTION_RULES;
  const windForm = evolved && version >= WIND_RULES;
  const shield = windForm && id === "wizard" ? evo.shield : cardShieldHitpoints(id, version);
  const charge = id === "royal-recruits" ? Infinity : chargeRange(id, version);
  const jumps = version >= RIVER_JUMP_RULES && canJumpRiver(id, version);
  const dash = id === "bandit" ? dashProfile(version) : undefined;
  const inferno = id === "inferno-tower" || id === "inferno-dragon" ? id : undefined;
  const tank = evolved && id === "inferno-dragon" && version >= CARD_EFFECT_RULES;
  const effects = deathEffects(version);
  const spawn = id === "golem"
    ? { ...effects.golem, name: "Golemite",
        note: "The Golem and each Golemite explode on death, damaging nearby air and ground enemies and knocking back eligible troops." }
    : id === "lava-hound"
    ? { ...effects[id], name: "Lava Pup",
        note: "The Hound targets buildings. Its Pups can attack air and ground enemies. The split deals no death damage." }
    : id === "battle-ram"
    ? { card: "barbarians" as const, name: "Barbarian", ...ramBreakup(version),
        note: "The ram breaks on its first building hit or when destroyed, releasing its Barbarians." }
    : id === "night-witch" ? nightWitchSpawn : undefined;
  const child = spawn && cards[spawn.card];
  const wave = summonProfile(id, version);
  const summoned = wave && cards[wave.child as CardId];
  const deathBomb = deathBombFor(id, version);
  const showEvolution = evolved && version >= HEALING_RULES;
  const blast = version >= CARD_EFFECT_RULES ? deathBlastFor(id) : undefined;
  const doubleDrop = aim && id === "skeleton-barrel";
  const hp = doubleDrop ? barrelDrop.hp : showEvolution && id === "bats" ? evolvedBatHp(c.hp) : c.hp;
  const healer = id === "battle-healer" && version >= CARD_EFFECT_RULES ? cardEffects.healer : undefined;
  const isSquad = id === "three-musketeers" && version >= SQUAD_RULES;
  const note = [
    doubleDrop ? "Releases Skeletons once at the health threshold and again on destruction. Each drop deals its own ground damage." : "",
    pellets ? "Each pellet stops at the first enemy it hits. The full volley assumes all pellets connect." : "",
    aim && id === "hunter" ? "The net fires independently at the closest eligible troop. On impact it stuns the target and grounds it if airborne. A full bar means the net can fire when a target is available." : "",
    aim && id === "elite-barbarians" ? "Each Barbarian has a separate spear timer. A spear needs a distant ground target and leaves a trail of Rage." : "",
    aim && id === "electro-giant" ? "Each pulse affects nearby enemy troops. A troop can lose a level only once, even if several pulses reach it." : "",
    aim && id === "goblin-drill" ? "At each health threshold the Drill can move around a nearby enemy Crown Tower. Each mark above it represents a remaining move." : "",
    powered ? "Each Archer checks the distance to the target when drawing the bow. The outer band shows Power Shot range at deployment." : "",
    aim && id === "executioner" ? "Close hits are measured from the throw point on both passes. Only the outgoing axe pushes troops." : "",
    aim && id === "musketeer" ? "The sniper lane starts beyond normal range. The nearest visible enemy ahead in that lane takes priority. Sniper shots ignore Crown Towers. Each mark above the Musketeer represents one remaining sniper shot." : "",
    aim && id === "cannon" ? "Moving the Cannon forward shifts both rows of shells. Their columns stay fixed. Each shell hits air and ground targets." : "",
    healer ? `Heals nearby friendly troops in ${healer.BuffTime / healer.HitFrequency} pulses on deployment and each attack. Buildings and Battle Healers are unaffected.` : "",
    showEvolution && id === "bats" ? `Each hit starts ${evo.batDuration / evo.batInterval} healing pulses per Bat. Healing can raise each Bat’s maximum hitpoints up to the cap.` : "",
    showEvolution && id === "witch" ? "Each fallen Skeleton she summoned sends her a soul. Healing can raise her maximum hitpoints up to the cap." : "",
    showEvolution && id === "pekka" ? `Defeated troops give a small soul below ${number(evo.soulThresholds[0])} maximum hitpoints, a medium soul from there and a large soul at ${number(evo.soulThresholds[1])} or more. Shields count toward the total.` : "",
    isSquad ? "Each Musketeer chooses a melee attack against nearby ground targets. Air targets always take ranged damage. The second Musketeer to deploy has the longer windup." : "",
    c.count > 1
      ? "Each troop has its own hitpoints. Damage is per troop, per hit."
      : "",
    shield > 0
      ? "Shield hitpoints are separate. A hit that breaks the shield does not damage the body."
      : "",
    jumps ? "Jumps across open water. Crosses bridges at ground speed." : "",
    Number.isFinite(charge)
      ? "Charges after moving the listed distance, doubling movement speed. Stun resets the charge."
      : "",
    spawn ? `${id === "night-witch" && wave?.start ? "Summons Bats after deployment. Rage and slow affect the spawn clock." : spawn.note} Spawn hitpoints and damage are per troop.` : "",
    id === "mighty-miner" && version >= TUNNEL_RULES
      ? "Drill damage builds on the same target. Explosive Escape resets the drill and leaves a bomb that hits air and ground while the Miner tunnels to the opposite lane."
      : "",
    id === "miner" ? "The Miner starts deploying when he surfaces. Longer tunnels take more time." : "",
    id === "mortar" ? "Cannot target enemies inside the minimum range. Larger enemies can be targeted closer to the Mortar." : "",
    id === "electro-wizard" ? "Fires two bolts per attack. Both hit one opponent when no second target qualifies; otherwise each target takes one bolt." : "",
    tank ? `Damage rises with each hit threshold. The Evolution keeps its charge across targets until ${tankDuration} seconds pass without a hit.` :
    inferno ? "Damage is per hit. Stage times use the attack clock: Rage accelerates the ramp and slow delays it. Stun, losing range or changing targets resets the beam." : "",
    id === "witch" && wave?.start ? "Skeletons appear together after deployment. Rage and slow affect the spawn clock. Spawn hitpoints and damage are per Skeleton." : id === "witch" ? "The first Skeleton wave starts as deployment finishes. Skeletons appear separately at the listed spacing. Rage and slow affect the spawn clock. Spawn hitpoints and damage are per Skeleton." : "",
    id === "bomb-tower" && deathBomb
      ? "Drops a timed bomb where it is destroyed, even when its lifetime runs out. Its normal attack targets ground enemies." :
    deathBomb && !deathBomb.air ? "Drops a timed bomb that damages nearby ground enemies." :
    deathBomb ? "Drops a timed bomb where it is destroyed. The bomb damages nearby enemy air and ground units and buildings" +
      (deathBomb.knockback ? ", knocking back eligible troops." : ".") +
      (id === "balloon" ? " Its normal attack targets buildings." : " Its normal attack targets ground enemies.") : "",
    id === "lumberjack" && version >= RAGE_RULES
      ? "Drops a Rage bottle on death. It damages nearby enemies once and speeds up friendly troops and structures." :
    id === "lumberjack" ? "Drops a Rage bottle on death that boosts nearby friendly troops and structures." : "",
  ]
    .filter(Boolean)
    .join(" ");
  return {
    stats: [
      stat(c.count > 1 ? "Hitpoints per troop" : "Hitpoints", hp, "heart"),
      ...(windForm && id === "wizard" ? [
        stat("Shield blast", evo.burst, "swords"),
        stat("Blast radius", tiles(evo.burstRadius / 1000), "scan"),
      ] : []),
      ...(windForm && id === "valkyrie" ? [
        stat("Whirlwind per hit", whirlwind.damage, "swords"),
        stat("Tower per hit", whirlwind.towerDamage, "swords"),
      ] : []),
      ...(healer || showEvolution ? healingStats(id, 11, showEvolution, hp)
        .map(([label, value]) => stat(label, value, "heart")) : []),
      ...(healer ? [
        stat("Heal radius", tiles(healer.Radius / 1000), "scan"),
        stat("Pulse interval", seconds(healer.HitFrequency / 1000), "timer"),
      ] : []),
      ...(showEvolution && id === "bats" ? [stat("Pulse interval", seconds(evo.batInterval / 1000), "timer")] : []),
      ...(showEvolution && id === "witch" ? [stat("Soul delay", seconds(cardEffects.witch.ConstantFlightDuration / 1000), "timer")] : []),
      ...(showEvolution && id === "pekka" ? [stat("Soul delay", seconds(evo.soulDelay / 1000), "timer")] : []),
      ...(shield > 0
        ? [
            stat(
              c.count > 1 ? "Shield per troop" : "Shield hitpoints",
              shield,
              "heart",
            ),
          ]
        : []),
      ...(inferno ? beamStages(inferno, evolved, version).map((damage, stage) =>
        stat(`Stage ${stage + 1} damage`, damage, "swords"),
      ) : [stat(
        pellets ? "Damage per pellet" : id === "electro-wizard" ? "Damage per bolt" : c.count > 1 ? "Damage per troop" : "Damage per hit",
        c.damage,
        "swords",
      )]),
      ...(id === "mighty-miner" && version >= TUNNEL_RULES ? [
        stat("Stage 2 damage", drillStats.middle, "swords"),
        stat("Stage 3 damage", drillStats.maximum, "swords"),
        stat("Bomb damage", drillStats.bomb, "swords"),
        stat("Bomb radius", tiles(interactions.miner.Radius / 1000), "scan"),
        stat("Bomb delay", seconds(interactions.miner.deploy / 1000), "timer"),
        stat("Tunnel speed", speed(interactions.miner.travelSpeed), "timer"),
      ] : []),
      ...(id === "miner" ? [
        stat("Crown Tower damage", minerCrownDamage(c.damage, version), "swords"),
        stat("Tunnel speed", speed(miner.travelSpeed), "timer"),
      ] : []),
      ...(dash ? [
        stat("Dash damage", dash.damage, "swords"),
        stat("Dash range", `${dash.minimum}–${tiles(dash.maximum)}`, "scan"),
        stat("Dash preparation", seconds(dash.chargeMs / 1000), "timer"),
      ] : []),
      ...(isSquad ? [
        stat("Melee damage", squad.melee.damage, "swords"),
        stat("Melee range", tiles(squad.melee.range), "scan"),
      ] : []),
      ...(id === "ice-wizard" && version >= WIZARD_RULES ? [
        stat("Deploy damage", wizards.spawn.damage, "swords"),
        stat("Deploy radius", tiles(wizards.spawn.radius), "scan"),
        stat("Deploy Crown Tower damage", wizards.spawn.towerDamage, "swords"),
        stat("Slow", Math.round((1 - wizards.slowMultiplier) * 100) + "%", "timer"),
        stat("Slow duration", seconds(wizards.slowDuration), "timer"),
      ] : []),
      ...(id === "electro-wizard" && version >= DIRECT_RULES ? [
        stat("Deploy damage", direct.spawn.damage, "swords"),
        stat("Deploy radius", tiles(direct.spawn.radius), "scan"),
        stat("Deploy stun", seconds(direct.spawn.stun), "timer"),
        stat("Deploy Crown Tower damage", direct.spawn.towerDamage, "swords"),
      ] : []),
      ...(id === "electro-wizard" ? [stat("Bolts per attack", electroWizard.targets, "crosshair")] : []),
      ...(tank ? [
        ...tankThresholds.map((hits,i) => stat(`Stage ${i + 2} after`, `${hits} hits`, "crosshair")),
        stat("Charge retained", seconds(tankDuration), "timer"),
      ] : inferno ? [
        stat("Stage 2 after", seconds(INFERNO_STAGE_SECONDS), "timer"),
        stat("Stage 3 after", seconds(2 * INFERNO_STAGE_SECONDS), "timer"),
      ] : []),
      ...(jumps ? [stat("Jump speed", speed(riverJump.speed), "timer")] : []),
      ...(Number.isFinite(charge)
        ? [
            stat("Charge damage", chargedAttackDamage({
              card: id, damage: c.damage, move: 0, chargeDistance: charge,
            }, version), "swords"),
            stat("Charge distance", tiles(charge), "scan"),
          ]
        : []),
      stat("Hit interval", seconds(c.interval), "timer"),
      stat("Range", tiles(powered ? powerShot.range(c.range) : c.range), "scan"),
      ...(pellets ? [
        stat("Pellets per volley", hunterVolley.pellets, "crosshair"),
        stat("Full volley", c.damage * hunterVolley.pellets, "swords"),
        stat("Pellet range", tiles(hunterVolley.range), "scan"),
        stat("Pellet speed", speed(hunterVolley.speed), "timer"),
        stat("Volley duration", seconds(hunterVolley.duration), "timer"),
      ] : []),
      ...(aim && id === "hunter" ? [
        stat("Net range", tiles(hunterNet.range), "scan"),
        stat("First net", seconds(hunterNet.first), "timer"),
        stat("Net cooldown", seconds(hunterNet.cooldown), "timer"),
        stat("Net cast", seconds(hunterNet.cast), "timer"),
        stat("Net speed", speed(hunterNet.speed), "timer"),
        stat("Net stun", seconds(hunterNet.duration), "timer"),
      ] : []),
      ...(aim && id === "elite-barbarians" ? [
        stat("Spear damage", rageSpear.damage, "swords"),
        stat("Spear range", rageSpear.minimum + "–" + tiles(rageSpear.range), "scan"),
        stat("First spear", seconds(rageSpear.first), "timer"),
        stat("Spear cooldown", seconds(rageSpear.cooldown), "timer"),
        stat("Rage radius", tiles(rageSpear.radius), "scan"),
        stat("Rage duration", seconds(rageSpear.duration), "timer"),
      ] : []),
      ...(aim && id === "electro-giant" ? [
        stat("Pulse radius", tiles(levelPulse.range), "scan"),
        stat("First pulse", seconds(levelPulse.first), "timer"),
        stat("Pulse interval", seconds(levelPulse.cooldown), "timer"),
      ] : []),
      ...(aim && id === "goblin-drill" ? [
        stat("Tower proximity", tiles(relocation.range), "scan"),
        stat("Move at", relocation.thresholds.join("% / ") + "% HP", "heart"),
        stat("Time hidden", seconds(relocation.duration), "timer"),
        stat("Goblins per move", relocation.guards.map(group => group.length).join(" / "), "users"),
      ] : []),
      ...(powered ? [
        stat("Power Shot", powerShot.damage(c.damage), "swords"),
        stat("Power Shot from", tiles(powerShot.threshold), "scan"),
      ] : []),
      ...(aim && id === "executioner" ? [
        stat("Close hit", closeAxe.damage(c.damage), "swords"),
        stat("Close range", tiles(closeAxe.range), "scan"),
        stat("First pass push", tiles(closeAxe.push), "scan"),
      ] : []),
      ...(aim && id === "musketeer" ? [
        stat("Sniper damage", sniper.damage(c.damage), "swords"),
        stat("Sniper ammo", sniper.rounds, "crosshair"),
        stat("Sniper range", `${sniper.minimum}–${tiles(sniper.maximum)}`, "scan"),
        stat("Lane width", tiles(2 * sniper.halfWidth), "scan"),
        stat("Sniper interval", seconds(sniper.interval), "timer"),
        stat("Sniper speed", speed(sniper.speed), "timer"),
      ] : []),
      ...(aim && id === "cannon" ? [
        stat("Barrage shells", barrage.shells.length, "crosshair"),
        stat("Barrage per shell", barrage.damage, "swords"),
        stat("Tower per shell", barrage.towerDamage, "swords"),
        stat("Blast radius", tiles(barrage.radius), "scan"),
        stat("Pushback", tiles(barrage.push), "scan"),
        stat("Shell delays", [...new Set(barrage.shells.map(s => s.delay))].sort().join(" / ") + " s", "timer"),
      ] : []),
      ...(id === "bowler" || id === "executioner" ? [
        stat("Projectile range", tiles(specialAttacks(version)[id].fields.projectileRange / 1000), "scan"),
        stat("Hit radius", tiles(specialAttacks(version)[id].radius), "scan"),
      ] : []),
      ...(id === "sparky" ? [
        stat("Charge time", seconds(specialAttacks(version).sparky.load), "timer"),
        ...(specialAttacks(version).sparky.recoil ? [
          stat("Recoil", tiles(specialAttacks(version).sparky.recoil), "scan"),
        ] : []),
      ] : []),
      ...(c.splash && !pellets && id !== "executioner" && id !== "bowler" ? [
        stat("Damage radius", tiles(c.splash), "scan"),
      ] : []),
      ...(id === "mortar" ? [
        stat("Minimum range", tiles(mortarMinimum(version)), "scan"),
      ] : []),
      ...attackStats(c, version),
      ...(c.kind === "troop" ? [stat("Move speed", speed(c.speed), "timer")] : []),
      stat("Deploy time", seconds(deploymentTime(id, version)), "timer"),
      targets,
      c.kind === "building"
        ? stat("Lifetime", seconds(c.lifetime ?? 0), "timer")
        : stat("Count", c.count, "users"),
      ...(id === "ice-spirit" ? [stat("Freeze duration", seconds(effects.freeze), "timer")] : []),
      ...(id === "ice-golem" ? [
        stat("Death damage", effects.ice.damage, "swords"),
        stat("Death radius", tiles(effects.ice.radius), "scan"),
        stat("Slow field duration", seconds(effects.ice.duration), "timer"),
        stat("Slow duration", seconds(effects.ice.slow), "timer"),
      ] : []),
      ...(blast ? [
        stat(id === "skeleton-barrel" ? "Damage per drop" : "Death damage", blast.damage, "swords"),
        stat("Blast radius", tiles(blast.radius), "scan"),
        stat("Blast targets", blast.air ? "Air & ground" : "Ground", "crosshair"),
        stat("Blast knockback", tiles(blast.knockback), "scan"),
      ] : []),
      ...(id === "skeleton-barrel" && blast ? [
        ...(doubleDrop ? [
          stat("First drop", barrelDrop.threshold + "% HP", "heart"),
          stat("First drop HP", Math.floor(hp * barrelDrop.threshold / 100), "heart"),
        ] : []),
        stat("Drops", doubleDrop ? 2 : 1, "users"),
        stat("Skeletons per drop", barrelDrop.count, "users"),
        stat("Spawn hitpoints", cards.skeletons.hp, "heart"),
        stat("Spawn damage per hit", cards.skeletons.damage, "swords"),
        stat("Spawn deploy time", seconds(barrelDrop.deploy), "timer"),
      ] : []),
      ...(deathBomb ? [
        stat("Death bomb damage", deathBomb.damage, "swords"),
        stat("Bomb delay", seconds(deathBomb.delay), "timer"),
        stat("Bomb radius", tiles(deathBomb.radius), "scan"),
        stat("Bomb targets", deathBomb.air ? "Air & ground" : "Ground", "crosshair"),
        ...(deathBomb.knockback ? [stat("Bomb knockback", tiles(deathBomb.knockback), "scan")] : []),
      ] : []),
      ...(id === "lumberjack" && version >= RAGE_RULES ? [
        stat("Bottle damage", cards.rage.damage, "swords"),
        stat("Bottle Crown Tower damage", bottle.towerDamage, "swords"),
        stat("Bottle radius", tiles(cards.rage.radius!), "scan"),
        stat("Bottle delay", seconds(bottle.deploy), "timer"),
        stat("Speed boost", `+${number((bottle.speedMultiplier - 1) * 100)}%`, "timer"),
      ] : []),
      ...(id === "lumberjack" ? [stat("Death Rage duration", seconds(leveledAreaDuration(id, version)), "timer")] : []),
      ...(id === "witch" && wave && summoned ? [
        stat("Spawns", quantity(wave.count, "Skeleton"), "users"),
        stat("First spawn delay", seconds(wave.start), "timer"),
        stat("Wave interval", seconds(summonCycle(wave)), "timer"),
        stat("Troop spacing", seconds(wave.interval), "timer"),
        stat("Spawn hitpoints", summoned.hp, "heart"),
        stat("Spawn damage per hit", summoned.damage, "swords"),
        stat("Spawn hit interval", seconds(summoned.interval), "timer"),
        stat("Spawn targets", "Ground", "crosshair"),
        stat("Spawn deploy time", seconds(deploymentTime("skeletons", version)), "timer"),
      ] : []),
      ...(spawn && child ? [
        ...(id === "night-witch" ? [
          stat("Spawns", quantity(wave!.count, spawn.name), "users"),
          stat("First spawn delay", seconds(wave!.start), "timer"),
          stat("Spawn interval", seconds(summonCycle(wave!)), "timer"),
        ] : []),
        stat("On destruction", quantity(wave?.deathCount ?? spawn.count, spawn.name), "users"),
        stat("Spawn hitpoints", child.hp, "heart"),
        stat("Spawn damage per hit", child.damage, "swords"),
        stat("Spawn hit interval", seconds(child.interval), "timer"),
        stat("Spawn targets", child.buildingsOnly ? "Buildings" :
          child.hitsAir ? "Air & ground" : "Ground", "crosshair"),
        stat("Spawn deploy time", seconds(spawn.deploy), "timer"),
        ...(id === "golem" ? [
          stat("Death damage", effects.blasts.golem.damage, "swords"),
          stat("Death radius", tiles(effects.blasts.golem.radius), "scan"),
          stat("Golemite death damage", effects.blasts.golemite.damage, "swords"),
          stat("Golemite death radius", tiles(effects.blasts.golemite.radius), "scan"),
        ] : []),
      ] : []),
      cost,
    ],
    ...(note ? { note } : {}),
  };
}
