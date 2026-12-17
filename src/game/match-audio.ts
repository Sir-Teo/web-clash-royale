import { handSounds } from "./apk-audio";
import type { Battle } from "./battle-core";
import { combatAudioFiles } from "./combat-audio";
import { deathAudioFiles } from "./death-audio";
import { deployedBody } from "./deployment";
import { summonedCards, visibleCards, visibleHands } from "./match-assets";

/** GameAudio deduplicates files across profiles as it builds the warm queue. */
export function* matchAudioFiles(battle: Battle, mode: "match" | "peer" | "replay") {
  const version = battle.rulesVersion;
  if (mode !== "replay") yield* Object.values(handSounds);
  const scope = mode === "peer" ? "peer" : "match";
  // The cast belongs to the card. The spawn belongs to the deployed body.
  for (const id of visibleHands(battle, scope)) {
    yield* combatAudioFiles(id, version, "cast");
    if (id === "goblin-gang") {
      for (const child of summonedCards(id, version))
        yield* combatAudioFiles(child, version, "spawn");
    } else yield* combatAudioFiles(deployedBody(id, version), version, "spawn");
  }
  yield* combatAudioFiles("princess-tower", version);
  yield* combatAudioFiles("king-tower", version);
  const seen = new Set<string>();
  function* include(profile: string) {
    if (seen.has(profile)) return;
    seen.add(profile);
    yield* combatAudioFiles(profile, version);
    yield* deathAudioFiles(profile, version);
  }
  const cards = new Set(visibleCards(battle, scope));
  for (const id of cards) {
    const body = deployedBody(id, version);
    if (body !== id || id === "goblin-gang") yield* combatAudioFiles(id, version, "cast");
    if (id !== "goblin-gang") yield* include(body);
    for (const child of summonedCards(id, version)) yield* include(child);
  }
  yield* deathAudioFiles("tower", version);
  yield* deathAudioFiles("king", version);
}
