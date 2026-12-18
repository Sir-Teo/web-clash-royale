import fields from "./apk-area-spells.json" with {type:"json"};
export { fields };
import type { CardId } from "./playable-cards";

// Elapsed seconds from cast to each effect. The battle samples on its 30 Hz clock.
export const pulses = {
  earthquake: [0, 1, 2],
  "giant-snowball": [0.5],
  "royal-delivery": [2],
  "barbarian-barrel": [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1],
  void: [1, 2.5, 4],
  vines: [0.9, 1.15, 1.4],
  "goblin-curse": [0, 1, 2, 3, 4, 5],
};
function times({first,period,life}: typeof fields.vines | typeof fields.void) {
  return Array.from({length:1+Math.floor((life-first)/period)},(_,i)=>(first+i*period)/1000);
}
export const fieldPulses = {void:times(fields.void),vines:times(fields.vines)};

export type ExtraSpell = keyof typeof pulses;
export function isExtraSpell(id: CardId): id is ExtraSpell {
  return Object.hasOwn(pulses, id);
}

export const durations: Record<ExtraSpell, number> = {
  earthquake: 3,
  "giant-snowball": 0.5,
  "royal-delivery": 2,
  "barbarian-barrel": 1,
  void: 4,
  vines: 1.4,
  "goblin-curse": 6,
};
