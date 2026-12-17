import { packageSamples, packageCue } from "./apk-audio";
import { CURRENT_RULES } from "./match-pacing";
import definitions from "./combat-audio-data.json" with { type: "json" };
import type { GameAudio } from "./audio";
import type { Team } from "./engine";
import type { CombatAudioEvent, CombatAudioPhase } from "./combat-audio-events";

type Sound = keyof typeof definitions.sounds;
type Components = { sound: string; delay: number }[];
type AudioPhase = { components?: Components; enemyComponents?: Components };
const audioProfiles = (): Record<string, Record<string, unknown>> =>
  definitions.profiles;
const audioPhase = (value: unknown) =>
  value !== null && typeof value === "object" &&
  ("components" in value || "enemyComponents" in value)
    ? (value as AudioPhase)
    : undefined;
export interface CombatCue {
  group: string;
  file: string;
  delay: number;
  volume: number;
  pitch: number;
  maximum: number;
  repeat: number;
}
export function combatAudioPlan(
  profile: string,
  phase: CombatAudioPhase | "charge",
  seed: number,
  team: Team = "blue",
  version = CURRENT_RULES,
): CombatCue[] {
  const samples = packageSamples(profile, version);
  // Heal Spirit still uses the archived ring composition at impact.
  if (samples && !(profile === "heal" && phase === "cast")) {
    const files = samples[phase];
    return files && phase !== "death" ? [packageCue(profile, phase, files, seed)] : [];
  }
  const profiles = audioProfiles();
  if (
    phase === "cancel" ||
    phase === "death" ||
    !Object.hasOwn(profiles, profile)
  )
    return [];
  const components = audioPhase(profiles[profile][phase])?.[
    team === "red" ? "enemyComponents" : "components"
  ];
  if (!Array.isArray(components)) return [];
  let state = seed | 0;
  // Nearby event IDs must not select the same voice throughout a battle.
  state ^= state >>> 16;
  state = Math.imul(state, 0x7feb352d);
  state ^= state >>> 15;
  state = Math.imul(state, 0x846ca68b);
  state ^= state >>> 16;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  };
  const between = (range: number[]) =>
    range[0] + random() * (range[1] - range[0]);
  return components.flatMap((component) => {
    const variants = definitions.sounds[component.sound as Sound];
    const sound = variants[Math.floor(random() * variants.length)];
    if (!sound.file) return [];
    return [
      {
        group: component.sound,
        file: sound.file,
        delay: component.delay + between(sound.startDelay),
        volume: between(sound.volume) * 0.35,
        pitch: between(sound.pitch),
        maximum: sound.maximum,
        repeat: sound.repeat,
      },
    ];
  });
}

function* phaseFiles(value: unknown) {
  const phase = audioPhase(value);
  if (!phase) return;
  for (const list of [phase.components, phase.enemyComponents]) {
    if (!list) continue;
    for (const { sound } of list)
      for (const { file } of definitions.sounds[sound as Sound])
        if (file) yield file;
  }
}

export function* combatAudioFiles(
  profile: string, version = CURRENT_RULES, only?: "cast" | "spawn",
) {
  const samples = packageSamples(profile, version);
  if (samples) {
    if (only) yield* samples[only] ?? [];
    else for (const [phase, files] of Object.entries(samples))
      if (files && phase !== "death") yield* files;
    if (profile !== "heal" || only === "spawn") return;
    only = "cast";
  }
  const profiles = audioProfiles();
  if (!Object.hasOwn(profiles, profile)) return;
  if (only) yield* phaseFiles(profiles[profile][only]);
  else for (const value of Object.values(profiles[profile])) yield* phaseFiles(value);
}

const OWNED_AUDIO_PHASES = new Set<string>([
  "attack",
  "spawn",
  "summon",
  "appear",
  "hide",
]);

