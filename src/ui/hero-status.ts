import type { Battle, Entity } from "../game/battle-core";
import { COMBAT_STEP } from "../game/match-pacing";
import { heroStats as stats, heroes, type Hero } from "../game/heroes";
import { clock, type AbilityStatus } from "./ability-status";

type Scene = Pick<
  Battle,
  "tick" | "time" | "entities" | "areas" | "projectiles"
>;

function waiting(label: string): AbilityStatus {
  return { phase: "waiting", label, badge: "…", fraction: 0 };
}

function health(unit: Entity, label: string): AbilityStatus {
  const fraction = Math.min(1, unit.hp / unit.maxHp);
  return {
    phase: "effect",
    label,
    badge: Math.ceil(fraction * 100) + "%",
    fraction,
  };
}

// A paid cast can outlive the caster, as can a summon, roll or projectile.
// Use the actual surviving object. Never create a second activation button.
export function heroStatus(id: Hero, scene: Scene): AbilityStatus | undefined {
  const { entities, time, tick } = scene;
  for (let i = entities.length - 1; i >= 0; i--) {
    const unit = entities[i];
    if (unit.hp <= 0 || unit.clone || unit.team !== "blue") continue;
    if (
      unit.hero === id &&
      unit.triggerTick !== undefined &&
      unit.triggerTick > tick
    )
      return clock(
        "cast",
        "Casting",
        (unit.triggerTick - tick) * COMBAT_STEP,
        heroes[id].trigger / 1000,
      );
    if (id === "musketeer" && unit.heroAppearance === "musketeer-turret")
      return health(unit, "Turret HP");
    if (id === "tombstone" && unit.heroQueen !== undefined)
      return health(unit, "Queen HP");
    if (id === "dark-prince" && unit.heroMount) return health(unit, "Rhino HP");
    if (id === "ice-wizard" && unit.heroAppearance === "ice-wizard-snowman") {
      if (unit.fadeAt === undefined) return waiting("Freezing");
      if (unit.fadeAt > time)
        return clock(
          "effect",
          "Snowman",
          unit.fadeAt - time,
          stats.snowman.LifeTime / 1000,
        );
    }
    if (id === "balloon" && unit.cadetLanding && unit.deploy > 0)
      return clock(
        "cast",
        "Landing",
        unit.deploy,
        stats.dropShot.SpawnCharacterDeployTime / 1000,
      );
    if (unit.hero !== id) continue;
    if (unit.queuedBarrel) return waiting("Queued");
    if (!unit.abilityUses) continue;
    if (unit.banner?.secondAt !== undefined && unit.banner.secondAt > time)
      return clock(
        "cast",
        "Next wave",
        unit.banner.secondAt - time,
        stats.banner.delays[1] / 1000,
      );
    if (unit.cadetLaunch !== undefined) return waiting("Launching");
    if (unit.cubeAim) return waiting("Freezing");
    if (unit.rerolled && unit.deploy > 0)
      return clock(
        "cast",
        "Redeploy",
        unit.deploy,
        stats.reroll.DeployDuration / 1000,
      );
    if (unit.tripleUntil && unit.tripleUntil > time)
      return clock(
        "effect",
        "Triple shot",
        unit.tripleUntil - time,
        stats.tripleWindow.ActionDuration / 1000,
      );
    if (unit.warpLeg)
      return waiting(unit.warpLeg === "out" ? "Warping" : "Returning");
    if (unit.warpReturnAt && unit.warpReturnAt > time)
      return clock(
        "effect",
        "Return",
        unit.warpReturnAt - time,
        stats.warpWindow.ReturnDelay / 1000,
      );
    if (unit.spinTicks !== undefined) {
      const duration = stats.spinClock.DefaultValue / 1000;
      const left = duration - unit.spinTicks * COMBAT_STEP;
      if (left > 0) return clock("effect", "Whirlwind", left, duration);
    }
    if (unit.siege && unit.siege.ready > time)
      return clock(
        "cast",
        "Setting up",
        unit.siege.ready - time,
        stats.siegeLock.ActionDuration / 1000,
      );
    if (id === "mini-pekka" && unit.castUntil && unit.castUntil > tick)
      return {
        phase: "effect",
        label: "Boosted",
        badge: "Lv." + unit.battleLevel,
        fraction: 1,
      };
    if (!unit.heroUntil || unit.heroUntil <= time) continue;
    const left = unit.heroUntil - time;
    switch (id) {
      case "knight":
        if (unit.shield)
          return clock(
            "effect",
            "Shield",
            left,
            stats.shieldBuff.SpawnTime / 1000,
          );
        break;
      case "berserker":
        return clock("effect", "Survival", left, stats.rage.SpawnTime / 1000);
      case "bowler":
        return clock("effect", "Siege", left, stats.siege.SpawnTime / 1000);
      case "wizard":
        return clock("effect", "Flight", left, stats.flight.SpawnTime / 1000);
      case "electro-wizard":
        return clock("effect", "Surge", left, stats.surgeTime.SpawnTime / 1000);
    }
  }
  if (id === "giant") {
    for (const victim of entities) {
      const h = victim.hurl;
      if (!h || h.team !== "blue" || victim.hp <= 0) continue;
      if (h.launch > tick)
        return clock(
          "cast",
          "Throw",
          (h.launch - tick) * COMBAT_STEP,
          stats.hurlPush.PushbackDelay / 1000,
        );
      const duration = stats.hurlFlight.Duration / 1000;
      return clock(
        "effect",
        "Landing",
        duration - (tick - h.launch) * COMBAT_STEP,
        duration,
      );
    }
  }
  if (id === "ice-golem" || id === "barbarian-barrel") {
    for (let i = scene.areas.length - 1; i >= 0; i--) {
      const area = scene.areas[i];
      if (area.card !== id || area.remaining <= 0) continue;
      if (area.team === "blue" && area.storm)
        return clock("effect", "Snowstorm", area.remaining, area.duration);
      if (area.roll?.owner === "blue") {
        if (area.queuedBarrel) return waiting("Queued");
        if (area.rider)
          return clock("effect", "Rolling", area.remaining, area.duration);
      }
    }
  }
  if (
    id === "balloon" &&
    scene.projectiles.some(
      (p) => p.style === "hero-balloon-drop" && p.team === "blue",
    )
  )
    return waiting("Gliding");
}
