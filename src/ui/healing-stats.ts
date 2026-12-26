import { levelAmount } from "../game/battle-levels";
import type { CardId } from "../game/cards";
import { evo } from "../game/evolutions";
import { spiritHealing, spiritPulses } from "../game/spirit-healing";
import effects from "../game/apk-card-effects.json" with { type: "json" };

// Scale and round each pulse before adding it to the burst. Evolution
// percentages apply to the already leveled body, including its initial bonus.
export function healingStats(
  id: CardId,
  level: number,
  evolved: boolean,
  hp: number,
): [string, number][] {
  const amount = (base: number) => levelAmount(id, level, base);
  const effect = (base: number) => amount(Math.floor((base * 256) / 100));
  if (id === "heal") {
    const pulse = amount(spiritHealing.amount);
    return [
      ["Total healing", pulse * spiritPulses],
      ["Healing per pulse", pulse],
    ];
  }
  if (id === "battle-healer") {
    const pulses = effects.healer.BuffTime / effects.healer.HitFrequency;
    return [
      ["Deploy healing", effect(effects.arrival.BaseHealing) * pulses],
      ["Healing per attack", effect(effects.healing.BaseHealing) * pulses],
    ];
  }
  if (!evolved) return [];
  switch (id) {
    case "bats":
      return [
        ["Healing per pulse", amount(evo.batHeal)],
        ["Healing cap", Math.floor((hp * evo.batCap) / 100)],
      ];
    case "witch":
      return [
        ["Healing per Skeleton", effect(effects.witch.BaseHealing)],
        ["Healing cap", Math.floor((hp * effects.witch.MaxHealPercent) / 100)],
      ];
    case "pekka":
      return [
        ["Small soul", amount(evo.soulHealing[0])],
        ["Medium soul", amount(evo.soulHealing[1])],
        ["Large soul", amount(evo.soulHealing[2])],
        ["Healing cap", Math.floor((hp * evo.soulCap) / 100)],
      ];
    default:
      return [];
  }
}
