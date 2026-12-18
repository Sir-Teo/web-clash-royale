import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { evo } from "../src/game/evolutions";
import { recordedCard } from "../src/game/match-decks";
import { OPPONENT_EVOLUTION_RULES } from "../src/game/match-pacing";
import { exportReplayFile, importReplayFile } from "../src/game/replay-file";
import { ReplayTimeline } from "../src/replay-playback-core";
import { stageCard } from "./fixtures/hand";

it("charges matching Evolutions independently and evolves the opponent squad", () => {
  const battle = new Battle({ ai:false, seed:17, evolution:"knight", opponentEvolution:"knight" });
  const {blue,red} = battle.players;
  red.elixir = 0;
  expect(battle.play("red", stageCard(battle,"red","knight"), 4,10).ok).toBe(false);
  expect(red.evolutionCharge).toBeUndefined();
  expect(battle.play("blue", stageCard(battle,"blue","knight"), 4,22).ok).toBe(true);
  for (let i=0; i<=evo.cycles.knight; i++) {
    red.elixir = 10;
    expect(battle.play("red", stageCard(battle,"red","knight"), 4,10).ok).toBe(true);
    expect(!!battle.entities.at(-1)?.evolved).toBe(i===evo.cycles.knight);
  }
  expect(red.evolutionCharge).toBe(0);
  expect(blue.evolutionCharge).toBe(1);
});

it("keeps red charges across file transfer, seeking and perspective changes", () => {
  const battle = new Battle({ ai:false, seed:10, mode:"seven",
    enemyDeck:["knight","zap","arrows","fireball","giant-snowball","ice-spirit","skeletons","goblins"], evolution:"archers", opponentEvolution:"knight" });
  const red = battle.players.red;
  // Cycle a real hand so playback must reproduce the same choices and elixir.
  let knights = 0;
  while (knights <= evo.cycles.knight && battle.tick < 6000 && !battle.winner) {
    const slot = red.hand.includes("knight") ? red.hand.indexOf("knight") : 0;
    const card = red.hand[slot];
    if (battle.play("red",slot,4,10).ok && card==="knight") knights++;
    battle.step();
  }
  expect(knights).toBe(evo.cycles.knight+1);
  expect(battle.entities.some(e=>e.team==="red" && e.card==="knight" && e.evolved)).toBe(true);
  const replay = battle.exportReplay();
  const file = exportReplayFile({
    id:1, date:"2026-10-24T12:00:00.000Z", mode:replay.mode, winner:"blue",
    crowns:[1,0], replay, practice:true, opponentType:"ai",
  },"King");
  const restored = importReplayFile(file).record.replay;
  expect(restored.opponentEvolution).toBe("knight");
  expect(recordedCard(restored,"opponent","knight").form).toBe("evo");
  expect(recordedCard(restored,"viewed","knight").form).toBe("");
  const redView = {...restored,perspective:"red" as const};
  expect(recordedCard(redView,"viewed","knight").form).toBe("evo");
  expect(recordedCard(redView,"opponent","archers").form).toBe("evo");
  const timeline = new ReplayTimeline(restored, opts=>new Battle(opts));
  const tick = restored.actions.find(a=>a.team==="red" && a.card==="knight")!.tick;
  for (const target of [replay.duration, tick+1, replay.duration]) {
    timeline.seek(target);
    const view = timeline.display("red");
    expect(view.players.blue.evolutionCharge).toBe(target===replay.duration ? 0 : 1);
    if (target===replay.duration)
      expect(view.entities.some(e=>e.team==="blue" && e.card==="knight" && e.evolved)).toBe(true);
  }
  for (const invalid of [{version:OPPONENT_EVOLUTION_RULES-1}, {opponentEvolution:"wizard"}, {opponentEvolution:"invalid"}]) {
    const payload = JSON.parse(file);
    Object.assign(payload.match.replay, invalid);
    expect(()=>importReplayFile(JSON.stringify(payload))).toThrow();
    expect(()=>new Battle({replay: payload.match.replay})).toThrow(/opponent Evolution/);
  }
});
