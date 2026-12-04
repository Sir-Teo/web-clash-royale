import { Battle as CoreBattle, type EngineOptions } from "./battle-core";
import {
  Battle as LegacyLocalBattle,
  type EngineOptions as LegacyLocalOptions,
} from "./legacy-local-engine";
import { thinkAI } from "./ai";

export * from "./battle-core";

export class Battle extends CoreBattle {
  constructor(options: EngineOptions = {}) {
    super(options.think ? options : { ...options, think: thinkAI });
    if (options.replay?.rulesFamily === "local")
      return new LegacyLocalBattle(
        options as unknown as LegacyLocalOptions,
      ) as unknown as Battle;
  }
}
