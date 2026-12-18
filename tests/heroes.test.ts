import { it, expect } from "vitest";
import { Battle } from "../src/game/engine";
import { heroes, type Hero } from "../src/game/heroes";
import { stageCard } from "./fixtures/hand";

it.each(Object.keys(heroes) as Hero[])(
  "deploys %s and spends exactly one Hero charge",
  (hero) => {
    const b = new Battle({ hero, ai: false, seed: 123 });
    b.players.blue.elixir = 10;
    expect(b.play("blue", stageCard(b, "blue", hero), 4, 22).ok).toBe(true);
    for (let i = 0; i < 65; i++) b.step();
    if (hero === "goblins") {
      for (const e of b.entities.filter((e) => e.hero)) b["hurt"](e, 10000);
      b.step();
    }
    const actor = b.abilityActor("blue", hero)!;
    expect(actor).toBeDefined();
    b.players.blue.elixir = 10;
    expect(b.activateAbility("blue", hero).ok).toBe(true);
    expect(b.players.blue.elixir).toBe(10 - heroes[hero].cost);
    expect(b.activateAbility("blue", hero).ok).toBe(false);
    for (let i = 0; i < 25; i++) b.step();
    expect(actor.triggerTick).toBeUndefined();
    expect(b.exportReplay().hero).toBe(hero);
    if (hero === "knight") expect(actor.shield).toBe(512);
    if (hero === "musketeer")
      expect(b.entities.some((e) => e.card === "cannon")).toBe(true);
    if (hero === "wizard") expect(actor.air).toBe(true);
    if (hero === "goblins")
      expect(
        b.entities.filter((e) => e.card === "goblins" && e.hp > 0),
      ).toHaveLength(4);
  },
);
