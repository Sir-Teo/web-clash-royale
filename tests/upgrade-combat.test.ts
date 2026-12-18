import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { STARTER_DECK, CARD_MAP } from "../src/game/cards";
import { deckLevels, levelAmount } from "../src/game/battle-levels";
import { stageCard } from "./fixtures/hand";
import { logTowerDamage } from "../src/game/log-roll";
import bottle from "../src/game/apk-rage-settings.json" with {type:"json"};
import { chargedAttackDamage } from "../src/game/charge";
import { evo } from "../src/game/evolutions";

it.each(["log","rage"] as const)("levels %s hits and Crown Tower damage while preserving earlier replay damage", id => {
  const deck = [...STARTER_DECK];
  if (!deck.includes(id)) deck[0] = id;
  const levels = deckLevels(deck,{});
  const original = new Battle({deck,levels,ai:false,seed:39});
  for (const legacy of [false,true]) {
    const b = legacy ? new Battle({replay:{...original.exportReplay(),version:107,actions:[]}}) : original;
    b.players.blue.elixir = 10;
    expect(b.play("blue",stageCard(b,"blue",id),4,22).ok).toBe(true);
    const projectile=b.projectiles[0];
    expect(projectile.damage).toBe(legacy ? CARD_MAP[id].damage : levelAmount(id,levels[id]!,CARD_MAP[id].damage));
    const tower = id==="log" ? logTowerDamage : bottle.towerDamage;
    expect(projectile.towerDamage ?? tower).toBe(legacy ? tower : levelAmount(id,levels[id]!,tower));
  }
});

it("uses the source level on charged strikes and evolved shields", () => {
  const deck = [...STARTER_DECK];
  const others=deck.filter(id=>id!=="wizard" && id!=="dark-prince").slice(0,6);
  const cards = ["wizard" as const,"dark-prince" as const,...others];
  const levels=deckLevels(cards,{});
  const b=new Battle({deck:cards,levels,ai:false,evolution:"wizard",seed:23});
  b.players.blue.elixir=10;
  b.players.blue.evolutionCharge=evo.cycles.wizard;
  b.play("blue",stageCard(b,"blue","wizard"),5,22);
  b.play("blue",stageCard(b,"blue","dark-prince"),10,22);
  const wizard=b.entities.find(e=>e.card==="wizard")!;
  expect(wizard.shield).toBe(levelAmount("wizard",levels.wizard!,evo.shield));
  const prince=b.entities.find(e=>e.card==="dark-prince")!;
  prince.chargeDistance=10;
  expect(chargedAttackDamage(prince)).toBe(levelAmount("dark-prince",levels["dark-prince"]!,chargedAttackDamage(prince,107)));
});
