import { expect,it } from "vitest";
import { Battle } from "../src/game/engine";
import { stageCard } from "./fixtures/hand";
import { cardDetails } from "../src/ui/card-details";
import { collectionStats } from "../src/ui/upgrade-stats";
import type { ExtraSpell } from "../src/game/extra-spells";

function field(card:ExtraSpell, archived=false) {
  const game=new Battle({ai:false,seed:31});
  const b=archived ? new Battle({replay:{...game.exportReplay(),version:123}}) : game;
  b.players.blue.elixir=10;
  expect(b.play("blue",stageCard(b,"blue",card),9,10).ok).toBe(true);
  const spawn=(id:"knight"|"mega-minion"|"giant"="knight", x=9)=>{
    const e=b["spawn"](id,"red",x,10,false,0);
    e.speed=0;
    e.cooldown=100;
    return e;
  };
  function until(tick:number) {while (b.tick<tick) b.step();}
  return {b,spawn,until};
}

it("recounts Void targets at 1.5, 2.5 and 3.5 seconds with a separate half-second outro delay",()=>{
  const {b,spawn,until}=field("void");
  const one=spawn("giant");
  until(44);
  expect(one.hp).toBe(one.maxHp);
  until(45);
  expect(one.maxHp-one.hp).toBe(696);
  spawn("knight",7.5);
  until(75);
  expect(one.maxHp-one.hp).toBe(696+307);
  for(const x of [8,9,10]) spawn("mega-minion",x);
  until(105);
  expect(one.maxHp-one.hp).toBe(696+307+153);
  expect(b.events.filter(e=>e.voidPulse).at(-1)?.voidPulse?.exitDelay).toBeCloseTo(0.5);
  until(120);
  expect(b.areas).toHaveLength(0);
  expect(one.maxHp-one.hp).toBe(1156);
});

it("keeps earlier Void timing and a single Vines hit on archived battles",()=>{
  const old=field("void",true),vine=field("vines",true);
  const target=old.spawn(), trapped=vine.spawn();
  old.until(30);
  vine.until(75);
  expect(target.maxHp-target.hp).toBe(696);
  expect(trapped.maxHp-trapped.hp).toBe(153);
});

it("keeps a second Vines hit on each grounded target after the field expires",()=>{
  const {b,spawn,until}=field("vines");
  const units=[spawn("giant"),spawn("knight",7.4),spawn("mega-minion",10.5)];
  until(42);
  expect(b.areas).toHaveLength(0);
  expect(units.map(e=>e.maxHp-e.hp)).toEqual([153,153,153]);
  expect(units[2].air).toBe(false);
  until(57);
  expect(units.map(e=>e.maxHp-e.hp)).toEqual([306,153,153]);
  until(72);
  expect(units.map(e=>e.maxHp-e.hp)).toEqual([306,306,306]);
  until(102);
  expect(units[2].air).toBe(true);
});

it("curses entrants between damage pulses and stops transforming after 100ms outside",()=>{
  const {b,spawn,until}=field("goblin-curse");
  const left=spawn("knight",14), inside=spawn("mega-minion",14);
  until(9);
  left.x=8;
  inside.x=10;
  until(12);
  expect(left.maxHp-left.hp).toBe(35);
  left.x=14;
  until(18);
  b["hurt"](left,99999);
  b["hurt"](inside,99999);
  until(19);
  const goblins=b.entities.filter(e=>e.card==="goblins");
  expect(goblins).toHaveLength(1);
  expect(goblins[0].team).toBe("blue");
});

it("applies Earthquake slow on the next scan and caps it at the source lifetime",()=>{
  const {b,spawn,until}=field("earthquake");
  const e=spawn("knight",15);
  until(11);
  e.x=9;
  until(12);
  expect(e.quakeUntil).toBeGreaterThan(b.time);
  expect(e.maxHp-e.hp).toBe(0);
  until(30);
  expect(e.maxHp-e.hp).toBe(81);
  until(90);
  expect(e.maxHp-e.hp).toBe(162);
  expect(e.quakeUntil).toBeCloseTo(b.time);
});

it("quotes the per-target and tower values used by the field clocks",()=>{
  const rows=(card:ExtraSpell)=>Object.fromEntries(cardDetails(card).stats.map(s=>[s.label,s.value]));
  expect(rows("void")).toMatchObject({"First strike":"1.5 s","One target":"696 / 97","5+ targets":"153 / 35"});
  expect(rows("vines")).toMatchObject({"Hits per target":"2","Snare duration":"2 s"});
  expect(rows("barbarian-barrel")).toMatchObject({"Rolling range":"4.5 tiles","Width":"2.6 tiles"});
  expect(Object.fromEntries(collectionStats("earthquake",11,false))).toMatchObject({"Tower damage per hit":48,"Building damage per hit":286});
});
