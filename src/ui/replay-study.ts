import type { Replay } from "../game/battle-core";
import { CARD_MAP } from "../game/cards";

export const studyChoices = [
  {
    id: "both",
    label: "Both sides",
    short: "Both",
    detail: "Pause after any card play.",
  },
  {
    id: "viewed",
    label: "Viewed side",
    short: "Viewed",
    detail: "Follow the hand shown below the arena.",
  },
  {
    id: "opponent",
    label: "Opponent",
    short: "Opponent",
    detail: "Watch the other side’s responses.",
  },
  {
    id: "off",
    label: "Off",
    short: "Study",
    detail: "Continue without automatic pauses.",
  },
] as const;
export type StudyMode = (typeof studyChoices)[number]["id"];

/** Commands take effect on the next displayed frame. Group simultaneous
 * actions and let the regular end screen handle the final boundary. */
export function studyStops(replay: Replay, mode: StudyMode) {
  if (mode === "off") return null;
  const stops = new Map<number, string>();
  const viewed = replay.perspective ?? "blue";
  for (const action of replay.actions) {
    const side = action.team === viewed ? "viewed" : "opponent";
    if (mode !== "both" && mode !== side) continue;
    const frame = action.tick + 1;
    if (frame >= replay.duration) continue;
    const play =
      (side === "viewed" ? "Viewed" : "Opponent") +
      " · " +
      CARD_MAP[action.card].name +
      (action.ability ? " ability" : "");
    const previous = stops.get(frame);
    stops.set(frame, previous ? previous + "  /  " + play : play);
  }
  return stops;
}

export function studyDialog(mode: StudyMode) {
  return `<div class="study-dialog">
    <p>Pause just after a card is played. Inspect the arena, then press Play to continue to the next marked moment.</p>
    <div role="group" aria-label="Pause after card plays">
      ${studyChoices
        .map(
          (
            choice,
          ) => `<button type="button" class="secondary-button" data-study="${choice.id}" aria-pressed="${mode === choice.id}">
        <span><b>${choice.label}</b><small>${choice.detail}</small></span>
      </button>`,
        )
        .join("")}
    </div>
    <p>Switching sides changes whose plays you follow. Leaving the replay turns study mode off.</p>
  </div>`;
}

/** Keep the number of decorative ticks bounded on dense imported replays.
 * The independent frame lookup retains every stop at full precision. */
export function studyMarkers(
  stops: Map<number, string> | null,
  duration: number,
) {
  if (!stops || duration <= 0) return "";
  const positions = new Set<number>();
  for (const tick of stops.keys())
    positions.add(Math.round((200 * tick) / duration) / 2);
  return Array.from(
    positions,
    (position) => `<i style="left:${position}%"></i>`,
  ).join("");
}
