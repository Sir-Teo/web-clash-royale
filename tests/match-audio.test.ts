import { describe, expect, it } from "vitest";
import type { CardId } from "../src/game/cards";
import { combatAudioFiles } from "../src/game/combat-audio";
import { deathAudioFiles } from "../src/game/death-audio";
import { Battle } from "../src/game/engine";
import { matchAudioFiles } from "../src/game/match-audio";
import { CURRENT_RULES } from "../src/game/match-pacing";

function snapshot(hand: CardId[], version = CURRENT_RULES) {
  const replay = new Battle({ seed: 1 }).exportReplay();
  const battle = new Battle({ replay: { ...replay, version } });
  battle.players.blue.hand = hand;
  battle.players.blue.queue = [];
  return battle;
}

describe("match sound planning", () => {
  it("prioritizes visible cast and spawn sounds ahead of combat", () => {
    const battle = snapshot(["fireball", "three-musketeers"]);
    battle.players.red.hand = ["furnace"];
    const files = [...new Set(matchAudioFiles(battle, "match"))];
    const hand = ["apk_grabcard_01", "apk_spell_not_ready_01", "bad_drop_03"];
    expect(files.slice(0, hand.length)).toEqual(hand);
    expect([...new Set(matchAudioFiles(battle, "replay"))]).toEqual(files.slice(hand.length));
    const tower = files.indexOf([...combatAudioFiles("princess-tower")][0]);
    for (const file of [
      ...combatAudioFiles("fireball", CURRENT_RULES, "cast"),
      "apk_card_rare_three_musketeers_deploy",
      "apk_card_rare_furnace_deploy",
    ]) {
      expect(files.indexOf(file)).toBeGreaterThanOrEqual(hand.length);
      expect(files.indexOf(file)).toBeLessThan(tower);
    }
  });

  it("reads the peer hand and queue independently of constructor decks and hidden cards", () => {
    const battle = snapshot(["furnace"]);
    battle.players.blue.queue = ["heal"];
    battle.players.red.hand = ["three-musketeers"];
    const files = new Set(matchAudioFiles(battle, "peer"));
    expect(files.has("apk_card_rare_furnace_deploy")).toBe(true);
    expect(files.has("apk_heal_spirit_deploy_vo_01_dl")).toBe(true);
    expect(files.has("apk_card_rare_three_musketeers_deploy")).toBe(false);
    battle.deck.fill("three-musketeers");
    battle.enemyDeck.fill("night-witch");
    expect(new Set(matchAudioFiles(battle, "peer"))).toEqual(files);
  });

  it.each([
    ["golem", "golemite"], ["lava-hound", "lava-pup"], ["witch", "skeletons"],
    ["night-witch", "bats"], ["goblin-gang", "spear-goblins"], ["goblin-barrel", "goblins"],
    ["graveyard", "skeletons"], ["furnace", "fire-spirits"], ["battle-ram", "barbarians"],
    ["minion-horde", "minions"],
  ] as const)("includes %s's %s combat and death sounds", (parent, child) => {
    const files = new Set(matchAudioFiles(snapshot([parent]), "peer"));
    const expected = [...combatAudioFiles(child), ...deathAudioFiles(child)];
    expect(expected.length).toBeGreaterThan(0);
    for (const file of expected) expect(files.has(file), file).toBe(true);
  });

  it("resolves the archived musketeer body using replay rules", () => {
    const files = new Set(matchAudioFiles(snapshot(["three-musketeers"], 72), "peer"));
    expect(files.has("apk_card_rare_three_musketeers_deploy")).toBe(false);
    for (const file of combatAudioFiles("musketeer", 72)) expect(files.has(file)).toBe(true);
  });
});
