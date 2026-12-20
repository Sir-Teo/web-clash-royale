import extra from "./apk-extra-profiles.json" with { type: "json" };
import { rulesTable } from "./rules-table";
import body from "./apk-body-settings.json" with { type: "json" };
import defense from "./apk-defense-settings.json" with { type: "json" };
import special from "./apk-special-settings.json" with { type: "json" };
import death from "./apk-death-settings.json" with { type: "json" };
import melee from "./apk-charge-settings.json" with { type: "json" };
import squad from "./apk-musketeers-settings.json" with { type: "json" };
import mobileFurnace from "./apk-furnace-settings.json" with { type: "json" };
import spirit from "./apk-spirit-settings.json" with { type: "json" };
import apk from "./apk-card-settings.json" with { type: "json" };
import { CURRENT_RULES, BODY_RULES, STAGGER_RULES, CLONE_RULES, DEFENSE_RULES, FURNACE_RULES, SQUAD_RULES, CHARGE_RULES, DEATH_RULES } from "./match-pacing";
import { groupFormation } from "./group-formation";
import clone from "./apk-clone-settings.json" with { type: "json" };
import archivedClone from "./clone-data.json" with { type: "json" };
import { displacedY, clampDeploymentY, type DeploymentYBounds } from "./placement-bounds";
import { armyFormation } from "./army-formation";
import { cardsForRules } from "./cards";
import type { CardId } from "./cards";
import type { Entity, Point, Team } from "./engine";
import goblinGang from "./goblin-gang-data.json" with { type: "json" };
import bats from "./bats-data.json" with { type: "json" };
import eliteBarbarians from "./elite-barbarians-data.json" with { type: "json" };
import fireSpirits from "./fire-spirits-data.json" with { type: "json" };
import guards from "./guards-data.json" with { type: "json" };

import collisionRadii from "./archived-collision-radii.json" with { type: "json" };
import iceSpirit from "./ice-spirit-data.json" with { type: "json" };
import golem from "./golem-data.json" with { type: "json" };
import mortar from "./mortar-data.json" with { type: "json" };
import xBow from "./x-bow-data.json" with { type: "json" };
import elixirCollector from "./elixir-collector-data.json" with { type: "json" };
import deploymentVisual from "./deployment-visual-data.json" with { type: "json" };
import { nativeCardFormation, nativeFormationOffset } from "./native-formation";

// Historical default; cards with archived delays keep their own timing.
export const DEPLOY_TIME = 1;
export const cloneForRules = (version: number) => version >= CLONE_RULES ? clone : archivedClone;
const cloneAdvance = (team: Team) => team === "blue" ? -clone.split : clone.split;
export const cloneParentY = (entity: Entity, version = CURRENT_RULES) =>
  displacedY(entity, entity.x, entity.y + cloneAdvance(entity.team), version);

/** Read the pre-split position for both simulation and AI forecasts. */
export function clonePosition(entity: Entity, center: Point, version: number): Point {
  const { team } = entity;
  if (version >= CLONE_RULES)
    return { x: entity.x, y: displacedY(entity, entity.x, entity.y - cloneAdvance(team), version) };
  return {
    x: Math.max(
      0.5,
      Math.min(17.5, entity.x + (entity.x < center.x ? -0.25 : 0.25)),
    ),
    y: Math.max(
      0.7,
      Math.min(31.3, entity.y + (team === "blue" ? -0.65 : 0.65)),
    ),
  };
}
export const cloneShield = (shield: number | undefined) => (shield ?? 0) > 0 ? 1 : 0;
const liveDeploy: Partial<Record<CardId, number>> = { ...defense.deploy, ...body.deploy };
const radii = rulesTable<string, number>({ ...collisionRadii.cards, heal: spirit.radius });
for (const [id, profile] of Object.entries(extra.bodies)) {
  radii.set(1, id, profile.radius);
  liveDeploy[id as CardId] = profile.deploy;
}
radii.set(FURNACE_RULES, "furnace", mobileFurnace.radius);
radii.set(SQUAD_RULES, "three-musketeers", squad.radius);
function applyRadii(version: number, values: Record<string, number>) {
  for (const id in values) radii.set(version, id, values[id]);
}
applyRadii(CHARGE_RULES, melee.radii);
applyRadii(DEATH_RULES, death.radii);
applyRadii(DEATH_RULES, special.radii);
const radiiByVersion = radii.lookup();
export const deploymentRadius = (id: CardId, version = CURRENT_RULES) =>
  radiiByVersion(version)[id];
