import { levelAmount } from "../game/battle-levels";
import { CARD_MAP, type CardId } from "../game/cards";
import { WIND_RULES } from "../game/match-pacing";
import { fireVortex, tornadoRules, whirlwind } from "../game/tornado-clock";
import type { CardForm } from "./upgrade-stats";

const profiles = {
  wizard: {
    ...fireVortex,
    title: "Fire vortex",
    first: 0,
    towerDamage: fireVortex.damage,
  },
  valkyrie: {
    ...whirlwind,
    title: "Whirlwind",
    first: tornadoRules.areaHitInterval,
  },
  tornado: {
    ...tornadoRules,
    title: "Tornado",
    first: tornadoRules.areaHitInterval,
    interval: tornadoRules.damageInterval,
  },
};

// Show the authored deadlines. The battle checks each deadline on the first
// 30 Hz step that reaches it. The Wizard's initial impact is at time zero.
export function windPreview(
  id: CardId,
  form: CardForm,
  version: number,
  level: number,
) {
  if (version < WIND_RULES) return "";
  if (
    id !== "tornado" &&
    !(id === "valkyrie" && form === "evo") &&
    !(id === "wizard" && form === "hero")
  )
    return "";
  const { title, duration, radius, interval, first, damage, towerDamage } =
    profiles[id];
  const hits = 1 + Math.floor((duration - first) / interval + 1e-8);
  const marks = Array.from({ length: hits }, (_, i) => {
    const at = first + i * interval;
    return `<i style="left:${(100 * at) / duration}%"></i>`;
  });
  const hit = levelAmount(id, level, damage);
  const tower = levelAmount(id, level, towerDamage);
  const row = (name: string, amount: number) =>
    `<div><span>${name}</span><span>${hits} × ${amount}</span><b>= ${hits * amount}</b></div>`;
  const timing = first ? `First hit at ${first} s` : "First hit on impact";
  return `<section class="wind-preview" data-wind="${id}" aria-label="${title} damage">
    <header><b>${title} · Lv. ${level}</b><span>Radius · ${radius} tiles</span></header>
    <div class="wind-track" aria-hidden="true">${marks.join("")}</div>
    <div class="wind-time">${timing} · Every ${interval} s for ${duration} s</div>
    <div class="wind-damage">
      ${hit === tower ? row("All targets", hit) : row("Troops & buildings", hit) + row("Crown Towers", tower)}
    </div>
    ${id === "wizard" ? `<small>Shot adds ${levelAmount(id, level, fireVortex.shot)} damage within ${CARD_MAP.wizard.splash} tiles.</small>` : ""}
  </section>`;
}
