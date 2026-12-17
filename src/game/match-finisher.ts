import { tornadoCrownDamage } from "./tornado-clock";
import { CURRENT_RULES, TORNADO_RULES } from "./match-pacing";
import { lightningDamage } from "./strike-spells";
import type { CardId } from "./cards";
import { COMBAT_STEP } from "./combat";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { towerDamageForecast, towerDamageState } from "./king-damage";
import type { DamagePacket } from "./projectile-impacts";
import { poisonRules as poison } from "./poison-clock";
import { currentLightningDamage } from "./windup-health";
import { lightningStrikeSteps } from "./lightning-strikes";
import {
  createLightningFollowup,
  hasFriendlyLightning,
  isLightningFollowup,
} from "./lightning-followup";

interface Ending {
  winner: Team | "draw";
  step: number;
}
export const MATCH_DAMAGE_HORIZON = poison.duration + poison.buffDuration;

/** Nearby match endings from released damage and the proposed spell. Troop
 * movement and future attacks are deliberately outside this forecast. */
export function createMatchFinisher(
  team: Team,
  entities: readonly Entity[],
  projectiles: readonly Projectile[],
  areas: readonly AreaEffect[],
  crowns: Readonly<Record<Team, number>>,
  remaining: number,
  overtime = true,
  hpTiebreaker = true,
  version = CURRENT_RULES,
) {
  const enemy = team === "red" ? "blue" : "red";
  // Include the final clock only when it falls within the damage horizon.
  const horizon = Math.ceil(MATCH_DAMAGE_HORIZON / COMBAT_STEP);
  const clock = Math.max(1, Math.ceil((remaining - 1e-8) / COMBAT_STEP));
  const reordersLightning = hasFriendlyLightning(team, areas);
  const followups = new Map<
    string,
    ReturnType<typeof createLightningFollowup>
  >();
  let nextId = 0;
  const lightningPackets = currentLightningDamage(entities, areas, projectiles);
  const towers = entities
    .filter((e) => e.kind === "tower" && e.hp > 0)
    .map((e) => {
      const forecast = towerDamageForecast(
        e,
        projectiles,
        areas,
        entities,
        lightningPackets,
        version,
      );
      const cache = new Map<
        readonly DamagePacket[],
        {
          id: number;
          death: number;
          finalHp: number;
        }
      >();
      const state = (packets: readonly DamagePacket[]) => {
        let result = cache.get(packets);
        if (!result) {
          result = {
            id: nextId++,
            death: towerDamageState(e, packets).deathStep,
            finalHp: towerDamageState(e, packets, clock).hp,
          };
          cache.set(packets, result);
        }
        return result;
      };
      return { entity: e, forecast, state };
    });
  type States = ReturnType<(typeof towers)[number]["state"]>[];
  const endings = new Map<string, Ending | undefined>();
  const ending = (states: States): Ending | undefined => {
    const key = states.map((s) => s.id).join(":");
    if (endings.has(key)) return endings.get(key);
    const events = new Set(
      states.map((s) => s.death).filter((s) => s <= horizon),
    );
    if (overtime && crowns.blue !== crowns.red) events.add(1);
    if (clock <= horizon) events.add(clock);
    let result: Ending | undefined;
    for (const step of [...events].sort((a, b) => a - b)) {
      const deadKing = (side: Team) =>
        towers.some(
          (t, i) =>
            t.entity.king && t.entity.team === side && states[i].death <= step,
        );
      const blueKing = deadKing("blue"),
        redKing = deadKing("red");
      if (blueKing || redKing) {
        result = {
          winner: blueKing && redKing ? "draw" : blueKing ? "red" : "blue",
          step,
        };
        break;
      }
      const score = { ...crowns };
      towers.forEach((t, i) => {
        if (!t.entity.king && states[i].death <= step)
          score[t.entity.team === "red" ? "blue" : "red"]++;
      });
      if ((overtime || step >= clock) && score.blue !== score.red) {
        result = { winner: score.blue > score.red ? "blue" : "red", step };
        break;
      }
      if (overtime && step === clock) {
        if (!hpTiebreaker) {
          result = { winner: "draw", step };
          break;
        }
        const lowest = (side: Team) =>
          Math.min(
            ...towers.flatMap((t, i) =>
              t.entity.team === side && states[i].death > step
                ? [states[i].finalHp]
                : [],
            ),
          );
        const blue = lowest("blue"),
          red = lowest("red");
        result = {
          winner:
            Math.abs(blue - red) < 0.01 ? "draw" : blue > red ? "blue" : "red",
          step,
        };
        break;
      }
    }
    endings.set(key, result);
    return result;
  };
  const baseline = ending(towers.map((t) => t.state(t.forecast.baseline)));
  // Ignore shields and pulse ordering for a cheap damage upper bound. If
  // even that cannot fell a tower, moving blockers cannot end a match before
  // a distant clock. A nearby clock can also turn on nonlethal damage.
  const canFinishWithTornado = (boosted = false) => {
    const tornadoDamage = version >= TORNADO_RULES ? tornadoCrownDamage(boosted) : 0;
    return (reordersLightning || tornadoDamage > 0) &&
    (clock <= horizon ||
      towers.some((t) => {
        if (t.entity.team === team) return false;
        const possible = areas.reduce(
          (damage, a) => {
            if (
              a.card !== "lightning" ||
              a.team !== team ||
              a.remaining <= 0 ||
              (a.struck ?? []).includes(t.entity.id) ||
              Math.hypot(a.x - t.entity.x, a.y - t.entity.y) >=
                a.radius + t.entity.radius ||
              !lightningStrikeSteps(a).length
            )
              return damage;
            return damage + lightningDamage(t.entity, a.nativeStrikes, a.mirrorBoost);
          },
          t.forecast.withoutLightning.reduce(
            (damage, p) => damage + p.damage,
            0,
          ),
        );
        return possible + tornadoDamage + 1e-8 >= t.entity.hp;
      }));
  };
  const outcomeAt = (card: CardId, point: Point, boosted = false) => {
    const keyCard = boosted ? "mirror-" + card : card;
    if (reordersLightning && isLightningFollowup(card)) {
      let forecast = followups.get(keyCard);
      if (!forecast) {
        forecast = createLightningFollowup(
          card,
          team,
          entities,
          projectiles,
          areas,
          version, boosted,
        );
        followups.set(keyCard, forecast);
      }
      const packets = forecast(point);
      return ending(
        towers.map((t) =>
          t.state(packets.get(t.entity.id) ?? t.forecast.baseline),
        ),
      );
    }
    return ending(
      towers.map((t) => t.state(t.forecast.withSpell(card, team, point, boosted))),
    );
  };
  const assess = (
    proposal: Ending | undefined,
    cost: number,
    value: number,
  ) => {
    const wins =
      proposal?.winner === team &&
      (baseline?.winner !== team || proposal.step < baseline.step);
    const draws = proposal?.winner === "draw" && baseline?.winner === enemy;
    const survives = !proposal && baseline?.winner === enemy;
    if (!wins && !draws && !survives) return;
    const step = proposal?.step ?? baseline!.step;
    return {
      score:
        (wins ? 30_000 : draws ? 20_000 : 15_000) -
        step * 16 -
        cost +
        Math.min(0.1, value * 0.001),
      matchDecisionStep: proposal?.step ?? Infinity,
    };
  };
  const damageCache = [
    new WeakMap<
      ReadonlyMap<number, readonly DamagePacket[]>,
      Ending | undefined
    >(),
    new WeakMap<
      ReadonlyMap<number, readonly DamagePacket[]>,
      Ending | undefined
    >(),
  ];
  return {
    baseline,
    canFinishWithTornado,
    tracksCrowns: overtime || clock <= horizon,
    reordersLightning,
    outcomeAt,
    evaluateDamage(
      packets: ReadonlyMap<number, readonly DamagePacket[]>,
      cost: number,
      value: number,
      replaceEnemyLightning = false,
    ) {
      const cache = damageCache[replaceEnemyLightning ? 1 : 0];
      let result = cache.get(packets);
      if (!cache.has(packets)) {
        result = ending(
          towers.map((t) => {
            const baseline =
              replaceEnemyLightning && t.entity.team !== team
                ? t.forecast.withoutLightning
                : t.forecast.baseline;
            const hits = packets.get(t.entity.id);
            return t.state(hits?.length ? [...baseline, ...hits] : baseline);
          }),
        );
        cache.set(packets, result);
      }
      return assess(result, cost, value);
    },
    evaluate(card: CardId, point: Point, cost: number, value: number, boosted = false) {
      return assess(outcomeAt(card, point, boosted), cost, value);
    },
  };
}

export type MatchFinisher = ReturnType<typeof createMatchFinisher>;
