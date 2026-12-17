import { lightningDamage, lightningRules } from "./strike-spells";
import { COMBAT_STEP } from "./combat";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { CURRENT_RULES, STRIKE_RULES } from "./match-pacing";
import { damagePacketOrder, type DamagePacket } from "./projectile-impacts";
import { healthPackets, type HealthPacket } from "./status-health";

const lightning = lightningRules(CURRENT_RULES);
const archived = lightningRules(STRIKE_RULES - 1);
const eligible = (e: Entity, team: Team, struck: readonly number[]) =>
  e.hp > 0 &&
  e.team !== team &&
  !(e.deploy <= 0 && e.burrow?.phase === "hidden") &&
  !struck.includes(e.id);
const order = (a: Entity, b: Entity) => b.hp - a.hp || a.id - b.id;
const contains = (point: Point, e: Point, radius: number, bodyRadius: number) => {
  const reach = radius + bodyRadius;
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
      !contains(point, e, radius, e.radius)
    )
      continue;
    best = e;
  }
  return best;
}

export function lightningStrikeSteps(area: AreaEffect) {
  // Current strikes fire on the tick reaching the deadline, including
  // expiration. Older matches sample the clock at the start of each tick.
  const interval = area.nativeStrikes ? lightning.strikeInterval : archived.strikeInterval;
  const age = area.duration - area.remaining;
  const last = Math.ceil((area.remaining - 1e-8) / COMBAT_STEP);
  const steps: number[] = [];
  for (let at = area.hitAt ?? interval; at <= area.duration + 1e-8; at += interval) {
    const due = Math.ceil((at - age - 1e-8) / COMBAT_STEP) + (area.nativeStrikes ? 0 : 1);
    const step = Math.max(due, (steps.at(-1) ?? 0) + 1);
    if (step > last) break;
    steps.push(step);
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
  let horizon = lightning.duration;
  for (const area of areas)
    if (area.card === "lightning" && area.remaining > horizon) horizon = area.remaining;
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
  const slots: { area: AreaEffect; index: number; step: number }[] = [];
  for (const { area, index } of live) {
    for (const step of lightningStrikeSteps(area)) {
      if (step > throughStep) break;
      slots.push({ area, index, step });
    }
  }
  if (!slots.length) return result;
  if (live.length > 1) slots.sort((a, b) => a.step - b.step || a.index - b.index);
  const states = entities
    .filter((e) =>
      slots.some(
        ({ area, step, index }) =>
          eligible(e, area.team, area.struck ?? []) &&
          contains(
            area,
            positionAt ? positionAt(e, step, index) : e,
            area.radius,
            e.radius,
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
    const damage = target.dash || hidden(target) ? 0 : lightningDamage(target, slot.area.nativeStrikes, slot.area.mirrorBoost);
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
  version = CURRENT_RULES,
  boosted = false,
) {
  const rules = lightningRules(version);
  const template: AreaEffect = area ?? {
    id: -1,
    card: "lightning",
    team,
    x: 0,
    y: 0,
    radius: rules.radius,
    duration: rules.duration,
    remaining: rules.duration,
    ...(version >= STRIKE_RULES ? { nativeStrikes: true as const } : {}),
    ...(boosted && { mirrorBoost: true as const }),
    hitAt: rules.strikeInterval,
    struck: [],
  };
  const current = areas.filter(
    (a) => a.card === "lightning" && a.team === team && a.remaining > 0,
  );
  let index = area ? current.findIndex((a) => a.id === area.id) : -1;
  if (index < 0) index = current.length;
  const ordered = projectHealth ? [] : entities
    .filter((e) => eligible(e, team, template.struck ?? []))
    .sort(order);
  const single = current.length === 0 || (current.length === 1 && index === 0);
  const steps = !projectHealth && single ? lightningStrikeSteps(template) : undefined;
  const eventsFor = healthContext(entities, projectiles, areas);
  const enemyIds = projectHealth
    ? new Set(entities.filter((e) => e.team !== team).map((e) => e.id))
    : undefined;
  const cache = new Map<string, Projection>();
  const project = (point: Point, radius = template.radius): Projection => {
    // A static plan depends only on the ordered contacts. Moving plans
    // use exact aim coordinates, so there is no need to enumerate them.
    let key = "";
    const members: Entity[] = [];
    if (projectHealth) key = `${point.x},${point.y},${radius}`;
    else for (const e of ordered) {
      if (!contains(point, e, radius, e.radius)) continue;
      key += "," + e.id;
      members.push(e);
    }
    const known = cache.get(key);
    if (known) return known;
    if (steps && members.every((e) => eventsFor(e).length === 0)) {
      const result: Projection = { strikes: [], packets: new Map() };
      for (let i = 0; i < steps.length && i < members.length; i++) {
        const entity = members[i];
        append(result, {
          entity, step: steps[i], hp: entity.hp, shield: entity.shield ?? 0,
          area: index,
          damage: entity.dash ? 0 : lightningDamage(entity, template.nativeStrikes, template.mirrorBoost),
        });
      }
      cache.set(key, result);
      return result;
    }
    const proposed = { ...template, x: point.x, y: point.y, radius };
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
    } else {
      const combined = current.slice();
      combined[index] = proposed;
      result = projectAreas(entities, combined, eventsFor);
    }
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
