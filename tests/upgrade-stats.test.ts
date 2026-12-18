import { it, expect } from "vitest";
import { CARDS, STARTER_DECK } from "../src/game/cards";
import { deckLevels } from "../src/game/battle-levels";
import { Battle } from "../src/game/engine";
import { upgradeStats } from "../src/ui/upgrade-stats";
import { stageCard } from "./fixtures/hand";
import config from "../src/game/apk-collection.json" with { type: "json" };

it("shows only stat increases attainable on the rarity curve", () => {
  const noStats = [];
  for (const c of CARDS) {
    const {first,steps} = config.upgrades[c.rarity];
    if(!upgradeStats(c.id,first,false).length) noStats.push(c.id);
    for(let i=0; i<steps.length;i++) {
      const changes = upgradeStats(c.id,first+i,true);
      expect(changes.every(row=>row.before>0 && row.after>row.before && Number.isInteger(row.after)),c.id).toBe(true);
    }
  }
  expect(noStats).toEqual(["mirror"]);
});

it("matches the upgraded Knight body and shield at each collection level", () => {
  for(let i=0; i<15; i++) {
    const rows = upgradeStats("knight", i+1, true);
    const b = new Battle({ai:false,hero:"knight",levels:deckLevels(STARTER_DECK,{knight:i+1})});
    b.players.blue.elixir = 10;
    b.play("blue",stageCard(b,"blue","knight"),4,22);
    const knight=b.entities.find(e=>e.hero)!;
    b["resolveHero"](knight,"knight");
    expect(rows.map(r=>r.after)).toEqual([knight.maxHp,knight.damage,knight.shield]);
  }
});
