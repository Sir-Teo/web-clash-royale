import { mirrorAmount, mirrorBoost } from "./mirror";
import { spiritHealing } from "./spirit-healing";
import { areaSpellTarget, isAreaSpell } from "./area-spell-targeting";
import {
  damageSpellTarget,
  isDamageSpell,
  type SpellTarget,
} from "./spell-targeting";
import { defensiveThreats } from "./defensive-threats";
import { buildingLureTarget } from "./building-lure";
import { collectorTarget } from "./collector-targeting";
import { isSpawnerCard, spawnerPlan } from "./spawner-targeting";
import { siegePlan, isSiegeCard } from "./siege-targeting";
import { minerTarget } from "./miner-targeting";
import { barrelTarget } from "./barrel-targeting";
import { graveyardPlan } from "./graveyard-targeting";
import { armyPlan, isArmyCard } from "./army-targeting";
import { meleeInterceptTarget } from "./melee-intercept";
import { minerInterceptTarget } from "./miner-intercept";
import { finishesKingBefore } from "./king-spell-race";
import { createKingDefense } from "./king-defense";
import { launchedKingDeadline } from "./king-damage";
import { createMatchFinisher, MATCH_DAMAGE_HORIZON } from "./match-finisher";
import { tornadoCrownDamage } from "./tornado-clock";
import { freezeDamage } from "./freeze";
import { LOG_RULES, PRODUCTION_RULES, REGULATION_SECONDS, canAfford, TORNADO_RULES } from "./match-pacing";
import { hasFriendlyLightning } from "./lightning-followup";
import { cardsForRules, type Card, type CardId } from "./cards";
import type { Battle, Point } from "./battle-core";

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (n: number, a: number, b: number) =>
  n < a ? a : n > b ? b : n;
const FALLBACK_DX = [0, -2.5, 2.5, 0, -2.5, 2.5] as const;
const FALLBACK_DY = [0, 0, 0, -2.5, -2.5, -2.5] as const;

type HandEntry = {
  id: CardId;
  slot: number;
  played: CardId;
  cost: number | null;
  c: Card;
};

const optimizedSpell = (id: CardId, version: number) => isDamageSpell(id) || isAreaSpell(id, version);

