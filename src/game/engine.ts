import { Battle as CoreBattle, type EngineOptions } from "./battle-core";
import { thinkAI } from "./ai";

export * from "./battle-core";

export class Battle extends CoreBattle {
  constructor(options: EngineOptions = {}) {
    super(options.think ? options : { ...options, think: thinkAI });
  }
}
