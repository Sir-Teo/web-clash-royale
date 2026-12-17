import { Battle, type EngineOptions, type Replay } from "../../src/game/engine";

// Stage commands with the original rules, without stopping at an empty recording's end.
export function archivedBattle(version: Replay["version"], options: EngineOptions) {
  const replay = new Battle(options).exportReplay();
  const battle = new Battle({ replay: { ...replay, version } });
  Object.assign(battle, { ai: options.ai ?? false, replayActions: null, replayDuration: undefined });
  return battle;
}