/** Run one red-team AI decision tick against a battle instance. */
export function thinkAI(battle: Battle) {
  const p = battle.players.red;
  const rawHand = p.hand;
  const handLen = rawHand.length;
  const hand: HandEntry[] = [];
  const affordable: HandEntry[] = [];
  const rulesVersion = battle.rulesVersion;
  const cards = cardsForRules(rulesVersion);
  let hasDamagingSpell = false;
  let hasFreezeOrTornado = false;
  let controlDamage = 0;
  let hasSpell = false;
  let hasNonCollectorBuilding = false;
  let hasCollector = false;
  let hasMiner = false;
  let hasSpirit = false;
  let hasBarrel = false;
  let hasSpawner = false;
  let hasSiege = false;
  let hasGraveyard = false;
  let hasArmy = false;
  for (let slot = 0; slot < handLen; slot++) {
    if (battle.drawTicksLeft("red", slot)) continue;
    const id = rawHand[slot];
    const resolved = battle.cardForPlay("red", id);
    const played = resolved ?? id;
    const c = cards[played];
    const cost = battle.cardCost("red", id);
    const entry: HandEntry = { id, slot, played, cost, c };
    hand.push(entry);
    if (isSpawnerCard(played, rulesVersion)) hasSpawner = true;
    else if (isSiegeCard(played)) hasSiege = true;
    else if (played === "graveyard") hasGraveyard = true;
    else if (isArmyCard(played)) hasArmy = true;
    if (cost !== null && canAfford(p.elixir, cost)) {
      affordable.push(entry);
      if (c.kind === "spell") {
        hasSpell = true;
        if (played === "tornado" && rulesVersion >= TORNADO_RULES)
          controlDamage = Math.max(controlDamage, tornadoCrownDamage(mirrorBoost(id, rulesVersion)));
        if (played === "freeze" && rulesVersion >= LOG_RULES)
          controlDamage = Math.max(controlDamage, freezeDamage({ kind: "tower" }, mirrorBoost(id, rulesVersion)));
        if (controlDamage || isDamageSpell(played) || played === "poison" ||
            ((played === "rage" || played === "freeze") && c.damage > 0))
          hasDamagingSpell = true;
        if (played === "freeze" || played === "tornado")
          hasFreezeOrTornado = true;
        if (played === "goblin-barrel") hasBarrel = true;
      } else if (c.kind === "building") {
        if (played === "elixir-collector") hasCollector = true;
        else hasNonCollectorBuilding = true;
      } else if (played === "heal") {
        hasSpirit = true;
      } else if (played === "miner") {
        hasMiner = true;
      }
    }
  }
  const affLen = affordable.length;
  if (affLen === 0) return;

  const entities = battle.entities;
  const projectiles = battle.projectiles;
  const areas = battle.areas;
  const kingDeadline = hasDamagingSpell
    ? launchedKingDeadline("red", entities, projectiles, areas)
    : Infinity;
  // A cheap rolling hit can be lethal but arrive after an enemy swing.
  // Compare actual ending ticks when a control spell can finish first.
  const controlFinish = controlDamage > 0 &&
    entities.some(e => e.king && e.team === "blue" && e.hp > 0 && e.hp <= controlDamage);
  const finisher =
    (hasDamagingSpell || hasFreezeOrTornado) &&
    (battle.time >= REGULATION_SECONDS ||
      battle.remaining <= MATCH_DAMAGE_HORIZON ||
      controlFinish || hasFriendlyLightning("red", areas))
      ? createMatchFinisher(
          "red",
          entities,
          projectiles,
          areas,
          { blue: battle.players.blue.crowns, red: p.crowns },
          battle.remaining,
          battle.time >= REGULATION_SECONDS,
          battle.hpTiebreaker,
          rulesVersion,
        )
      : undefined;
  const kingDefense = hasFreezeOrTornado
    ? createKingDefense(
        "red",
        entities,
        projectiles,
        areas,
        finisher?.baseline?.step,
        rulesVersion,
      )
    : undefined;

  let spellTargets: (SpellTarget | undefined)[] | undefined;
  let hasSpellTarget = false;
  let protection: SpellTarget | undefined;
  if (hasSpell) {
    spellTargets = new Array<SpellTarget | undefined>(handLen);
    for (let i = 0; i < affLen; i++) {
      const a = affordable[i];
      if (a.c.kind !== "spell") continue;
      const boosted = mirrorBoost(a.id, rulesVersion);
      const target = isDamageSpell(a.played)
        ? damageSpellTarget(
            a.played,
            "red",
            entities,
            projectiles,
            areas,
            a.cost ?? a.c.cost,
            kingDeadline,
            finisher,
            rulesVersion,
            boosted,
          )
        : areaSpellTarget(
            a.played,
            "red",
            entities,
            areas,
            projectiles,
            a.cost ?? a.c.cost,
            kingDeadline,
            finisher,
            kingDefense,
            rulesVersion,
            boosted,
          );
      spellTargets[a.slot] = target;
      if (target) {
        hasSpellTarget = true;
        if (
          (a.played === "freeze" || a.played === "tornado") &&
          target.protectsKing &&
          (!protection || target.score > protection.score)
        ) {
          protection = target;
        }
      }
    }
  }
  if (protection && spellTargets) {
    // A lethal hit can still lose the match when its flight ends too late.
    // Compare the known pending attack only when an affordable defense exists.
    const deadline = protection.kingThreatStep ?? Infinity;
    for (let i = 0; i < affLen; i++) {
      const a = affordable[i];
      const target = spellTargets[a.slot];
      if (!target) continue;
      let king: (typeof entities)[number] | undefined;
      if (target.lethalTower !== undefined) {
        const lid = target.lethalTower;
        for (let k = 0; k < entities.length; k++) {
          const e = entities[k];
          if (e.id === lid && e.king) {
            king = e;
            break;
          }
        }
      }
      if (
        target.matchDecisionStep !== undefined
          ? target.matchDecisionStep >= deadline
          : king &&
            !finishesKingBefore(
              a.played,
              "red",
              king,
              target,
              projectiles,
              areas,
              deadline,
              entities,
              rulesVersion,
            )
      )
        spellTargets[a.slot] = {
          ...target,
          score: Math.min(target.score, protection.score - 1),
        };
    }
  }

  const threats = defensiveThreats("red", entities);
  let threat = threats[0];
  let buildingLures: (Point | undefined)[] | undefined;
  for (let ti = 0; ti < threats.length; ti++) {
    const enemy = threats[ti];
    let lures: (Point | undefined)[] | undefined;
    let hasLure = false;
    if (hasNonCollectorBuilding) {
      lures = new Array<Point | undefined>(handLen);
      for (let i = 0; i < affLen; i++) {
        const a = affordable[i];
        if (a.c.kind !== "building" || a.played === "elixir-collector") continue;
        const lure = buildingLureTarget(
          a.played,
          "red",
          enemy,
          entities,
          (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
          rulesVersion,
        );
        lures[a.slot] = lure;
        if (lure) hasLure = true;
      }
    }
    if (enemy === threat) buildingLures = lures;
    // Preserve useful spell choices and pressure order. Without a spell or
    // an affordable air response, defend the next supported push instead.
    let hasCounter = hasSpellTarget || hasLure;
    if (!hasCounter) {
      for (let i = 0; i < affLen; i++) {
        const a = affordable[i];
        if (
          a.c.kind !== "spell" &&
          a.played !== "elixir-collector" &&
          !a.c.buildingsOnly &&
          (!enemy.air || a.c.hitsAir)
        ) {
          hasCounter = true;
          break;
        }
      }
    }
    if (hasCounter) {
      threat = enemy;
      buildingLures = lures;
      break;
    }
  }
  // Support an injured push approaching the bridge. The spirit needs an
  // enemy to leap at, and must start on a legal tile behind its own troops.
  let escort: Point | undefined;
  if (hasSpirit && !threat) {
    let missing = spiritHealing.amount - 1;
    for (const ally of entities) {
      if (ally.team !== "red" || ally.kind !== "troop" || ally.hp <= 0 ||
          ally.y < 9 || ally.y > 18 || ally.maxHp - ally.hp <= missing) continue;
      missing = ally.maxHp - ally.hp;
      escort = ally;
    }
  }
  if (!threat && !escort && !canAfford(p.elixir, 6) && battle.mode !== "training" && !hasSpellTarget)
    return;

  const currentPlacementPolicy = rulesVersion >= 56;
  const legalCard = (card: CardId, point: Point) =>
    battle.canPlace("red", card, point.x, point.y).ok;
  const overtime = battle.time >= REGULATION_SECONDS;
  const remaining = battle.remaining;

  const reinforcement =
    !threat && hasSpawner
      ? spawnerPlan({
          rulesVersion,
          team: "red",
          cards: hand,
          remaining,
          overtime,
          entities,
          projectiles,
          areas,
          legal: legalCard,
        })
      : undefined;
  const siege =
    !threat && currentPlacementPolicy && hasSiege
      ? siegePlan({
          rulesVersion,
          team: "red",
          cards: hand,
          remaining,
          overtime,
          entities,
          projectiles,
          areas,
          legal: legalCard,
        })
      : undefined;
  const graveyardPressure =
    !threat && currentPlacementPolicy && hasGraveyard
      ? graveyardPlan({
          rulesVersion,
          team: "red",
          cards: hand,
          remaining,
          entities,
          projectiles,
          areas,
          legal: legalCard,
        })
      : undefined;
  const army =
    !threat && currentPlacementPolicy && hasArmy
      ? armyPlan({
          team: "red",
          rulesVersion,
          cards: hand,
          remaining,
          elixir: p.elixir,
          elixirRate: battle.elixirRate,
          entities,
          projectiles,
          areas,
          legal: legalCard,
        })
      : undefined;

  let pressurePlan:
    | typeof reinforcement
    | typeof siege
    | typeof graveyardPressure
    | typeof army = reinforcement;
  if (
    siege &&
    (!pressurePlan || siege.requiredElixir < pressurePlan.requiredElixir)
  )
    pressurePlan = siege;
  if (
    graveyardPressure &&
    (!pressurePlan ||
      graveyardPressure.requiredElixir < pressurePlan.requiredElixir)
  )
    pressurePlan = graveyardPressure;
  if (
    army &&
    (!pressurePlan || army.requiredElixir < pressurePlan.requiredElixir)
  )
    pressurePlan = army;

  let collectors: (Point | undefined)[] | undefined;
  let hasCollectorTarget = false;
  if (hasCollector) {
    collectors = new Array<Point | undefined>(handLen);
    for (let i = 0; i < affLen; i++) {
      const a = affordable[i];
      if (a.played !== "elixir-collector") continue;
      const target = collectorTarget({
        rulesVersion,
        team: "red",
        elixir: p.elixir,
        cost: a.cost!,
        remaining,
        overtime,
        entities,
        projectiles,
        areas,
        legal: (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
      });
      collectors[a.slot] = target;
      if (target) hasCollectorTarget = true;
    }
  }
  let miners: (ReturnType<typeof minerTarget> | undefined)[] | undefined;
  let hasHighMinerOrBarrel = false;
  if (!threat && currentPlacementPolicy && hasMiner) {
    miners = new Array(handLen);
    for (let i = 0; i < affLen; i++) {
      const a = affordable[i];
      if (a.played !== "miner") continue;
      const target = minerTarget({
        team: "red",
        elixir: p.elixir,
        cost: a.cost!,
        remaining,
        entities,
        projectiles,
        areas,
        legal: (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
      });
      miners[a.slot] = target;
      if (target && (target.score > 4 || pressurePlan === army))
        hasHighMinerOrBarrel = true;
    }
  }
  let barrels: (ReturnType<typeof barrelTarget> | undefined)[] | undefined;
  if (!threat && currentPlacementPolicy && hasBarrel) {
    barrels = new Array(handLen);
    for (let i = 0; i < affLen; i++) {
      const a = affordable[i];
      if (a.played !== "goblin-barrel") continue;
      const target = barrelTarget({
        rulesVersion,
        boosted: mirrorBoost(a.id, rulesVersion),
        team: "red",
        elixir: p.elixir,
        cost: a.cost!,
        remaining,
        entities,
        projectiles,
        areas,
        legal: (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
      });
      barrels[a.slot] = target;
      if (target && (target.score > 4 || pressurePlan === army))
        hasHighMinerOrBarrel = true;
    }
  }
  if (
    pressurePlan &&
    !canAfford(p.elixir, pressurePlan.requiredElixir) &&
    !hasSpellTarget &&
    !hasCollectorTarget &&
    !hasHighMinerOrBarrel
  )
    return;

  let bestEntry: HandEntry | undefined;
  let bestScore = -Infinity;
  let bestTarget: SpellTarget | undefined;
  for (let i = 0; i < affLen; i++) {
    const a = affordable[i];
    const jitter = battle.random() * 2;
    let score = jitter;
    const target = spellTargets?.[a.slot];
    if (a.played === "elixir-collector")
      score = collectors?.[a.slot] ? 4 + jitter * 0.1 : -Infinity;
    else if (
      pressurePlan?.id === a.id &&
      canAfford(p.elixir, pressurePlan.requiredElixir)
    )
      score = 4 + jitter * 0.1;
    else if (!threat && currentPlacementPolicy && a.played === "miner") {
      const m = miners?.[a.slot];
      score = m ? m.score + jitter * 0.1 : -Infinity;
    } else if (
      !threat &&
      currentPlacementPolicy &&
      a.played === "goblin-barrel"
    ) {
      const b = barrels?.[a.slot];
      score = b ? b.score + jitter * 0.1 : -Infinity;
    } else if (!threat && currentPlacementPolicy && a.played === "graveyard")
      score = -Infinity;
    else if (!threat && currentPlacementPolicy && isArmyCard(a.played))
      score = -Infinity;
    else if (!threat && currentPlacementPolicy && isSiegeCard(a.played))
      score = -Infinity;
    else if (a.c.kind === "spell") {
      if (optimizedSpell(a.played, rulesVersion))
        score = target ? target.score + jitter * 0.1 : -Infinity;
      else if (threat) {
        let nearby = 0;
        const r = a.c.radius ?? 2.5;
        for (let k = 0; k < threats.length; k++)
          if (dist(threats[k], threat) < r) nearby++;
        score += nearby > 2 ? 6 : -5;
        if (threat.hp < mirrorAmount(a.c.damage, mirrorBoost(a.id, rulesVersion))) score += 2;
      } else score -= 7;
    } else if (escort && a.played === "heal") score = 3 + jitter * 0.1;
    else if (buildingLures?.[a.slot])
      // A distraction buys time, but a direct air counter is preferable.
      score = 0.5 + jitter * 0.1;
    else if (threat) {
      score += a.c.buildingsOnly ? -3 : 3;
      if (threat.air && !a.c.hitsAir) score -= 8;
      if (a.c.splash) {
        let splashHits = 0;
        for (let k = 0; k < threats.length; k++) {
          const enemy = threats[k];
          if (
            (!enemy.air || a.c.hitsAir) &&
            dist(enemy, threat) <= a.c.splash + enemy.radius
          )
            splashHits++;
        }
        if (splashHits >= 3) score += 3;
      }
      if (a.c.kind === "building") score += 2;
    } else {
      if (
        a.c.kind !== "troop" &&
        (currentPlacementPolicy || a.played !== "mortar")
      )
        score -= 7;
      if (a.c.buildingsOnly) score += 2;
    }
    if (!bestEntry || score > bestScore) {
      bestEntry = a;
      bestScore = score;
      bestTarget = target;
    }
  }
  const a = bestEntry!;
  if (bestScore < 0) return;
  const lane = threat ? threat.x : battle.random() < 0.5 ? 4 : 14;
  let x = lane + (battle.random() - 0.5) * 1.4,
    y = threat ? clamp(threat.y + 1.3, 4, 13.8) : a.c.buildingsOnly ? 3.5 : 9;
  if (a.c.kind === "spell") {
    const graveyardPoint =
      a.played === "graveyard" && pressurePlan?.id === a.id
        ? pressurePlan.point
        : undefined;
    let fallbackTower: (typeof entities)[number] | undefined;
    if (!graveyardPoint && !barrels?.[a.slot] && !bestTarget && !optimizedSpell(a.played, rulesVersion) && !threat) {
      for (let k = 0; k < entities.length; k++) {
        const e = entities[k];
        if (e.team === "blue" && e.kind === "tower" && !e.king && e.hp > 0) {
          fallbackTower = e;
          break;
        }
      }
    }
    const target =
      graveyardPoint ??
      barrels?.[a.slot]?.point ??
      bestTarget ??
      (!optimizedSpell(a.played, rulesVersion) ? (threat ?? fallbackTower) : undefined);
    if (!target) return;
    x = target.x;
    y = target.y;
  }
  const pressurePoint =
    a.c.kind === "building" && pressurePlan?.id === a.id
      ? pressurePlan.point
      : undefined;
  if (a.c.kind === "building") {
    const lure = buildingLures?.[a.slot];
    const economy = collectors?.[a.slot];
    // A defensive hut on the center tile can sleep through a flank attack.
    // Keep the normal lure when available, otherwise cover the attacking lane.
    const guard = threat && a.played === "goblin-hut" && rulesVersion >= PRODUCTION_RULES;
    x =
      economy?.x ??
      pressurePoint?.x ??
      lure?.x ??
      (guard ? clamp(threat.x, 3, 15) : a.played === "mortar" ? lane : 9);
    y =
      economy?.y ??
      pressurePoint?.y ??
      lure?.y ??
      (guard ? clamp(threat.y - 2, 6, 12) : a.played === "mortar" ? 14 : 10);
  }
  if (escort && a.played === "heal" && a.c.kind === "troop") {
    x = escort.x;
    y = Math.min(14, escort.y - 1.5);
  }
  const tunnel = miners?.[a.slot];
  if (tunnel) {
    x = tunnel.point.x;
    y = tunnel.point.y;
  }
  const armyPoint =
    a.c.kind === "troop" && pressurePlan?.id === a.id
      ? pressurePlan.point
      : undefined;
  if (armyPoint) {
    x = armyPoint.x;
    y = armyPoint.y;
  }
  const intercept =
    threat && a.c.kind === "troop"
      ? a.played === "miner" && currentPlacementPolicy
        ? minerInterceptTarget(
            "red",
            threat,
            entities,
            (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
            areas,
            rulesVersion,
          )
        : meleeInterceptTarget(
            a.played,
            "red",
            threat,
            entities,
            (point) => battle.canPlace("red", a.played, point.x, point.y).ok,
            areas,
            0,
            rulesVersion,
          )
      : undefined;
  if (intercept) {
    x = intercept.x;
    y = intercept.y;
  }
  if (
    a.c.kind !== "spell" &&
    !intercept &&
    !pressurePoint &&
    !tunnel &&
    !armyPoint
  ) {
    // A building can still occupy the preferred tile when the deck cycles.
    // Try nearby legal tiles instead of wasting every subsequent decision.
    let found = false;
    for (let k = 0; k < 6; k++) {
      const cx = clamp(x + FALLBACK_DX[k], 0.5, 17.5);
      const cy = clamp(y + FALLBACK_DY[k], 0.8, 14.2);
      if (battle.canPlace("red", a.played, cx, cy).ok) {
        x = cx;
        y = cy;
        found = true;
        break;
      }
    }
    if (!found) return;
  }
  battle.play("red", a.slot, x, y);
}