/** Presentation-only scheduling: source delays use the shared match clock. */
export class NativeCombatAudio {
  private cursor = 0;
  private pending: (CombatCue & {
    time: number;
    attack?: number;
    owner?: number;
  })[] = [];
  private lastPlayed = new Map<string, number>();
  constructor(private readonly audio: Pick<GameAudio, "enabled" | "play">) {}
  get hasPending() {
    return this.pending.length > 0;
  }
  queueCharge(
    seed: number, team: Team, time: number, age: number,
    profile: "prince" | "dark-prince" | "battle-ram" = "prince",
  ) {
    // Preserve a late charge cue while its source movement animation is still
    // visible after a coalesced render or peer update.
    if (!this.audio.enabled || age >= 43 / 30) return;
    const origin = time + age;
    const plan = combatAudioPlan(profile, "charge", seed, team);
    if (plan.length === 0) return;
    for (let i = 0; i < plan.length; i++)
      this.pending.push({ ...plan[i], time: origin + plan[i].delay });
    if (this.pending.length > 1) this.pending.sort((a, b) => a.time - b.time);
  }
  consume(events: readonly CombatAudioEvent[], seed: number, now: number, version = CURRENT_RULES) {
    const len = events.length;
    if (len === 0 || events[len - 1].id <= this.cursor) return;
    let start = len - 1;
    while (start > 0 && events[start - 1].id > this.cursor) start--;
    let added = false;
    for (let i = start; i < len; i++) {
      const event = events[i];
      this.cursor = event.id;
      if (event.phase === "death") {
        if (event.actor !== undefined && this.pending.length > 0) {
          let keep = 0;
          for (let j = 0; j < this.pending.length; j++)
            if (this.pending[j].owner !== event.actor)
              this.pending[keep++] = this.pending[j];
          this.pending.length = keep;
        }
        continue;
      }
      if (event.phase === "cancel") {
        if (event.attack !== undefined && this.pending.length > 0) {
          let keep = 0;
          for (let j = 0; j < this.pending.length; j++)
            if (this.pending[j].attack !== event.attack)
              this.pending[keep++] = this.pending[j];
          this.pending.length = keep;
        }
        continue;
      }
      const age = now - event.time;
      if (!this.audio.enabled || age > (event.phase === "spawn" ? 4 : 0.5))
        continue;
      // Deployment feedback is infrequent and must survive a short UI stall.
      // Shift the whole composition together so its follow-up keeps its spacing.
      const origin = event.phase === "spawn" && age > 0.5 ? now : event.time;
      const plan = combatAudioPlan(
        event.profile,
        event.phase,
        seed ^ event.id,
        event.team,
        version,
      );
      if (plan.length === 0) continue;
      const pitchMult = (event.pitch ?? 1) * (event.pitchMultiplier ?? 1);
      const rate = event.rate ?? 1;
      const attack = event.phase === "attack" ? event.id : undefined;
      const owner =
        OWNED_AUDIO_PHASES.has(event.phase) || event.phase.startsWith("load-")
          ? event.actor
          : undefined;
      for (let j = 0; j < plan.length; j++) {
        const cue = plan[j];
        this.pending.push({
          ...cue,
          pitch: cue.pitch * pitchMult,
          time: origin + cue.delay / rate,
          attack,
          owner,
        });
      }
      added = true;
    }
    if (added && this.pending.length > 1)
      this.pending.sort((a, b) => a.time - b.time);
  }
  update(time: number, paused = false, livingActors?: ReadonlySet<number>) {
    if (this.pending.length === 0) return;
    if (!this.audio.enabled) {
      this.pending.length = 0;
      return;
    }
    if (paused) return;
    const pending = this.pending;
    let keep = 0;
    for (let i = 0; i < pending.length; i++) {
      const cue = pending[i];
      // A coalesced snapshot can omit an older death event. Current entity
      // liveness still prevents a delayed voice from outliving its owner.
      if (
        cue.owner !== undefined &&
        livingActors &&
        !livingActors.has(cue.owner)
      )
        continue;
      if (cue.time > time) {
        pending[keep++] = cue;
        continue;
      }
      if (
        time - cue.time > 0.5 ||
        cue.time - (this.lastPlayed.get(cue.group) ?? -Infinity) < cue.repeat
      )
        continue;
      const playing = this.audio.play(cue.file, cue.volume, {
        pitch: cue.pitch,
        group: cue.group,
        maximum: cue.maximum,
      });
      if (playing && cue.repeat) this.lastPlayed.set(cue.group, cue.time);
    }
    pending.length = keep;
  }
  reset() {
    this.cursor = 0;
    this.pending = [];
    this.lastPlayed.clear();
  }
  skip(events: readonly CombatAudioEvent[]) {
    this.reset();
    this.cursor = events.at(-1)?.id ?? 0;
  }
}
