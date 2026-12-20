import { expect, it } from "vitest";
import { Battle, type Entity } from "../src/game/engine";
import { evo, type Evolution } from "../src/game/evolutions";
import type { Hero } from "../src/game/heroes";
import { stageCard } from "./fixtures/hand";

function step(b: Battle, count: number) {
  for (let i=0;i<count;i++) b.step();
}

function form(id: Evolution, legacy=false) {
  const game = new Battle({ evolution:id, seed:17, ai:false });
  const b = legacy ? new Battle({replay:{...game.exportReplay(),version:127}}) : game;
  b.players.blue.evolutionCharge = evo.cycles[id];
  b.players.blue.elixir = 10;
  expect(b.play("blue",stageCard(b,"blue",id),4,22).ok).toBe(true);
  const squad = b.entities.filter(v=>v.evolved);
  for (const v of squad) v.deploy=0;
  return { b, actor:squad[0], squad };
}

function hero(id: Hero) {
  const b = new Battle({hero:id, seed:17, ai:false});
  b.players.blue.elixir=10;
  b.play("blue",stageCard(b,"blue",id),4,22);
  const actor=b.entities.find(v=>v.hero===id)!;
  actor.deploy=0;
  b["resolveHero"](actor,id);
  return {b,actor};
}

function enemy(b: Battle, actor: Entity, distance=2) {
  const v=b["spawn"]("giant","red",actor.x,actor.y-distance,false,0);
  v.speed=0;
  return v;
}

it("pulses Battle Healer arrival and attack heals four times without healing buildings or herself",()=>{
  const b=new Battle({ai:false});
  const healer=b["spawn"]("battle-healer","blue",4,22,false,0.1);
  const knight=b["spawn"]("knight","blue",5,22,false,0);
  const tower=b.entities.find(v=>v.team==="blue" && !v.king)!;
  for (const v of [knight,healer,tower]) { v.hp-=500; v.speed=0; }
  tower.x=4; tower.y=23;
  step(b,5);
  expect(knight.hp).toBe(knight.maxHp-500);
  step(b,32);
  expect(knight.hp).toBe(knight.maxHp-500+4*51);
  expect(healer.hp).toBe(healer.maxHp-500);
  expect(tower.hp).toBe(tower.maxHp-500);
  b["releaseAttack"](healer,enemy(b,healer),healer.damage);
  healer.cooldown=10;
  step(b,32);
  expect(knight.hp).toBe(knight.maxHp-500+4*51+4*25);
});

it("applies the bear's damage and Crown Tower modifier only during Savage Survival",()=>{
  const {b,actor}=hero("berserker");
  const target=enemy(b,actor);
  const tower=b.entities.find(v=>v.team==="red")!;
  const hit=Math.floor(actor.damage*1.64);
  b["releaseAttack"](actor,target,actor.damage);
  b["releaseAttack"](actor,tower,actor.damage);
  expect(target.maxHp-target.hp).toBe(hit);
  expect(tower.maxHp-tower.hp).toBe(Math.floor(hit/4));
  b["hurt"](actor,actor.hp+1);
  expect(actor.hp).toBe(1);
  actor.heroUntil=0;
  b["releaseAttack"](actor,target,actor.damage);
  expect(target.maxHp-target.hp).toBe(hit+actor.damage);
});

it("starts a Hero Wizard vortex at the impact point even after landing",()=>{
  const {b,actor}=hero("wizard");
  actor.y=26;
  const target=enemy(b,actor,5);
  const side=enemy(b,actor,5);
  side.x+=3;
  b["releaseAttack"](actor,target,actor.damage);
  actor.air=false;
  actor.cooldown=10;
  expect(side.hp).toBe(side.maxHp);
  for(let i=0;i<40 && !b.areas.length;i++) b.step();
  expect(b.areas.find(a=>a.fireVortex)).toMatchObject({radius:4,duration:0.5});
  expect(side.hp).toBe(side.maxHp-43);
  expect(target.hp).toBe(target.maxHp-261-43);
});

