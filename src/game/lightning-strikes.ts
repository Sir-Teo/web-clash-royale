import { projectileCrownDamage } from "./crown-damage";
import { COMBAT_STEP } from "./combat";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import lightning from "./lightning-data.json" with { type: "json" };
import { CARD_MAP } from "./cards";
import { damagePacketOrder, type DamagePacket } from "./projectile-impacts";
import { healthPackets, type HealthPacket } from "./status-health";

const eligible = (e: Entity, team: Team, struck: readonly number[]) =>
  e.hp > 0 &&
  e.team !== team &&
  !(e.deploy <= 0 && e.burrow?.phase === "hidden") &&
  !struck.includes(e.id);
const order = (a: Entity, b: Entity) => b.hp - a.hp || a.id - b.id;
const contains = (point: Point, e: Entity, radius: number) => {
  const reach = radius + e.radius;
  const dx = e.x - point.x;
  if (dx >= reach || dx <= -reach) return false;
  const dy = e.y - point.y;
  if (dy >= reach || dy <= -reach) return false;
  const d2 = dx * dx + dy * dy;
  const r2 = reach * reach;
  if (d2 < r2 * (1 - 1e-12)) return true;
  if (d2 > r2 * (1 + 1e-12)) return false;
  return Math.hypot(dx, dy) < reach;
};

/** Exact live-pulse eligibility, current-health priority and ID tie break. */
export function selectLightningTarget(
  team: Team,
  point: Point,
  radius: number,
  entities: readonly Entity[],
  struck: readonly number[],
) {
  let best: Entity | undefined;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (
      e.hp <= 0 ||
      e.team === team ||
      (e.deploy <= 0 && e.burrow?.phase === "hidden") ||
      (best && (e.hp < best.hp || (e.hp === best.hp && e.id > best.id))) ||
      struck.includes(e.id) ||
      !contains(point, e, radius)
    )
      continue;
    best = e;
  }
  return best;
}

export function lightningStrikeSteps(area: AreaEffect) {
  let remaining = area.remaining;
  let next = area.hitAt ?? lightning.strikeInterval;
  const steps: number[] = [];
  for (let step = 1; remaining > 1e-8; step++) {
    if (area.duration - remaining + 1e-8 >= next) {
      steps.push(step);
      next += lightning.strikeInterval;
    }
    remaining = Math.max(0, remaining - COMBAT_STEP);
  }
  return steps;
}

interface ProjectedStrike {
  entity: Entity;
  step: number;
  hp: number;
  shield: number;
  area: number;
  damage: number;
}
interface Projection {
  strikes: ProjectedStrike[];
  packets: Map<number, DamagePacket[]>;
}
const damageFor = (e: Entity) =>
  projectileCrownDamage(
    "lightning",
    e,
    CARD_MAP.lightning.damage,
    lightning.crownTowerDamageFraction,
  );
