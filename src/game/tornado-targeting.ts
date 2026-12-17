import { mirrorAmount } from "./mirror";
import { CURRENT_RULES, TORNADO_RULES } from "./match-pacing";
import { CARD_MAP, cardsForRules } from "./cards";
import { aiBodyValue } from "./ai-body-value";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import {
  createKingDefense,
  kingDefenseScore,
  type KingDefense,
} from "./king-defense";
import type { MatchFinisher } from "./match-finisher";
import { createSpellDamageReservation } from "./spell-reservations";
import {
  hiddenSpellTarget,
  spellCandidatePoints,
  spellContains,
  type SpellTarget,
} from "./spell-targeting";
import { tornadoPull } from "./tornado-pull";
import { tornadoForRules, tornadoHits } from "./tornado-clock";

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Damage groups and pull deployed pressure away from friendly towers. */
export function tornadoSpellTarget(
  team: Team,
  entities: readonly Entity[],
  areas: readonly AreaEffect[],
  projectiles: readonly Projectile[],
  cost = CARD_MAP.tornado.cost,
  kingDefense?: KingDefense,
  finisher?: MatchFinisher,
  rulesVersion = CURRENT_RULES,
  boosted = false,
): SpellTarget | undefined {
  const native = rulesVersion >= TORNADO_RULES;
  const tornado = tornadoForRules(rulesVersion);
  const perHit = mirrorAmount(cardsForRules(rulesVersion).tornado.damage, boosted);
  const hits = native
    ? tornadoHits
    : Math.floor(tornado.duration / tornado.damageInterval);
  const enemies = entities.filter(
    (e) =>
      e.hp > 0 &&
      e.team !== team &&
      (e.kind === "troop" || (native && e.kind === "building")) &&
      !e.dash &&
      !hiddenSpellTarget(e),
  );
  const canFinish = finisher?.canFinishWithTornado(boosted);
  if (!enemies.length && !canFinish) return;
  const towers = entities.filter(
    (e) => e.hp > 0 && e.team === team && e.kind === "tower",
  );
  const defense =
    kingDefense ?? createKingDefense(team, entities, projectiles, areas, Infinity, rulesVersion);
  const reserve = createSpellDamageReservation(
    team,
    entities,
    projectiles,
    areas,
  );
  const lightning = canFinish
    ? areas.filter(
        (a) =>
          a.card === "lightning" &&
          a.team === team &&
          a.remaining > 0 &&
          entities.some(
            (e) =>
              e.kind === "tower" &&
              e.team !== team &&
              e.hp > 0 &&
              !(a.struck ?? []).includes(e.id) &&
              spellContains(a, e, a.radius + e.radius),
          ),
      )
    : [];
  let maximum = 0;
  const evaluated = enemies.map((e) => {
    const reserved = reserve(e);
    const hp = Math.max(0, e.hp + (e.shield ?? 0) - reserved);
    let shield = Math.max(0, (e.shield ?? 0) - reserved),
      damage = 0;
    for (let i = 0; i < hits; i++) {
      const hit =
        shield > 0
          ? Math.min(shield, perHit)
          : perHit;
      damage += hit;
      shield = Math.max(0, shield - hit);
    }
    const covered = !native && areas.some(
      (a) =>
        a.card === "tornado" &&
        a.team === team &&
        a.remaining > 0.5 &&
        spellContains(a, e, a.radius + e.radius),
    );
    const bodyValue = aiBodyValue(e, rulesVersion);
    let nearTower: Entity | undefined;
    let best = Infinity;
    if (e.kind === "troop") {
      for (const tower of towers) {
        const gap = distance(e, tower);
        if (gap < best) {
          nearTower = tower;
          best = gap;
        }
      }
    }
    const pressure =
      nearTower &&
      e.deploy <= 0 &&
      e.active &&
      best <= e.range + nearTower.radius + e.radius + 4;
    const health = Math.max(0, Math.min(1, e.hp / e.maxHp));
    const control = bodyValue * (0.25 + 0.75 * health);
    const damageValue = bodyValue * Math.min(
      1,
      Math.min(damage, hp) / (e.maxHp + (e.maxShield ?? 0)) +
        (hp > 1e-6 && hp <= damage ? 0.35 : 0),
    ) * ((team === "red" ? e.y < 15 : e.y > 17) ? 1.2 : 1);
    if (!covered && hp > 1e-6) {
      maximum += damageValue;
      if (pressure && e.speed > 0) maximum += control * 0.75;
    }
    return { entity: e, hp, covered, nearTower, pressure, control, damageValue };
  });
  // Even a perfect cast cannot exceed every target's full damage and control.
  // Keep the search for saves and finishes, regardless of ordinary body value.
  if (!canFinish && !Number.isFinite(defense.baseline) && maximum + 1e-8 < cost * 0.9) return;
  const points = new Map<number, Point>();
  const add = (point: Point) => {
    const px = point.x < 0.5 ? 0.5 : point.x > 17.5 ? 17.5 : point.x;
    const py = point.y < 0.7 ? 0.7 : point.y > 31.3 ? 31.3 : point.y;
    points.set(Math.round(px * 1000) * 32768 + Math.round(py * 1000), {
      x: px,
      y: py,
    });
  };
  const assessFinish = canFinish && (native || lightning.length > 0);
  if (native && assessFinish)
    for (const e of entities)
      if (e.kind === "tower" && e.team !== team && e.hp > 0) add(e);
  for (const point of spellCandidatePoints(enemies, tornado.radius)) add(point);
  for (const t of evaluated) {
    if (
      !t.nearTower ||
      (!t.pressure &&
        !defense.threats.some((f) => f.attacker.id === t.entity.id))
    )
      continue;
    const gap = distance(t.entity, t.nearTower);
    if (gap <= 1e-8) continue;
    for (const reach of [3, 5])
      add({
        x: t.entity.x + ((t.entity.x - t.nearTower.x) / gap) * reach,
        y: t.entity.y + ((t.entity.y - t.nearTower.y) / gap) * reach,
      });
  }
  // Pull blockers away from a pending circle even when their reserved damage
  // leaves no ordinary removal value. Their movement can expose a tower.
  for (const cloud of lightning) {
    add(cloud);
    for (const e of enemies) {
      const gap = distance(e, cloud);
      if (gap <= 1e-8) continue;
      for (const reach of [3, 5])
        add({
          x: e.x + ((e.x - cloud.x) / gap) * reach,
          y: e.y + ((e.y - cloud.y) / gap) * reach,
        });
    }
  }
  let best: SpellTarget | undefined;
  for (const point of points.values()) {
    const rescue = defense.evaluate("tornado", point, boosted);
    // A second pull must preserve a rescue the current areas already provide.
    if (rescue.worsens) continue;
    if (
      assessFinish &&
      !rescue.improves &&
      finisher!.baseline?.winner === team
    ) {
      const ending = finisher!.outcomeAt("tornado", point, boosted);
      if (ending?.winner !== team || ending.step > finisher!.baseline.step)
        continue;
    }
    let value = 0,
      penalty = 0;
    for (const t of evaluated) {
      if (
        t.hp <= 1e-6 ||
        t.covered ||
        !spellContains(point, t.entity, tornado.radius + t.entity.radius)
      )
        continue;
      value += t.damageValue;
      if (!t.pressure || !t.nearTower || t.entity.speed <= 0) continue;
      const moved = tornadoPull(t.entity, point, native);
      if (!moved) continue;
      const gain =
        distance(moved, t.nearTower) - distance(t.entity, t.nearTower);
      // Reward movement away from pressure without endangering another tower.
      const towardTower = towers.some(
        (tower) => distance(moved, tower) < distance(t.entity, tower) - 1e-6,
      );
      if (gain > 0 && !towardTower)
        value +=
          t.control *
          0.75 *
          Math.min(
            1,
            gain /
              (t.entity.speed *
                tornado.attractPercentage *
                tornado.areaHitInterval),
          );
      else if (gain < 0 || towardTower) penalty += t.control;
    }
    const protectsKing = rescue.improves;
    const match = assessFinish
      ? finisher!.evaluate("tornado", point, cost, value, boosted)
      : undefined;
    const score =
      match?.score ??
      (protectsKing
        ? kingDefenseScore(rescue, cost, value)
        : 3 + 2 * (value - cost * 0.9) - penalty);
    if (!match && !protectsKing && (value < cost * 0.9 || score <= 0)) continue;
    if (!best || score > best.score + 1e-8)
      best = {
        ...point,
        score,
        value,
        ...(match ? { matchDecisionStep: match.matchDecisionStep } : {}),
        ...(protectsKing
          ? { protectsKing: true, kingThreatStep: defense.baseline }
          : {}),
      };
  }
  return best;
}
