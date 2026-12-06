import type { Team } from "../game/engine";
import { isEmote, type EmoteKind, type ReactionKind } from "../game/emotes";
import type { NativeData, Part } from "./native";
import settings from "./emote-settings.json" with { type: "json" };
export interface EmoteData extends NativeData {
  voices: Record<EmoteKind, { files: string[]; volume: number }>;
}
export const EMOTE_DURATION =
  settings.bubbles.blue.frames / settings.bubbles.blue.fps;
export const QUICK_CHAT_DURATION =
  settings.speech.blue.frames / settings.speech.blue.fps;
export class EmoteClock {
  active: Partial<Record<Team, { kind: ReactionKind; time: number }>> = {};
  get hasActive() {
    return this.active.blue !== undefined || this.active.red !== undefined;
  }
  show(team: Team, kind: ReactionKind) {
    this.active[team] = { kind, time: 0 };
  }
  reset() {
    this.active = {};
  }
  advance(delta: number) {
    const dt = delta > 0 ? delta : 0;
    const blue = this.active.blue;
    if (
      blue &&
      (blue.time += dt) >=
        (isEmote(blue.kind) ? EMOTE_DURATION : QUICK_CHAT_DURATION)
    )
      delete this.active.blue;
    const red = this.active.red;
    if (
      red &&
      (red.time += dt) >=
        (isEmote(red.kind) ? EMOTE_DURATION : QUICK_CHAT_DURATION)
    )
      delete this.active.red;
  }
  frame(team: Team, reduced = false) {
    const item = this.active[team];
    if (!item) return null;
    const expression = isEmote(item.kind)
        ? settings.expressions[item.kind]
        : null,
      bubble = expression ? settings.bubbles[team] : settings.speech[team];
    return {
      kind: item.kind,
      bubble: reduced
        ? 60
        : Math.min(
            bubble.frames - 1,
            Math.floor(item.time * bubble.fps + 1e-6),
          ),
      expression:
        reduced || !expression
          ? 0
          : Math.floor(item.time * expression.fps + 1e-6) % expression.frames,
    };
  }
}
const compose = (parent: Part, child: Part, dx = 0, dy = 0): Part => {
  const a = parent.matrix,
    b = child.matrix,
    p = parent.color,
    c = child.color;
  return {
    ...child,
    binding: parent.binding,
    matrix: [
      a[0] * b[0] + a[2] * b[1],
      a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4] - dx,
      a[1] * b[4] + a[3] * b[5] + a[5] - dy,
    ],
    color: [
      Math.min(255, p[0] + (c[0] * p[4]) / 255),
      Math.min(255, p[1] + (c[1] * p[5]) / 255),
      Math.min(255, p[2] + (c[2] * p[6]) / 255),
      (p[3] * c[3]) / 255,
      (p[4] * c[4]) / 255,
      (p[5] * c[5]) / 255,
      (p[6] * c[6]) / 255,
    ],
  };
};
export function emoteView(
  data: EmoteData,
  team: Team,
  kind: ReactionKind,
  bubble: number,
  expression: number,
): NativeData {
  const picture = isEmote(kind);
  const anchor = (picture ? settings.bubbles : settings.speech)[team].anchor;
  const ax = anchor[0],
    ay = anchor[1];
  const src =
    data.clips[`${picture ? "bubble" : "speech"}_${team}`].frames[bubble];
  const parts: Part[] = [];
  for (let i = 0; i < src.length; i++) {
    const p = src[i];
    if (p.shape === -1 && picture) {
      const expr = data.clips[kind].frames[expression];
      for (let j = 0; j < expr.length; j++)
        parts.push(compose(p, expr[j], ax, ay));
    } else {
      const m = p.matrix;
      parts.push({
        ...p,
        matrix: [m[0], m[1], m[2], m[3], m[4] - ax, m[5] - ay],
      });
    }
  }
  return { ...data, clips: { display: { fps: 60, frames: [parts] } } };
}
export function emoteCell(data: EmoteData, kind: EmoteKind): NativeData {
  const parts = data.clips.cell.frames[0].flatMap((p) =>
    p.shape === -2
      ? data.clips[`icon_${kind}`].frames[0].map((c) => compose(p, c))
      : [p],
  );
  return { ...data, clips: { display: { fps: 60, frames: [parts] } } };
}
export function quickChatCell(data: EmoteData): NativeData {
  // Keep the original text style in the asset; enlarge its rendered size so
  // six touch-sized buttons remain readable after scaling to phone widths.
  const part = data.clips.quick_chat_cell.frames[0].find(
    (p) => p.text !== undefined,
  )!;
  return {
    ...data,
    texts: {
      ...data.texts,
      [part.text!]: { ...data.texts[part.text!], size: 22 },
    },
  };
}
export const selectorPanelBox = settings.panelBox;
