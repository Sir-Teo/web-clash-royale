import definitions from "./screen-shake-data.json" with { type: "json" };
import type {
  CombatAudioEvent,
  CombatAudioPhase,
} from "../game/combat-audio-events";
import type { Team } from "../game/engine";

interface ShakeCue {
  effect: string;
  delay: number;
  duration: number;
}
type Composition = { components: ShakeCue[]; enemyComponents: ShakeCue[] };
export function screenShakePlan(
  profile: string,
  phase: CombatAudioPhase,
  team: Team,
): readonly ShakeCue[] {
  const profiles = definitions.profiles as Record<
    string,
    Partial<Record<CombatAudioPhase, Composition>>
  >;
  return (
    profiles[profile]?.[phase]?.[
      team === "red" ? "enemyComponents" : "components"
    ] ?? []
  );
}

/** Native maximum-overlap timer and decaying circular displacement.
 * Cosmetic RNG and the browser art-unit conversion are reconstruction choices.
 */
export class NativeScreenShake {
  private cursor = 0;
  private clock = 0;
  private remaining = 0;
  private random = 0;
  private pending: (ShakeCue & { at: number; seed: number })[] = [];
  private x = 0;
  private y = 0;
  private triggers = 0;
  private lastEffect = "";
  get state() {
    return {
      remaining: this.remaining,
      x: this.x,
      y: this.y,
      triggers: this.triggers,
      lastEffect: this.lastEffect,
    };
  }
  consume(events: readonly CombatAudioEvent[], seed: number, now: number) {
    const len = events.length;
    if (len === 0 || events[len - 1].id <= this.cursor) return;
    for (let i = 0; i < len; i++) {
      const event = events[i];
      if (event.id <= this.cursor) continue;
      this.cursor = event.id;
      const plan = screenShakePlan(event.profile, event.phase, event.team);
      for (let j = 0; j < plan.length; j++) {
        const cue = plan[j];
        const at = this.clock + event.time + cue.delay - now;
        if (at + cue.duration <= this.clock) continue;
        this.pending.push({ ...cue, at, seed: seed ^ event.id });
      }
    }
  }
  get offsetX() {
    return this.x;
  }
  get offsetY() {
    return this.y;
  }
  step(delta: number, reduced = false) {
    if (reduced) {
      this.x = this.y = 0;
      this.pending.length = 0;
      this.remaining = 0;
      return;
    }
    // A paused browser still repaints UI. Hold its last rendered projection
    // instead of executing another native motion step with a zero delta.
    if (delta <= 0) return;
    this.x = this.y = 0;
    const pending = this.pending;
    if (pending.length > 0) {
      let keep = 0;
      for (let i = 0; i < pending.length; i++) {
        const cue = pending[i];
        if (cue.at > this.clock + 1e-8) {
          pending[keep++] = cue;
          continue;
        }
        const remaining = cue.duration - Math.max(0, this.clock - cue.at);
        if (remaining > 0) {
          this.triggers++;
          this.lastEffect = cue.effect;
          if (remaining > this.remaining) {
            this.remaining = remaining;
            this.random = cue.seed | 0;
          }
        }
      }
      pending.length = keep;
    }
    if (this.remaining > 0) {
      this.random = (Math.imul(this.random, 1664525) + 1013904223) | 0;
      const angle =
        Math.floor(((this.random >>> 0) / 4294967296) * 10000) *
        definitions.angleFactor;
      const radius = this.remaining * definitions.radiusFactor;
      this.x = Math.cos(angle) * radius;
      this.y = Math.sin(angle) * radius;
      this.remaining = Math.max(0, this.remaining - delta);
    }
    this.clock += delta;
  }
  update(delta: number, reduced = false) {
    this.step(delta, reduced);
    return this.state;
  }
  reset(events: readonly CombatAudioEvent[] = []) {
    this.cursor = events.at(-1)?.id ?? 0;
    this.clock =
      this.remaining =
      this.random =
      this.x =
      this.y =
      this.triggers =
        0;
    this.lastEffect = "";
    this.pending = [];
  }
}
