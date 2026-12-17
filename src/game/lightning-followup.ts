import { cardsForRules, type CardId } from "./cards";
import { appendDirectShots, directSpellDuration } from "./direct-spells";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { currentLightningDamage, createWindupHealth } from "./windup-health";
import { logSpellContains, logSpellProjectile } from "./log-flight";
import {
  impactSteps,
  projectileDamagePackets,
  type DamagePacket,
} from "./projectile-impacts";
import { areaDamagePackets } from "./status-health";
import { poisonForRules } from "./poison-clock";
import { leveledAreaDuration } from "./combat";
import { CURRENT_RULES, STRIKE_RULES, POISON_RULES } from "./match-pacing";
import tornado from "./tornado-data.json" with { type: "json" };

const FOLLOWUPS = new Set<CardId>([
  "zap",
  "fireball",
  "arrows",
  "rocket",
  "poison",
  "rage",
  "freeze",
  "log",
  "tornado",
]);
export const isLightningFollowup = (card: CardId) => FOLLOWUPS.has(card);
export const hasFriendlyLightning = (
  team: Team,
  areas: readonly AreaEffect[],
) =>
  areas.some(
    (a) => a.card === "lightning" && a.team === team && a.remaining > 0,
  );

/** A proposed current-rule spell can redirect an existing Lightning pulse.
 * Current Tornado pulls affect pulse membership and projectile contacts. */
export function createLightningFollowup(
  card: CardId,
  team: Team,
  entities: readonly Entity[],
  projectiles: readonly Projectile[],
  areas: readonly AreaEffect[],
  version = CURRENT_RULES,
) {
  if (card === "log")
    return createLogLightningFollowup(team, entities, projectiles, areas);
  const rules = cardsForRules(version)[card];
  const towers = entities.filter(
    (e) => e.team !== team && e.kind === "tower" && e.hp > 0,
  );
  const cache = new Map<string, Map<number, readonly DamagePacket[]>>();
  const pull =
    card === "tornado" ? createWindupHealth(projectiles, entities) : undefined;
  const moving =
    !!pull || areas.some((a) => a.card === "tornado" && a.remaining > 0);
  const launches = card !== "poison" && card !== "freeze" && !pull;
  const radius = rules.radius ?? 0;
  return (point: Point) => {
    // Pulls can change contacts between waves, so reuse only identical aims.
    // Static boards can share all centers with the same arrival and victims.
    let key: string;
    if (moving) {
      key = point.x + "," + point.y;
    } else {
      key = launches ? String(impactSteps(directSpellDuration(card, team, point, version))) : "";
      for (let i = 0; i < entities.length; i++) {
        const e = entities[i];
        if (e.hp <= 0 || e.team === team || (e.air && !rules.hitsAir)) continue;
        if (Math.hypot(e.x - point.x, e.y - point.y) < radius + e.radius)
          key += ":" + e.id;
      }
    }
    const known = cache.get(key);
    if (known) return known;
    let proposedShots = projectiles;
    if (launches) {
      const shots = projectiles.slice();
      appendDirectShots(shots, -3, rules, team, point, version);
      proposedShots = shots;
    }
    const duration = card === "freeze" ? leveledAreaDuration("freeze", version) : poisonForRules(version).duration;
    const proposedAreas: readonly AreaEffect[] =
      card === "poison" || card === "freeze"
        ? [
            ...areas,
            {
              id: -1, card, team, x: point.x, y: point.y, radius, duration, remaining: duration,
              ...(card === "poison" && version >= POISON_RULES ? { stackingPoison: true as const } : {}),
              ...(card === "freeze" && version >= 63 ? { freezeOnCast: true as const } : {}),
              ...(card === "freeze" && version >= STRIKE_RULES ? { nativeStrikes: true as const } : {}),
            },
          ]
        : pull
          ? [
              ...areas,
              {
                id: -1,
                card: "tornado",
                team,
                x: point.x,
                y: point.y,
                radius: tornado.radius,
                duration: tornado.duration,
                remaining: tornado.duration,
                hitAt: 0,
                damageAt: tornado.damageInterval,
              },
            ]
          : areas;
    const strikes = pull
      ? pull.lightning(proposedAreas, 60, areas.length)
      : currentLightningDamage(entities, proposedAreas, proposedShots);
    const result = new Map<number, readonly DamagePacket[]>();
    for (const tower of towers)
      result.set(tower.id, [
        ...projectileDamagePackets(tower, proposedShots, entities),
        ...areaDamagePackets(tower, proposedAreas),
        ...(strikes.get(tower.id) ?? []),
      ]);
    cache.set(key, result);
    return result;
  };
}