const hidden = (e: Entity) => e.deploy <= 0 && e.burrow?.phase === "hidden";
function apply(body: Entity, packet: HealthPacket) {
  if (body.hp <= 0) return;
  if (packet.healing) body.hp = Math.min(body.maxHp, body.hp + packet.damage);
  else if (packet.bypassShield) body.hp = Math.max(0, body.hp - packet.damage);
  else if ((!body.dash || packet.bypassDash) && (!hidden(body) || packet.bypassHidden)) {
    if ((body.shield ?? 0) > 0)
      body.shield = Math.max(0, body.shield! - packet.damage);
    else body.hp = Math.max(0, body.hp - packet.damage);
  }
}
function append(result: Projection, strike: ProjectedStrike) {
  result.strikes.push(strike);
  const hits = result.packets.get(strike.entity.id) ?? [];
  hits.push({
    step: strike.step,
    damage: strike.damage,
    phase: -1,
    born: 0,
    order: strike.area,
  });
  result.packets.set(strike.entity.id, hits);
}
function healthContext(
  entities: readonly Entity[],
  projectiles: readonly Projectile[],
  areas: readonly AreaEffect[],
) {
  const horizon = Math.max(
    lightning.duration,
    ...areas.filter((a) => a.card === "lightning").map((a) => a.remaining),
  );
  const cache = new Map<Entity, HealthPacket[]>();
  return (body: Entity) => {
    let events = cache.get(body);
    if (!events) {
      events = healthPackets(body, projectiles, areas, entities, horizon);
      cache.set(body, events);
    }
    return events;
  };
}
function hasActiveLightning(areas: readonly AreaEffect[]): boolean {
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i];
    if (a.card === "lightning" && a.remaining > 0) return true;
  }
  return false;
}
function projectAreas(
  entities: readonly Entity[],
  areas: readonly AreaEffect[],
  eventsFor: (body: Entity) => readonly HealthPacket[],
  positionAt?: (body: Entity, step: number, area: number) => Point,
  throughStep = Infinity,
): Projection {
  const result: Projection = { strikes: [], packets: new Map() };
  const live: { area: AreaEffect; index: number }[] = [];
  for (let index = 0; index < areas.length; index++) {
    const area = areas[index];
    if (area.card === "lightning" && area.remaining > 0)
      live.push({ area, index });
  }
  if (!live.length) return result;
  const slots = live
    .flatMap(({ area, index }) =>
      lightningStrikeSteps(area).map((step) => ({ step, index, area })),
    )
    .filter((slot) => slot.step <= throughStep)
    .sort((a, b) => a.step - b.step || a.index - b.index);
  const states = entities
    .filter((e) =>
      slots.some(
        ({ area, step, index }) =>
          eligible(e, area.team, area.struck ?? []) &&
          contains(
            area,
            positionAt ? { ...e, ...positionAt(e, step, index) } : e,
            area.radius,
          ),
      ),
    )
    .map((entity) => ({
      entity,
      body: { ...entity },
      cursor: 0,
      events: eventsFor(entity),
    }));
  const bodies = states.map((s) => s.body);
  const byId = new Map(states.map((s) => [s.body.id, s]));
  const struck = new Map(
    live.map(({ area, index }) => [index, [...(area.struck ?? [])]]),
  );
  for (const slot of slots) {
    for (const state of states) {
      while (
        state.cursor < state.events.length &&
        (state.events[state.cursor].step < slot.step ||
          (state.events[state.cursor].step === slot.step &&
            state.events[state.cursor].phase === -1 &&
            state.events[state.cursor].order < slot.index))
      )
        apply(state.body, state.events[state.cursor++]);
      if (positionAt)
        Object.assign(
          state.body,
          positionAt(state.entity, slot.step, slot.index),
        );
    }
    const history = struck.get(slot.index)!;
    const target = selectLightningTarget(
      slot.area.team,
      slot.area,
      slot.area.radius,
      bodies,
      history,
    );
    if (!target) continue;
    history.push(target.id);
    const state = byId.get(target.id)!;
    const damage = target.dash || hidden(target) ? 0 : damageFor(target);
    append(result, {
      entity: state.entity,
      step: slot.step,
      hp: target.hp,
      shield: target.shield ?? 0,
      area: slot.index,
      damage,
    });
    apply(target, {
      step: slot.step,
      damage,
      phase: -1,
      born: 0,
      order: slot.index,
    });
  }
  return result;
}

/** Caller-supplied health and area-phase positions share the live selector.
 * Same-frame area damage follows array order; status/combat/shot events wait
 * until all Lightning pulses on that frame have selected their targets. */
export function projectLightningDamage(
  entities: readonly Entity[],
  areas: readonly AreaEffect[],
  eventsFor: (body: Entity) => readonly HealthPacket[],
  positionAt: (body: Entity, step: number, area: number) => Point,
  throughStep = Infinity,
) {
  return projectAreas(entities, areas, eventsFor, positionAt, throughStep);
}

/** Shared Lightning plan. The default holds positions fixed; a supplied
 * health projector follows current pulls through the full area sequence. */