export const mortarMinimum = (version = CURRENT_RULES) =>
  version >= DEFENSE_RULES ? defense.minimumRange : mortar.minimumRange;
/** Replays through rules 72 used single Musketeer bodies for the squad. */
export const deployedBody = (id: CardId, version: number) =>
  id === "minion-horde" ? "minions" :
  id === "three-musketeers" && version < SQUAD_RULES ? "musketeer" : id;

export function deploymentBody(id: CardId, index: number, version: number, cost?: number | null): CardId {
  if (id === "goblin-gang") return goblinGangCharacter(index, version);
  if (id === "rascals" && index > 0) return "rascal-girl";
  if (id === "goblinstein" && index > 0) return "goblinstein-doctor";
  if (id === "spirit-empress" && cost === 3) return "merge-maiden-normal";
  return deployedBody(id, version);
}

/** Native mixed groups select the child before collision/edge adjustment. */
export function goblinGangCharacter(index: number, rulesVersion = 22): "goblins" | "spear-goblins" {
  const secondary = rulesVersion >= 22
    ? goblinGang.formation.secondaryIndices.includes(index)
    : index >= 3;
  return secondary ? "spear-goblins" : "goblins";
}
const summonOffsets: Partial<Record<CardId, readonly number[]>> = {};
for (const id of Object.keys(apk.summonDelayMs) as (keyof typeof apk.summonDelayMs)[]) {
  const count = apk.cards[id].count;
  summonOffsets[id] = Array.from({ length: count }, (_, index) => {
    // The mixed ring starts at the last formation slot in the native trace.
    const ordinal = id === "goblin-gang" ? (index + 1) % count : index;
    return ordinal * apk.summonDelayMs[id] / 1000;
  });
}

/** Presentation offset only: does not extend combat deployment. */
export function deploymentVisualDelay(id: CardId, index: number, count: number, rulesVersion = CURRENT_RULES) {
  if (!Number.isInteger(index) || !Number.isInteger(count) ||
      count < 1 || index < 0 || index >= count) return 0;
  if (rulesVersion >= STAGGER_RULES) {
    const offsets = summonOffsets[id];
    if (offsets) return offsets.length === count ? offsets[index] : 0;
  }
  const mixed = rulesVersion >= 22
    ? (deploymentVisual.mixed as Record<string, { delaysMs: number[] }>)[id]
    : undefined;
  if (mixed) return count === mixed.delaysMs.length ? mixed.delaysMs[index] / 1000 : 0;
  const row = (deploymentVisual.cards as Record<string, {
    delayMs: number; deployMs: number;
  }>)[id];
  if (!row) return 0;
  return (Math.trunc(row.delayMs * index / count) % row.deployMs) / 1000;
}
export function deploymentTime(id: CardId, rulesVersion = CURRENT_RULES): number {
  if (rulesVersion >= BODY_RULES) return liveDeploy[id] ?? DEPLOY_TIME;
  // DeployDelay is a visual group offset in the native client. Earlier browser
  // rules added it to combat readiness; retain that behavior only for replays.
  if (rulesVersion < 18) {
    if (id === "bats") return DEPLOY_TIME + bats.deployDelay;
    if (id === "elite-barbarians") return DEPLOY_TIME + eliteBarbarians.deployDelay;
    if (id === "guards") return guards.sourceDeployTime + guards.deployDelay;
    if (id === "ice-spirit") return DEPLOY_TIME + iceSpirit.deployDelay;
    if (id === "fire-spirits") return DEPLOY_TIME + fireSpirits.deployDelay;
  }
  if (id === "guards") return guards.sourceDeployTime;
  if (id === "golem") return golem.golem.sourceDeployTime;
  if (rulesVersion >= DEFENSE_RULES && id in defense.deploy)
    return defense.deploy[id as keyof typeof defense.deploy];
  if (id === "mortar") return mortar.deployTime;
  if (id === "x-bow") return xBow.deployTime;
  if (id === "elixir-collector") return elixirCollector.deployTime;
  return DEPLOY_TIME;
}

export function deploymentPositions(
  id: CardId,
  point: Point,
  team: Team = "blue",
  countOverride?: number,
  rulesVersion = CURRENT_RULES,
  armyViewMirrored?: true,
  yBounds?: DeploymentYBounds,
): Point[] {
  const positions = deploymentLayout(id, point, team, countOverride, rulesVersion, armyViewMirrored);
  // Layouts return fresh points. Clamp once here for preview, simulation and AI.
  const bounds = rulesVersion >= 36 ? yBounds : undefined;
  for (const position of positions) {
    position.x = Math.max(0.6, Math.min(17.4, position.x));
    position.y = Math.max(0.8, Math.min(31.2, clampDeploymentY(position.y, bounds)));
  }
  return positions;
}