it("releases four Hero Skeletons when the Tomb Queen falls",()=>{
  const {b}=hero("tombstone");
  const queen=b.entities.find(e=>e.heroQueen!==undefined)!;
  b["hurt"](queen,queen.hp);
  expect(b.entities.filter(e=>e.heroAppearance==="tombstone-skeleton" && e.deploy===0.5)).toHaveLength(4);
});

it("lets soldiers die before becoming spectral and removes spectrals with their general",()=>{
  const {b,actor,squad}=form("skeleton-army");
  expect(squad).toHaveLength(16);
  expect(actor).toMatchObject({hp:81,shield:81,range:1.6});
  expect(squad[1].invincibleUntil).toBeUndefined();
  b["hurt"](squad[1],1000);
  const ghost=b.entities.find(v=>v.spectral)!;
  expect(ghost).toMatchObject({hp:1,leader:actor.id,speed:1});
  b["hurt"](ghost,100);
  expect(ghost.hp).toBe(1);
  b["hurt"](actor,100);
  b["hurt"](actor,100);
  b.step();
  expect(ghost.hp).toBe(0);
  expect(squad[2].hp).toBeGreaterThan(0);
  expect(form("skeleton-army",true).squad[1].invincibleUntil).toBeDefined();
});

it("drops the first barrel at 75 percent and the other on destruction",()=>{
  const {b,actor}=form("skeleton-barrel");
  expect(actor.maxHp).toBe(665);
  const count=()=>b.entities.filter(v=>v.card==="skeletons").length;
  b["hurt"](actor,166);
  expect(count()).toBe(0);
  b["hurt"](actor,1);
  expect(count()).toBe(7);
  b["hurt"](actor,actor.hp);
  expect(count()).toBe(14);
});

it("only destroyed Wall Breaker barrels leave runners",()=>{
  const {b,squad}=form("wall-breakers");
  const target=enemy(b,squad[0],1);
  b["releaseAttack"](squad[0],target,302);
  expect(b.entities.some(v=>v.runner)).toBe(false);
  b["hurt"](squad[1],1000);
  expect(b.entities.find(v=>v.runner)).toMatchObject({hp:163,speed:2,deploy:1});
});

it("releases evolved Barbarians from a broken evolved ram",()=>{
  const {b,actor}=form("battle-ram");
  b["hurt"](actor,actor.hp);
  expect(b.entities.filter(v=>v.card==="barbarians" && v.evolved)).toHaveLength(2);
});

it("delays the Witch's healing until the soul reaches its owner",()=>{
  const {b,actor}=form("witch");
  actor.hp-=200;
  const hp=actor.hp;
  const skeleton=b["spawn"]("skeletons","blue",4,21,false,0);
  skeleton.witchId=actor.id;
  b["hurt"](skeleton,100);
  step(b,29);
  expect(actor.hp).toBe(hp);
  step(b,2);
  expect(actor.hp).toBe(hp+153);
});

it("grounds a flying target only when the independent net connects",()=>{
  const {b,actor}=form("hunter");
  actor.formAt=0;
  actor.cooldown=20;
  const victim=b["spawn"]("baby-dragon","red",actor.x,actor.y-3,false,0);
  victim.speed=0;
  b.step();
  expect(b.projectiles.some(p=>p.net)).toBe(true);
  expect(victim.air).toBe(true);
  step(b,26);
  expect(victim.air).toBe(false);
  expect(victim.stun).toBeGreaterThan(2);
});

it("releases the cage's only captive when the cage dies",()=>{
  const {b,actor}=form("goblin-cage");
  const one=enemy(b,actor,1);
  const two=enemy(b,actor,2.5);
  b.step();
  expect(one.capturedBy).toBe(actor.id);
  expect(two.capturedBy).toBeUndefined();
  step(b,13);
  expect(one.hp).toBe(one.maxHp-366);
  b["hurt"](actor,actor.hp);
  expect(one.capturedBy).toBeUndefined();
});