/** Only a contact before a remaining friendly pulse can redirect Lightning.
 * Rolling contact time depends on launch Y, while X only selects the lane. */
function createLogLightningFollowup(
  team: Team,
  entities: readonly Entity[],
  projectiles: readonly Projectile[],
  areas: readonly AreaEffect[],
) {
  const clouds = areas.filter(
    (a) => a.card === "lightning" && a.team === team && a.remaining > 0,
  );
  const horizon = Math.max(0, ...clouds.map((a) => impactSteps(a.remaining)));
  const enemies = entities.filter((e) => e.team !== team && e.hp > 0);
  const towers = enemies
    .filter((e) => e.kind === "tower")
    .map((entity) => ({
      entity,
      baseline: [
        ...projectileDamagePackets(entity, projectiles, entities),
        ...areaDamagePackets(entity, areas),
      ],
    }));
  const blockers = enemies.filter(
    (e) =>
      !e.air &&
      !e.dash &&
      !(e.deploy <= 0 && e.burrow?.phase === "hidden") &&
      clouds.some(
        (a) => Math.hypot(e.x - a.x, e.y - a.y) < a.radius + e.radius,
      ),
  );
  const moving = areas.some((a) => a.card === "tornado" && a.remaining > 0);
  const contacts = new Map<Entity, Map<number, readonly DamagePacket[]>>();
  const cache = new Map<string, Map<number, readonly DamagePacket[]>>();
  let baselineStrikes: ReturnType<typeof currentLightningDamage> | undefined;
  const hitsAt = (entity: Entity, point: Point) => {
    if (!logSpellContains(team, point, entity)) return [];
    let positions = contacts.get(entity);
    if (!positions) {
      positions = new Map();
      contacts.set(entity, positions);
    }
    let hits = positions.get(point.y);
    if (!hits) {
      hits = projectileDamagePackets(
        entity,
        [logSpellProjectile(team, point)],
        entities,
      ).map((hit) => ({ ...hit, order: projectiles.length }));
      positions.set(point.y, hits);
    }
    return hits;
  };
  return (point: Point) => {
    if (moving) {
      const key = `moving:${point.x},${point.y}`;
      const known = cache.get(key);
      if (known) return known;
      const shots = [...projectiles, logSpellProjectile(team, point)];
      const strikes = currentLightningDamage(entities, areas, shots);
      const result = new Map<number, readonly DamagePacket[]>();
      for (const { entity } of towers)
        result.set(entity.id, [
          ...projectileDamagePackets(entity, shots, entities),
          ...areaDamagePackets(entity, areas),
          ...(strikes.get(entity.id) ?? []),
        ]);
      cache.set(key, result);
      return result;
    }
    const towerHits = towers.map((t) => hitsAt(t.entity, point));
    const early = blockers.flatMap((e) => {
      const hit = hitsAt(e, point)[0];
      return hit && hit.step <= horizon ? [`${e.id}:${hit.step}`] : [];
    });
    const key = `${towerHits.map((hits) => hits[0]?.step ?? 0).join(",")}/${early.join(",")}`;
    const known = cache.get(key);
    if (known) return known;
    const strikes = early.length
      ? currentLightningDamage(entities, areas, [
          ...projectiles,
          logSpellProjectile(team, point),
        ])
      : (baselineStrikes ??= currentLightningDamage(
          entities,
          areas,
          projectiles,
        ));
    const result = new Map<number, readonly DamagePacket[]>();
    towers.forEach((t, i) =>
      result.set(t.entity.id, [
        ...t.baseline,
        ...towerHits[i],
        ...(strikes.get(t.entity.id) ?? []),
      ]),
    );
    cache.set(key, result);
    return result;
  };
}