export function createLightningPlan(
  team: Team,
  entities: readonly Entity[],
  area?: AreaEffect,
  projectiles: readonly Projectile[] = [],
  areas: readonly AreaEffect[] = [],
  projectHealth?: (clouds: readonly AreaEffect[]) => Projection,
) {
  const template: AreaEffect = area ?? {
    id: -1,
    card: "lightning",
    team,
    x: 0,
    y: 0,
    radius: lightning.radius,
    duration: lightning.duration,
    remaining: lightning.duration,
    hitAt: lightning.strikeInterval,
    struck: [],
  };
  const current = areas.filter(
    (a) => a.card === "lightning" && a.team === team && a.remaining > 0,
  );
  let index = area ? current.findIndex((a) => a.id === area.id) : -1;
  if (index < 0) index = current.length;
  const ordered = entities
    .filter((e) => eligible(e, team, template.struck ?? []))
    .sort(order);
  const eventsFor = healthContext(entities, projectiles, areas);
  const enemyIds = projectHealth
    ? new Set(entities.filter((e) => e.team !== team).map((e) => e.id))
    : undefined;
  const cache = new Map<string, Projection>();
  const project = (point: Point, radius = template.radius): Projection => {
    const members = ordered.filter((e) => contains(point, e, radius));
    const key = projectHealth
      ? `${point.x},${point.y},${radius}`
      : members.map((e) => e.id).join(",");
    const known = cache.get(key);
    if (known) return known;
    const proposed = { ...template, x: point.x, y: point.y, radius };
    const combined = [...current];
    combined[index] = proposed;
    let result: Projection;
    let selectedIndex = index;
    if (projectHealth) {
      const clouds = [...areas];
      selectedIndex = area ? clouds.findIndex((a) => a.id === area.id) : -1;
      if (selectedIndex < 0) selectedIndex = clouds.length;
      clouds[selectedIndex] = proposed;
      const full = projectHealth(clouds);
      result = {
        strikes: full.strikes,
        packets: new Map([...full.packets].filter(([id]) => enemyIds!.has(id))),
      };
    } else if (
      combined.length === 1 &&
      members.every((e) => eventsFor(e).length === 0)
    ) {
      result = { strikes: [], packets: new Map() };
      const steps = lightningStrikeSteps(proposed);
      members.slice(0, steps.length).forEach((entity, i) =>
        append(result, {
          entity,
          step: steps[i],
          hp: entity.hp,
          shield: entity.shield ?? 0,
          area: index,
          damage: entity.dash ? 0 : damageFor(entity),
        }),
      );
    } else result = projectAreas(entities, combined, eventsFor);
    const selection = {
      ...result,
      strikes: result.strikes.filter((hit) => hit.area === selectedIndex),
    };
    cache.set(key, selection);
    return selection;
  };
  return Object.assign(
    (point: Point, radius = template.radius) => project(point, radius).strikes,
    { project },
  );
}

/** Reuse released health timelines while testing counterfactual pending hits.
 * Additional packets affect selection only before a pulse, never on its frame.
 * They are inputs to ranking, not part of the returned Lightning damage. */
export function createLightningDamageForecast(
  entities: readonly Entity[],
  areas: readonly AreaEffect[],
  projectiles: readonly Projectile[] = [],
) {
  if (!hasActiveLightning(areas)) {
    return (
      _additional: ReadonlyMap<number, readonly HealthPacket[]> = new Map(),
    ) => new Map<number, DamagePacket[]>();
  }
  const eventsFor = healthContext(entities, projectiles, areas);
  return (
    additional: ReadonlyMap<number, readonly HealthPacket[]> = new Map(),
  ) =>
    projectAreas(entities, areas, (body) => {
      const extra = additional.get(body.id);
      return extra?.length
        ? [...eventsFor(body), ...extra].sort(damagePacketOrder)
        : eventsFor(body);
    }).packets;
}

/** Prepare each area's selection once for a whole-board decision. */
export function lightningDamageMap(
  entities: readonly Entity[],
  areas: readonly AreaEffect[],
  projectiles: readonly Projectile[] = [],
  additional: ReadonlyMap<number, readonly HealthPacket[]> = new Map(),
) {
  if (!hasActiveLightning(areas)) return new Map<number, DamagePacket[]>();
  return createLightningDamageForecast(
    entities,
    areas,
    projectiles,
  )(additional);
}