it("uses the two barrage rows and their three impact times",()=>{
  const {b}=form("cannon");
  b.step();
  const shots=b.projectiles.filter(p=>p.style==="cannon");
  expect(shots).toHaveLength(9);
  expect(shots.map(p=>p.tx)).toEqual([1.5,6.5,11.5,16.5,1,5,9,13,17]);
  expect(new Set(shots.map(p=>p.delay))).toEqual(new Set([1.1,1.2,1.3]));
  expect(shots[0]).toMatchObject({damage:261,towerDamage:53,air:true});
});

it("stops stunning and hitting towers on the extra Electro Dragon bounces",()=>{
  const {b,actor}=form("electro-dragon");
  const one=enemy(b,actor,3), two=enemy(b,actor,4);
  const tower=b.entities.find(v=>v.team==="red")!;
  tower.x=one.x+0.2; tower.y=one.y;
  b["releaseAttack"](actor,one,actor.damage);
  const p=b.projectiles[0];
  p.chainCount=2;
  b["chainHit"](p,one);
  const bounce=b.projectiles.at(-1)!;
  expect(bounce).toMatchObject({damage:64,target:two.id,chainCount:3});
  b["chainHit"](bounce,two);
  expect(two.stun).toBe(0);
  expect(b.projectiles.at(-1)!.target).toBe(one.id);
});

it("fires a rocket before spawning the five Firecracker fragments",()=>{
  const {b,actor}=form("firecracker");
  const v=enemy(b,actor,4);
  actor.cooldown=10;
  b["releaseAttack"](actor,v,actor.damage);
  expect(b.projectiles.filter(p=>p.burst)).toHaveLength(1);
  const rocket = b.projectiles.find(p => p.burst)!;
  expect(b["audioProjectiles"].has(rocket.id)).toBe(true);
  expect(v.hp).toBe(v.maxHp);
  for(let i=0;i<30 && !b.areas.length;i++) b.step();
  expect(b.projectiles.filter(p=>p.pellet)).toHaveLength(5);
  expect(b["audioProjectiles"].has(rocket.id)).toBe(false);
  expect(b.areas.some(a=>a.sparks && a.radius===2.5)).toBe(true);
});

it("uses Mirror's level for the central and fragment Firecracker sparks", () => {
  const b = new Battle({ ai: false, seed: 17, evolution: "firecracker",
    deck: ["firecracker", "mirror", "knight", "skeletons", "goblins", "bats", "arrows", "archers"],
    levels: { firecracker: 1, mirror: 16, knight: 1, skeletons: 1, goblins: 1, bats: 1, arrows: 1, archers: 1 },
  });
  const actor = b["spawn"]("firecracker", "blue", 4, 22, false, 0, { boosted: true });
  actor.evolved = true;
  actor.cooldown = 10;
  const v = enemy(b, actor, 4);
  b["releaseAttack"](actor, v, actor.damage);
  step(b, 60);
  const sparks = b.areas.filter(a => a.sparks);
  expect(sparks.length).toBeGreaterThan(1);
  // Base 5 at the copied level (17) uses 450% power.
  expect(new Set(sparks.map(a => a.sparks!.damage))).toEqual(new Set([22]));
});

it("sweeps up a second troop beyond the original Snowball landing area",()=>{
  const {b}=form("giant-snowball");
  for (const tower of b.entities) tower.cooldown=60;
  const p=b.projectiles[0];
  const a=b["spawn"]("giant","red",p.tx,p.ty,false,0);
  const v=b["spawn"]("giant","red",p.tx,p.ty-4,false,0);
  a.speed=v.speed=0;
  for(let i=0;i<100 && !a.snowball;i++) b.step();
  expect(a.snowball).toBeDefined();
  expect(v.hp).toBe(v.maxHp);
  step(b,28);
  expect(v.hp).toBe(v.maxHp-p.damage);
  expect(a.hp).toBe(a.maxHp-p.damage);
  expect(a.snowball).toBeUndefined();
  expect(a.slow).toBeDefined();
});
