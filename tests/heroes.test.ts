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
    if (hero === "mega-minion") b["spawn"]("giant","red",4,10,false,0);
    for (let i = 0; i < (hero === "barbarian-barrel" ? 90 : 65); i++) b.step();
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
        b.entities.filter((e) => e.heroAppearance === "goblins" && e.hp > 0),
      ).toHaveLength(2);
  },
);

function dropBanner(legacy = false) {
  const game = new Battle({ hero:"goblins", ai:false, seed:123 });
  const b = legacy ? new Battle({replay:{...game.exportReplay(),version:111}}) : game;
  b.players.blue.elixir = 10;
  b.play("blue",stageCard(b,"blue","goblins"),4,22);
  for(let i=0;i<40;i++) b.step();
  for(const unit of b.entities.filter(e=>e.hero)) b["hurt"](unit,10000);
  const flag = b.abilityActor("blue","goblins")!;
  return {b,flag, troops:()=>b.entities.filter(e=>e.heroAppearance==="goblins" && e.hp>0)};
}

it("keeps the banner out of combat and honors late payment through the two staggered waves",()=>{
  const {b,flag,troops} = dropBanner();
  const {x,y}=flag;
  const enemy = b["spawn"]("knight","red",x,y,false,0);
  expect(b["validTarget"](enemy,flag)).toBe(false);
  b["hurt"](flag,10000,false,true);
  b["displace"](flag,{x:x-1,y},1);
  expect(flag.x).toBe(x);
  for(let i=0;i<146;i++) b.step();
  expect(enemy.target).not.toBe(flag.id);
  expect(b.activateAbility("blue","goblins").ok).toBe(true);
  for(let i=0;i<16;i++) b.step();
  expect(troops()).toHaveLength(1);
  expect(troops()[0].x).toBeCloseTo(x+1);
  expect(troops()[0].y).toBeCloseTo(y-0.5);
  expect(troops()[0].deploy).toBeGreaterThan(0.9);
  for(let i=0;i<6;i++) b.step();
  expect(troops()).toHaveLength(2);
  expect(troops()[1].x).toBeCloseTo(x-1);
  for(let i=0;i<10;i++) b.step();
  expect(flag.hp).toBe(0);
  for(const e of troops()) b["hurt"](e,10000);
  expect(b.abilityActor("blue","goblins")).toBeUndefined();
});

it("expires an unused banner and preserves the previous four reinforcements in replays",()=>{
  const {b,flag,troops}=dropBanner();
  for(let i=0;i<152;i++) b.step();
  expect(flag.hp).toBe(0);
  expect(troops()).toHaveLength(0);
  const old=dropBanner(true);
  expect(old.b.activateAbility("blue","goblins").ok).toBe(true);
  for(let i=0;i<18;i++) old.b.step();
  expect(old.troops()).toHaveLength(4);
});
