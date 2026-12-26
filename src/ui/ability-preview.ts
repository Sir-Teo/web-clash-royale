import { breakfastCap, breakfastStages } from "../game/breakfast";
import { levelAmount } from "../game/battle-levels";
import type { CardId } from "../game/cards";
import {
  championHits,
  championStats,
  isChampion,
  skeletonCount,
  type Champion,
} from "../game/champions";
import effects from "../game/apk-card-effects.json" with { type: "json" };
import settings from "../game/apk-interactions.json" with { type: "json" };
import { heroes, isHero } from "../game/heroes";
import { CHAMPION_LEVEL_RULES } from "../game/match-pacing";
import type { CardForm } from "./upgrade-stats";

const seconds = (ms: number) => ms / 1000 + " s";

function championNote(id: Champion) {
  switch (id) {
    case "archer-queen":
      return `Cloaks for ${seconds(effects.queen.BuffTime)} and fires at ${effects.queen.HitSpeedMultiplier / 100}× speed.`;
    case "barbarian-king":
      return `Pulls enemy troops within ${championStats.grabRadius} tiles, including flying troops.`;
    case "boss-bandit":
      return `Moves back ${Math.abs(settings.warpY) / 1000} tiles ${seconds(settings.warp)} after triggering. The second use unlocks ${championStats.cooldown} s after the first tap.`;
    case "goblinstein":
      return `The Doctor must be in play. The link lasts ${championStats.linkSeconds} s and hits every ${championStats.linkInterval} s.`;
    case "golden-knight":
      return `Waits for a ground target within ${settings.golden.range / 1000} tiles. Chains up to ${settings.golden.DashCount} dashes and stops at a building.`;
    case "little-prince":
      return `The Guardian arrives ${seconds(settings.guardianDelay)} after triggering and pushes ground troops back ${settings.guardPush / 1000} tiles.`;
    case "mighty-miner":
      return `The bomb explodes ${seconds(settings.miner.deploy)} after triggering. Switching lanes resets the drill.`;
    case "monk":
      return `Protection lasts ${seconds(settings.protection)}. Reflects projectiles within ${settings.monkRadius / 1000} tiles.`;
    case "skeleton-king":
      return `Summons ${skeletonCount()} Skeletons plus one per soul, up to ${skeletonCount(championStats.soulLimit)}. The first appears ${seconds(settings.skeletonDelay)} after triggering, then one every ${seconds(settings.skeletonInterval)}.`;
  }
}

function breakfastTable(level: number) {
  const stages = breakfastStages(level);
  return `<table class="breakfast-stages">
    <caption>Breakfast Boost · Lv. ${level}</caption>
    <thead><tr><th scope="col">Time</th><th scope="col">Level</th><th scope="col">HP</th><th scope="col">Damage</th></tr></thead>
    <tbody>${stages
      .map(
        (stage) => `<tr>
      <th scope="row">${stage.at ? stage.at + " s" : "Ready"}</th>
      <td>${stage.level} <small>+${stage.gain}</small></td><td>${stage.maxHp}</td><td>${stage.damage}</td>
    </tr>`,
      )
      .join("")}</tbody>
    </table><p>Times assume no hits. Tapping locks in the boost.${stages.at(-1)!.level === breakfastCap ? " Level " + breakfastCap + " is the cap." : ""}</p>`;
}

// Both clocks start together. Show the authored times here, while the HUD
// follows the actual simulation ticks, including delays while held in a cage.
export function abilityPreview(
  id: CardId,
  form: CardForm,
  version: number,
  level: number,
) {
  if (version < CHAMPION_LEVEL_RULES) return "";
  const timing = isChampion(id)
    ? settings.casts[id]
    : form === "hero" && isHero(id)
      ? heroes[id]
      : undefined;
  if (!timing) return "";
  const { trigger, cast } = timing;
  const hits = isChampion(id) ? championHits(id) : [];
  return `<section class="ability-preview" aria-label="Ability timing">
    ${
      cast
        ? `<div class="cast-labels"><strong>Trigger · ${seconds(trigger)}</strong><span>Cast · ${seconds(cast)}</span></div>
      <div class="cast-track" aria-hidden="true" style="--trigger:${(100 * trigger) / cast}%"></div>`
        : "<strong>No cast delay</strong>"
    }
    ${id === "mini-pekka" ? breakfastTable(level) : ""}
    ${isChampion(id) ? `<p>${championNote(id)}</p>` : ""}
    ${
      hits.length
        ? `<dl><dt>Level ${level}</dt>${hits
            .map(
              ([label, amount]) =>
                `<dd><span>${label}</span><b>${levelAmount(id, level, amount)}</b></dd>`,
            )
            .join("")}</dl>`
        : ""
    }
  </section>`;
}