function deploymentLayout(
  id: CardId,
  point: Point,
  team: Team,
  countOverride: number | undefined,
  rulesVersion: number,
  armyViewMirrored?: true,
): Point[] {
  const size = cardsForRules(rulesVersion)[id].count;
  const count = countOverride ?? size;
  if (id === "skeleton-army" && rulesVersion >= 34 && count === size)
    return armyFormation(point, team, armyViewMirrored);
  if (rulesVersion >= 35) {
    const physical = groupFormation(id, point, team, armyViewMirrored, rulesVersion);
    if (physical?.length === count) return physical;
  }
  const formation = rulesVersion >= 22 && id === "goblin-gang"
    ? goblinGang.formation
    : rulesVersion >= 19 ? nativeCardFormation(id) : undefined;
  if (formation && count >= 2 && count <= 6) {
    // The two-lane browser arena retains its existing continuous tap position
    // and edge clamps. Native grid/lane lookup and spawn collision adjustment
    // remain separate from the verified integer offset math.
    // Orient the recovered offsets in the player's view, then rotate red into
    // the browser's canonical board so its placement preview stays aligned.
    const ownX = team === "blue" ? point.x : 18 - point.x;
    const rotation = team === "blue" ? 1 : -1;
    return Array.from({ length: count }, (_, index) => {
      const offset = nativeFormationOffset(index, count, formation.radius,
        formation.angleShift, false, ownX > 9 ? 1 : 0);
      return {
        x: point.x + rotation * offset.x / 1000,
        y: point.y + rotation * offset.y / 1000,
      };
    });
  }
  if (id === "barbarians") {
    const forward = team === "blue" ? -1 : 1;
    return Array.from({ length: 4 }, (_, i) => ({
      x: point.x + (i % 2 === 0 ? -0.55 : 0.55),
      y: point.y + (i < 2 ? forward : -forward) * 0.48,
    }));
  }
  if (id === "elite-barbarians") {
    return [-1, 1].map((side) => ({
      x: point.x + side * eliteBarbarians.summonRadius,
      y: point.y,
    }));
  }
  if (id === "fire-spirits") {
    const forward = team === "blue" ? -1 : 1;
    return [
      { x: -0.55, y: -forward * 0.25 },
      { x: 0, y: forward * fireSpirits.sourceSpawnRadius },
      { x: 0.55, y: -forward * 0.25 },
    ].map((offset) => ({
      x: point.x + offset.x,
      y: point.y + offset.y,
    }));
  }
  if (id === "guards") {
    const forward = team === "blue" ? -1 : 1;
    return [
      { x: -guards.summonRadius, y: 0 },
      { x: guards.summonRadius, y: 0 },
      { x: 0, y: forward * guards.summonRadius },
    ].map((offset) => ({
      x: point.x + offset.x,
      y: point.y + offset.y,
    }));
  }
  if (id === "goblin-gang") {
    const forward = team === "blue" ? -1 : 1;
    const width = Math.sqrt(goblinGang.radius ** 2 - 0.35 ** 2);
    return Array.from({ length: goblinGang.count }, (_, i) => ({
      x: point.x + ((i % 3) - 1) * width,
      y: point.y + (i < 3 ? forward : -forward) * 0.35,
    }));
  }
  if (id === "royal-recruits") {
    const left = Math.max(1, Math.min(3, point.x - 7.5));
    return Array.from({ length: 6 }, (_, i) => ({ x: left + i * 2.8, y: point.y }));
  }
  if (id === "rascals" || id === "goblinstein") {
    const forward = team === "blue" ? -1 : 1;
    return Array.from({ length: count }, (_, i) => ({
      x: point.x + (i && count === 3 ? (i === 1 ? -0.8 : 0.8) : 0),
      y: point.y + (i ? -forward : forward) * 0.8,
    }));
  }
  const swarm = id === "bats";
  if (!swarm && count === 1) return [{ x: point.x, y: point.y }];
  return Array.from({ length: swarm ? bats.count : count }, (_, i) => {
    const angle = i * 2.39996,
      spread = swarm ? Math.sqrt(i / (bats.count - 1)) * bats.summonRadius : Math.sqrt(i) * 0.43;
    return {
      x: point.x + Math.cos(angle) * spread,
      y: point.y + Math.sin(angle) * spread,
    };
  });
}
