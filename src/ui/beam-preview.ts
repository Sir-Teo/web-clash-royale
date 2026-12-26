import { levelAmount } from "../game/battle-levels";
import type { CardId } from "../game/cards";
import {
  beamStages,
  INFERNO_STAGE_SECONDS,
  tankDuration,
  tankThresholds,
} from "../game/inferno";
import { BEAM_RULES } from "../game/match-pacing";
import type { CardForm } from "./upgrade-stats";

export function beamPreview(
  id: CardId,
  form: CardForm,
  version: number,
  level: number,
) {
  if (
    version < BEAM_RULES ||
    (id !== "inferno-dragon" && id !== "inferno-tower")
  )
    return "";
  const tank = id === "inferno-dragon" && form === "evo";
  const amounts = beamStages(id, tank, version).map((base) =>
    levelAmount(id, level, base),
  );
  const max = amounts[amounts.length - 1];
  const rows = amounts.map((damage, i) => {
    const first = (tankThresholds[i - 1] ?? 0) + 1;
    const start = i * INFERNO_STAGE_SECONDS;
    const range = tank
      ? i === amounts.length - 1
        ? `Hit ${first}+`
        : `Hits ${first}–${tankThresholds[i]}`
      : i === amounts.length - 1
        ? `${start} s+`
        : `${start}–${start + INFERNO_STAGE_SECONDS} s`;
    return `<div><dt>${range}</dt><dd><i aria-hidden="true" style="width:${(100 * damage) / max}%"></i><b>${damage}</b></dd></div>`;
  });
  return `<section class="beam-preview" aria-label="Beam damage">
    <h3>Damage per hit · Lv. ${level}</h3>
    <dl>${rows.join("")}</dl>
    <p>${
      tank
        ? `Charge lasts ${tankDuration} s after each hit, even when switching targets.`
        : "Time on one target at normal attack speed. Switching targets resets the beam."
    }</p>
  </section>`;
}
