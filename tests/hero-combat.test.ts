import { pendingKingPackets } from "../src/game/king-defense";
import { createWindupHealth } from "../src/game/windup-health";
import { projectAreaFrames } from "../src/game/tornado-pull";
import { projectileDamagePackets } from "../src/game/projectile-impacts";
import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { collectionStats } from "../src/ui/upgrade-stats";
import { deckLevels } from "../src/game/battle-levels";
import { STARTER_DECK } from "../src/game/cards";
import { chargedAttackDamage } from "../src/game/charge";
import type { Hero } from "../src/game/heroes";
import { stageCard } from "./fixtures/hand";

function deploy(hero: Hero, upgrades?: number, legacy = false) {
  const deck = [...STARTER_DECK];
  if (!deck.includes(hero)) deck[0] = hero;
  const levels = upgrades === undefined ? undefined : deckLevels(deck, { [hero]: upgrades });
  const game = new Battle({ hero, deck, levels, seed: 123, ai: false });
  const b = legacy ? new Battle({replay: {...game.exportReplay(), version:106}}) : game;
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b,"blue",hero), 4,22).ok).toBe(true);
  for (let i=0; i<40; i++) b.step();
  const actor = b.abilityActor("blue", hero)!;
  const cast = () => b["resolveHero"](actor, hero);
  return { b, actor, cast };
}

it("previews Hero deployments and tower hits at the same level as ranked combat", () => {
  for (const upgrades of [0, 1, 4]) {
    const musketeer = deploy("musketeer", upgrades);
    const { actor, b } = musketeer;
    const victim = b["spawn"]("knight", "red", actor.x, actor.y - 1, false, 0);
    const hp = victim.hp;
    musketeer.cast();
    const turret = b.entities.find(e => e.heroAppearance === "musketeer-turret")!;
    expect(Object.fromEntries(collectionStats("musketeer", actor.battleLevel!, "hero"))).toMatchObject({
      "Turret hitpoints": turret.maxHp, "Turret damage": turret.damage, "Turret deploy damage": hp - victim.hp,
    });

    const siege = deploy("bowler", upgrades);
    const tower = siege.b.entities.find(e => e.kind === "tower" && e.team === "red" && !e.king)!;
    siege.actor.x = tower.x;
    siege.actor.y = tower.y + 10;
    siege.cast();
    siege.b["releaseAttack"](siege.actor, tower, siege.actor.damage);
    const shot = siege.b.projectiles[0];
    expect(Object.fromEntries(collectionStats("bowler", siege.actor.battleLevel!, "hero"))).toMatchObject({
      "Siege damage": shot.damage, "Siege tower damage": shot.towerDamage,
    });

    const surge = deploy("electro-wizard", upgrades);
    const king = surge.b.entities.find(e => e.king && e.team === "red")!;
    Object.assign(king, { x: surge.actor.x, y: surge.actor.y - 3, cooldown: 100 });
    surge.cast();
    for (let i = 0; i < 6; i++) surge.b.step();
    const stats = Object.fromEntries(collectionStats("electro-wizard", surge.actor.battleLevel!, "hero"));
    expect(king.maxHp - king.hp).toBe(2 * stats["Tower damage per beam"]);
  }
});

it("applies the Knight level curve and separate taunt and shield clocks", () => {
  for (const legacy of [true,false]) {
    const { b,actor,cast } = deploy("knight",0,legacy);
    const enemy = b["spawn"]("knight","red",actor.x,actor.y-3,false,0);
    cast();
    expect(actor.shield).toBe(legacy ? 512 : 200);
    expect(actor.heroUntil! - b.time).toBeCloseTo(5);
    expect(enemy.taunt).toBe(actor.id);
    expect(enemy.tauntUntil! - b.time).toBeCloseTo(legacy ? 1.1 : 4);
  }
});

it("turret targets flyers, decays on its own clock and respects upgrades", () => {
  const {b,cast} = deploy("musketeer");
  cast();
  const turret = b.entities.find(e=>e.heroAppearance==="musketeer-turret")!;
  expect(turret).toMatchObject({maxHp:1536,damage:148,interval:0.5,lifetime:10});
  const bat = b["spawn"]("bats","red",turret.x,turret.y-2,false,0);
  expect(b["validTarget"](turret,bat)).toBe(true);
  for(let i=0;i<50;i++) b.step();
  expect(bat.hp).toBeLessThanOrEqual(0);
  while (b.time < 13) b.step();
  expect(turret.hp).toBeLessThanOrEqual(0);
  const lower = deploy("musketeer",0);
  lower.cast();
  const basic = lower.b.entities.find(e=>e.heroAppearance==="musketeer-turret")!;
  expect(basic.damage).toBeLessThan(turret.damage);
  expect(basic.maxHp).toBeLessThan(turret.maxHp);
});

it("keeps the Rhino fighting after a building hit and charges with its own damage", () => {
  const {b,actor,cast} = deploy("dark-prince");
  const tower = b.entities.find(e=>e.team==="red" && e.kind==="tower")!;
  actor.x=tower.x;
  actor.y=tower.y+1;
  const before = tower.hp;
  cast();
  expect(tower.hp).toBe(before);
  const mount = b.entities.find(e=>e.heroMount)!;
  expect(mount).toMatchObject({damage:179,interval:1.6,range:0.8});
  const hit = chargedAttackDamage({...mount,chargeDistance:10});
  expect(hit).toBe(358);
  b["releaseAttack"](mount,tower,hit);
  expect(before-tower.hp).toBe(hit);
  expect(mount.hp).toBeGreaterThan(0);
});

it("ends the snowman's freeze without an Ice Golem death blast", () => {
  const {b,actor,cast} = deploy("ice-wizard");
  const enemy = b["spawn"]("knight","red",actor.x,actor.y-1,false,0);
  b["markCold"](actor,enemy,2.5);
  cast();
  for(let i=0;i<5;i++) b.step();
  const snowman=b.entities.find(e=>e.heroAppearance==="ice-wizard-snowman")!;
  expect(snowman.fadeAt! - b.time).toBeCloseTo(5);
  expect(enemy.frozenBy).toBe(snowman.id);
  const hp=enemy.hp;
  b["hurt"](snowman,10000);
  b.step();
  expect(enemy.frozenBy).toBeUndefined();
  expect(enemy.slow?.remaining).toBeCloseTo(2-1/30);
  expect(enemy.hp).toBe(hp);
  expect(b.areas.some(a=>a.card==="ice-golem")).toBe(false);
});

it("Stone Swish stays planted through the cast and reacquires at siege range", () => {
  const {b,actor} = deploy("bowler");
  const {x,y,range,sightRange,speed,interval}=actor;
  const enemy=b["spawn"]("cannon","red",x,y-10,false,0);
  b.players.blue.elixir=10;
  expect(b.activateAbility("blue","bowler").ok).toBe(true);
  expect(b.players.blue.elixir).toBe(8);
  for (let i=0;i<75;i++) b.step();
  expect(actor).toMatchObject({x,y,speed:0,range:11.5,sightRange:11.5});
  expect(actor.interval).toBeCloseTo(2.5/1.3);
  expect(b.projectiles.some(p=>p.source===actor.id)).toBe(false);
  for (let i=0;i<20;i++) b.step();
  const shot=b.projectiles.find(p=>p.source===actor.id)!;
  expect(shot).toMatchObject({tx:enemy.x,ty:enemy.y,damage:384,towerDamage:192,splash:2,
    fromHeight:4,air:false,homing:false});
  expect(shot.speed).toBeCloseTo(400/60);
  expect(actor).toMatchObject({x,y});
  for (let i=0;i<140;i++) b.step();
  expect(actor.siege).toBeUndefined();
  expect(actor).toMatchObject({range,sightRange,speed,interval});
});

it("siege hits only its landing area, including half damage to the tower", () => {
  const {b,actor,cast}=deploy("bowler");
  const tower=b.entities.find(e=>e.team==="red" && e.kind==="tower" && !e.king)!;
  actor.x=tower.x;
  actor.y=tower.y+10;
  cast();
  const lane=b["spawn"]("knight","red",actor.x,actor.y-5,false,0);
  const nearby=b["spawn"]("knight","red",tower.x+1,tower.y,false,0);
  const bat=b["spawn"]("bats","red",tower.x,tower.y,false,0);
  b["releaseAttack"](actor,tower,actor.damage);
  const victims=[tower,nearby,lane,bat];
  const before=victims.map(e=>e.hp);
  expect(victims.map(e=>projectileDamagePackets(e,b.projectiles).reduce((n,p)=>n+p.damage,0)))
    .toEqual([192,384,0,0]);
  for(let i=0;i<50;i++) b["updateProjectiles"]();
  expect(victims.map((e,i)=>before[i]-e.hp)).toEqual([192,384,0,0]);
  lane.y=actor.y-2.5;
  b["releaseAttack"](actor,lane,actor.damage);
  expect(b.projectiles[0]).toMatchObject({fromHeight:0,arc:2,y:actor.y-2});
});

it("keeps rolling attacks on older Bowler replays", () => {
  const {actor,cast}=deploy("bowler",undefined,true);
  cast();
  expect(actor.siege).toBeUndefined();
  expect(actor.range).toBe(8);
  expect(actor.interval).toBe(1.25);
});

it("cooks Breakfast Boost from elapsed time and successful strikes, then locks at payment", () => {
  const { b, actor } = deploy("mini-pekka");
  const victim = b["spawn"]("giant","red",actor.x,actor.y-0.5,false,0);
  actor.age = 7;
  expect(b.breakfastBoost(actor)).toBe(1);
  b["releaseAttack"](actor,victim,actor.damage);
  b["releaseAttack"](actor,victim,actor.damage);
  expect(b.breakfastBoost(actor)).toBe(2);
  actor.age = 28.9;
  actor.hp -= 400;
  expect(b.activateAbility("blue","mini-pekka").ok).toBe(true);
  expect(actor.breakfastLevels).toBe(2);
  victim.hp = 0;
  for (let n=0;n<8;n++) b.step();
  expect(actor.battleLevel).toBe(13);
  expect(actor.maxHp-actor.hp).toBe(280);
  expect(actor.damage).toBe(Math.round(755*256/212));
  expect(b.activateAbility("blue","mini-pekka").ok).toBe(false);
});

it("uses the extended Rare curve and caps Breakfast Boost at its last entry", () => {
  for (const [age,gain] of [[22.95,1],[23,2],[45,3],[67,5]]) {
    const {b,actor,cast}=deploy("mini-pekka",0);
    actor.age=age;
    expect(b.breakfastBoost(actor)).toBe(gain);
    cast();
    expect(actor.battleLevel).toBe(3+gain);
    expect(actor.hp).toBe(actor.maxHp);
  }
  const {actor,cast}=deploy("mini-pekka",13);
  actor.age=70;
  cast();
  expect(actor.battleLevel).toBe(20);
  expect(actor.damage).toBe(Math.round(755*495/212));
  const old=deploy("mini-pekka",undefined,true);
  old.actor.age=15;
  old.cast();
  expect(old.actor.damage).toBe(Math.floor(755*1.1**5));
});

it("leaves a stationary decoy, briefly vanishes and retreats before recovering", () => {
  const {b,actor} = deploy("magic-archer");
  actor.x=9;
  const {x,y} = actor;
  expect(b.activateAbility("blue","magic-archer").ok).toBe(true);
  const step = (count:number) => { for(let i=0;i<count;i++) b.step(); };
  step(9);
  const dummy = b.entities.find(e=>e.heroAppearance==="magic-archer-decoy")!;
  expect(dummy).toMatchObject({damage:0,speed:0,maxHp:271,radius:0.335});
  expect(dummy.deploy).toBeGreaterThan(0.9);
  expect(actor.invisibleUntil).toBeUndefined();
  step(2);
  expect(actor.invisibleUntil).toBeGreaterThan(b.time);
  step(2);
  expect(actor.y).toBeCloseTo(y+3.5,1);
  step(40);
  expect(dummy.x).toBeCloseTo(x,1);
  expect(dummy.y).toBeCloseTo(y,1);
  expect(dummy.target).toBeNull();
  b["hurt"](dummy,10);
  const hit = dummy.decoyHitAt;
  expect(hit).toBe(b.time);
  step(2);
  b["hurt"](dummy,10);
  expect(dummy.decoyHitAt).toBe(hit);
  actor.speed=0;
  step(168);
  expect(dummy.hp).toBe(0);
  expect(actor.triple).toBeUndefined();
});

it("sweeps three parallel lanes once per body with matching flight predictions", () => {
  const {b,actor,cast} = deploy("magic-archer");
  actor.x=9; actor.y=27;
  cast();
  const targets = [[9,26],[9,20],[10.5,16],[7.5,15],[9,12]].map(([x,y],i)=>{
    const v=b["spawn"](i===2?"mega-minion":"knight","red",x,y,false,0);
    v.radius=0.3;
    return v;
  });
  b["releaseAttack"](actor,targets[1],actor.damage);
  expect(b.projectiles.map(p=>[p.x,p.tx,p.ty,p.damage,p.speed])).toEqual([
    [7.5,7.5,13.5,46,1000/60],[9,9,13.5,46,1100/60],[10.5,10.5,13.5,46,1000/60],
  ]);
  const packets=targets.map(v=>projectileDamagePackets(v,b.projectiles));
  expect(packets.map(hits=>hits.map(hit=>hit.damage))).toEqual([[46],[46],[46],[46],[]]);
  for(let tick=1;tick<=26;tick++) {
    b["updateProjectiles"]();
    targets.forEach((v,i)=>expect(v.maxHp-v.hp).toBe(packets[i].filter(p=>p.step<=tick).length*46));
  }
  expect(b.projectiles).toHaveLength(0);
  b["releaseAttack"](actor,targets[1],actor.damage);
  expect(b.projectiles).toHaveLength(1);
  expect(b.projectiles[0]).toMatchObject({damage:135,arrowRadius:0.25,ty:16});
});

it("retains the attacking decoy and instant fan for earlier replays",()=>{
  const {b,actor,cast}=deploy("magic-archer",undefined,true);
  cast();
  expect(b.entities.find(e=>e.heroAppearance==="magic-archer")?.damage).toBe(46);
  const target=b["spawn"]("knight","red",actor.x,actor.y-2,false,0);
  b["releaseAttack"](actor,target,actor.damage);
  expect(target.hp).toBeLessThan(target.maxHp);
  expect(b.projectiles).toHaveLength(0);
});

it("Snowstorm follows its caster, slows between hits and survives death at the last position", () => {
  const { b, actor, cast } = deploy("ice-golem");
  const enemy = b["spawn"]("mega-minion","red",actor.x+3,actor.y,false,0);
  const tower = b.entities.find(e=>e.kind==="tower" && !e.king && e.team==="red")!;
  Object.assign(tower,{x:actor.x,y:actor.y-3});
  cast();
  const field = b.areas.find(a=>a.storm)!;
  expect(field).toMatchObject({duration:3,radius:4,storm:{damage:69,towerDamage:5}});
  const tick = () => b["updateAreas"]();
  tick();
  expect(enemy.hp).toBe(enemy.maxHp-69);
  expect(tower.hp).toBe(tower.maxHp-5);
  actor.x += 6;
  const late = b["spawn"]("knight","red",actor.x+3,actor.y,false,0);
  tick();
  expect(field.x).toBe(actor.x);
  expect(late.slow).toBeUndefined();
  tick();
  expect(late.slow?.remaining).toBeCloseTo(2-1/30);
  actor.y -= 1;
  b["hurt"](actor,10000);
  expect(field.y).toBe(actor.y);
  expect(b.areas.some(a=>a.card==="ice-golem"&&!a.storm)).toBe(true);
  for(let i=3;i<45;i++) tick();
  expect(late.hp).toBe(late.maxHp);
  tick();
  expect(late.hp).toBe(late.maxHp-69);
  for(let i=46;i<90;i++) tick();
  expect(b.areas).not.toContain(field);
  expect(tower.hp).toBe(tower.maxHp-5);
  expect(late.hp).toBe(late.maxHp-69);
});

it("projects both Snowstorm hits and retains the old replay pulse", () => {
  const { b,actor,cast } = deploy("ice-golem");
  const enemy = b["spawn"]("knight","red",actor.x+3,actor.y,false,0);
  enemy.hp = 100;
  cast();
  const frames = projectAreaFrames(enemy,b.areas,50);
  const survival = createWindupHealth([],b.entities).survival(enemy,frames,b.areas);
  expect(survival[44].afterAlive).toBe(true);
  expect(survival[45].afterAlive).toBe(false);
  const old = deploy("ice-golem",undefined,true);
  const victim = old.b["spawn"]("knight","red",old.actor.x+3,old.actor.y,false,0);
  old.cast();
  old.b.step();
  expect(victim.hp).toBe(victim.maxHp-84);
  expect(old.b.areas).toHaveLength(0);
});

it("refunds Wild Whirlwind once if Valkyrie dies while seeking an active ground target", () => {
  const {b,actor} = deploy("valkyrie");
  b.players.blue.elixir = 6;
  b["spawn"]("mega-minion","red",actor.x,actor.y-2,false,0);
  const inactive = b["spawn"]("knight","red",actor.x,actor.y-2,false,0);
  inactive.active = false;
  expect(b.activateAbility("blue","valkyrie").ok).toBe(true);
  expect(b.players.blue.elixir).toBe(3);
  expect(b.activateAbility("blue","valkyrie").ok).toBe(false);
  for(let i=0;i<6;i++) b.step();
  expect(actor.spinTicks).toBeUndefined();
  const balance = b.players.blue.elixir;
  b["hurt"](actor,10000);
  b["hurt"](actor,10000);
  expect(b.players.blue.elixir).toBeCloseTo(balance+3);
});

it("runs into range before spinning, applies resistance on delivery and consumes the payment", () => {
  const {b,actor} = deploy("valkyrie");
  const target = b["spawn"]("knight","red",actor.x,actor.y-5.6,false,0);
  target.speed=0;
  b.players.blue.elixir = 5;
  b.activateAbility("blue","valkyrie");
  expect(actor.whirlwindPaidAt).toBe(b.tick);
  b["hurt"](actor,100);
  expect(actor.hp).toBe(actor.maxHp-100);
  const start = actor.y;
  for(let i=0;i<6;i++) b.step();
  expect(actor.spinTicks).toBeGreaterThan(0);
  expect(start-actor.y).toBeLessThan(1);
  expect(target.hp).toBe(target.maxHp);
  b["hurt"](actor,100);
  expect(actor.hp).toBe(actor.maxHp-185);
  const balance=b.players.blue.elixir;
  b["hurt"](actor,10000);
  expect(b.players.blue.elixir).toBe(balance);
});

it("lands fourteen ground hits with separate Crown Tower damage then recovers for 400 ms", () => {
  const {b,actor,cast} = deploy("valkyrie");
  actor.speed=0;
  for (const e of b.entities) if (e.kind==="tower") e.cooldown=100;
  const tower=b.entities.find(e=>e.kind==="tower" && !e.king && e.team==="red")!;
  Object.assign(tower,{x:actor.x,y:actor.y-2,cooldown:100});
  const ground=b["spawn"]("giant","red",actor.x+2,actor.y,false,0);
  const air=b["spawn"]("mega-minion","red",actor.x+2,actor.y,false,0);
  ground.speed=air.speed=0;
  air.cooldown=100;
  cast();
  for (let i=0;i<105;i++) b.step();
  expect(air.hp).toBe(air.maxHp);
  expect(ground.hp).toBe(ground.maxHp-14*97);
  expect(tower.hp).toBe(tower.maxHp-14*48);
  b.step();
  expect(actor.spinTicks).toBeUndefined();
  expect(actor.castUntil).toBe(b.tick+12);
  b["hurt"](actor,100);
  expect(actor.hp).toBe(actor.maxHp-100);
});

it("Surging Strikes buffs twin beams without a second deployment blast", () => {
  const {b,actor}=deploy("electro-wizard");
  for (const tower of b.entities) if (tower.kind==="tower") tower.cooldown=100;
  const spawn=(dx:number)=>{
    const body=b["spawn"]("knight","red",actor.x+dx,actor.y-2,false,0);
    body.speed=0;
    return body;
  };
  const first=spawn(0), second=spawn(2), third=spawn(-2.2);
  b.players.blue.elixir=5;
  expect(b.activateAbility("blue","electro-wizard").ok).toBe(true);
  expect(b.players.blue.elixir).toBe(3);
  for(let i=0;i<8;i++) b.step();
  expect(actor.interval).toBeCloseTo(0.5);
  for(const v of [first,second,third]) {
    expect(v.hp).toBe(v.maxHp);
    expect(v.stun).toBe(0);
  }
  for(let i=0;i<11;i++) b.step();
  expect(first.hp).toBe(first.maxHp-128);
  expect(second.hp).toBe(second.maxHp-128);
  expect(second.stun).toBeGreaterThan(0.55);
  expect(third.stun).toBe(0);
  third.x=actor.x-1.2;
  for(let i=0;i<15;i++) b.step();
  expect(second.hp).toBe(second.maxHp-256);
  expect(third.hp).toBe(third.maxHp);
  for(let i=0;i<65;i++) b.step();
  expect(actor.interval).toBe(1.8);
  expect(actor.surgeTarget).toBeUndefined();
});

it("surged single-target Crown damage agrees with the King forecast",()=>{
  const {b,actor,cast}=deploy("electro-wizard");
  const king=b.entities.find(e=>e.king && e.team==="red")!;
  Object.assign(king,{x:actor.x,y:actor.y-3,cooldown:100});
  cast();
  b.step();
  expect(actor.pendingAttack).toMatchObject({damage:128,surge:true});
  const packets=pendingKingPackets(actor,king,{releaseStep:5,position:actor},0,b.entities);
  expect(packets.map(p=>p.damage)).toEqual([64,64]);
  for(let i=0;i<5;i++) b.step();
  expect(king.hp).toBe(king.maxHp-128);
});

it("keeps the activation blast in pre-surge replays",()=>{
  const {b,actor,cast}=deploy("electro-wizard",undefined,true);
  const victim=b["spawn"]("knight","red",actor.x,actor.y-2,false,0);
  cast();
  expect(victim.hp).toBe(victim.maxHp-192);
  expect(victim.stun).toBe(1);
});

it("applies the deployment Zap once and opens immediately only on close targets",()=>{
  for(const distance of [2,4.9]) {
    const deck=[...STARTER_DECK];
    deck[0]="electro-wizard";
    const b=new Battle({hero:"electro-wizard",deck,ai:false,seed:123});
    b.players.blue.elixir=10;
    b.play("blue",stageCard(b,"blue","electro-wizard"),4,22);
    const actor=b.entities.find(e=>e.hero==="electro-wizard")!;
    const target=b["spawn"]("knight","red",4,22-distance,false,0);
    target.speed=0;
    for(const tower of b.entities) if(tower.kind==="tower") tower.cooldown=100;
    for(let i=0;i<50 && actor.deploy>0;i++) b.step();
    expect(target.hp).toBe(target.maxHp-(distance===2?192:0));
    b.step();
    expect(target.hp).toBe(target.maxHp-(distance===2?192+234:0));
    expect(!!actor.pendingAttack).toBe(distance!==2);
  }
});

it("holds Heroic Hurl until a troop arrives and returns the payment if Giant falls first",()=>{
  const {b,actor}=deploy("giant");
  b.players.blue.elixir=5;
  b["spawn"]("cannon","red",actor.x,actor.y-2,false,0);
  b.activateAbility("blue","giant");
  for(let i=0;i<10;i++) b.step();
  expect(actor.hurlPending).toBe(true);
  const after=b.players.blue.elixir;
  b["hurt"](actor,10000);
  expect(b.players.blue.elixir).toBeCloseTo(after+2);
});

it("prioritizes shielded health and finishes Heroic Hurl after Giant dies",()=>{
  const {b,actor}=deploy("giant");
  for(const tower of b.entities) if (tower.kind==="tower") tower.cooldown=100;
  actor.speed=0;
  b.activateAbility("blue","giant");
  const flyer=b["spawn"]("mega-minion","red",actor.x,actor.y-2,false,0);
  const target=b["spawn"]("knight","red",actor.x+2,actor.y,false,0);
  const splash=b["spawn"]("knight","red",16.3,actor.y,false,0);
  const flying=b["spawn"]("mega-minion","red",16,actor.y,false,0);
  for(const v of [flyer,target,splash,flying]) { v.speed=0; v.cooldown=100; }
  target.hp=500;
  target.shield=400;
  flyer.hp=800;
  b.step();
  expect(actor.hurlPending).toBeUndefined();
  expect(target.hurl?.caster).toBe(actor.id);
  expect(flyer.hurl).toBeUndefined();
  const balance=b.players.blue.elixir;
  b["hurt"](actor,10000);
  expect(b.players.blue.elixir).toBe(balance);
  for(let i=0;i<11;i++) b.step();
  expect(target.stun).toBe(0);
  b.step();
  expect(target.stun).toBeCloseTo(2-1/30);
  for(let i=0;i<22;i++) b.step();
  expect(target.hurlHeight).toBeGreaterThan(8.9);
  expect(target.x).toBeGreaterThan(10);
  expect(target.shield).toBe(400);
  for(let i=0;i<23;i++) b.step();
  expect(target.hurl).toBeUndefined();
  expect(target.shield).toBe(265);
  expect(splash.hp).toBe(splash.maxHp-135);
  expect(flying.hp).toBe(flying.maxHp);
});

it("hurls flyers, retries a lost target and refunds only inside timed death windows",()=>{
  const {b,actor}=deploy("giant");
  const lost=b["spawn"]("knight","red",actor.x,actor.y-2,false,0);
  b.activateAbility("blue","giant");
  b["hurt"](lost,10000);
  const air=b["spawn"]("mega-minion","red",actor.x,actor.y-2,false,0);
  air.speed=0;
  for(let i=0;i<24;i++) b.step();
  expect(air.hurl?.caster).toBe(actor.id);
  for(const [hero,deadline] of [["electro-wizard",12],["ice-golem",2]] as const) {
    for(const ticks of [deadline-1,deadline]) {
      const game=deploy(hero);
      game.b.players.blue.elixir=5;
      game.b.activateAbility("blue",hero);
      for(let i=0;i<ticks;i++) game.b.step();
      const balance=game.b.players.blue.elixir;
      game.b["hurt"](game.actor,10000);
      expect(game.b.players.blue.elixir).toBeCloseTo(balance+(ticks<deadline?2:0));
    }
  }
});

it("does not turn a temporary Hero surge into a permanent Clone speed boost",()=>{
  const {b,actor,cast}=deploy("electro-wizard");
  cast();
  b.players.blue.hand[0]="clone";
  b.players.blue.elixir=10;
  expect(b.play("blue",0,actor.x,actor.y).ok).toBe(true);
  b.step();
  const copy=b.entities.find(e=>e.clone && e.card==="electro-wizard")!;
  expect(actor.interval).toBe(0.5);
  expect(copy.interval).toBe(1.8);
  expect(copy.hero).toBeUndefined();
});

it("waits for this Ice Wizard's own projectile and freezes around its victim",()=>{
  const {b,actor}=deploy("ice-wizard");
  for(const e of b.entities) if(e.kind==="tower") e.cooldown=100;
  const enemy=b["spawn"]("knight","red",actor.x,actor.y-4,false,0);
  const nearCaster=b["spawn"]("mega-minion","red",actor.x,actor.y+2,false,0);
  const other=b["spawn"]("ice-wizard","blue",actor.x+4,actor.y,false,0);
  for(const e of [other,enemy,nearCaster]) { e.speed=0; e.cooldown=100; }
  b["markCold"](other,nearCaster,2.5);
  actor.target=enemy.id;
  b.players.blue.elixir=5;
  b.activateAbility("blue","ice-wizard");
  for(let i=0;i<10;i++) b.step();
  expect(actor.cubeScanAt).toBeDefined();
  expect(b.abilityActor("blue","ice-wizard")).toBeUndefined();
  for(let i=0;i<50 && enemy.frozenBy===undefined;i++) b.step();
  const cube=b.entities.find(e=>e.heroAppearance==="ice-wizard-snowman")!;
  expect(cube.x).toBeCloseTo(enemy.x);
  expect(cube.y).toBeCloseTo(enemy.y+enemy.radius+1);
  expect(enemy.frozenBy).toBe(cube.id);
  expect(nearCaster.frozenBy).toBeUndefined();
  expect(cube.attack).toBe(0);
  expect(b.players.blue.elixir).toBeLessThan(4);
});

it("uses the kill position and refunds only if the waiting wizard cannot deliver",()=>{
  for(const killed of [false,true]) {
    const {b,actor}=deploy("ice-wizard");
    b.players.blue.elixir=5;
    b.activateAbility("blue","ice-wizard");
    if(killed) {
      const victim=b["spawn"]("skeletons","red",actor.x+3,actor.y,false,0);
      victim.hp=1;
      b["releaseAttack"](actor,victim,actor.damage);
      for(let i=0;i<15;i++) b.step();
      expect(victim.hp).toBe(0);
      expect(b.entities.filter(v=>v.heroAppearance==="ice-wizard-snowman")).toHaveLength(1);
    }
    const before=b.players.blue.elixir;
    b["hurt"](actor,10000);
    expect(b.players.blue.elixir).toBeCloseTo(before+(killed?0:2));
  }
});

it("holds towers through overlapping cubes and applies the slow on release",()=>{
  const {b,actor,cast}=deploy("ice-wizard");
  const tower=b.entities.find(e=>e.team==="red" && e.kind==="tower" && !e.king)!;
  b["markCold"](actor,tower,2.5);
  const second=b["spawn"]("ice-wizard","blue",actor.x+2,actor.y,false,0);
  second.hero="ice-wizard";
  b["markCold"](second,tower,2.5);
  cast();
  b["resolveHero"](second,"ice-wizard");
  for(let i=0;i<6;i++) b.step();
  expect(tower.hp).toBe(tower.maxHp-2*38);
  const cubes=b.entities.filter(e=>e.heroAppearance==="ice-wizard-snowman");
  expect(tower.cubeOwners).toHaveLength(2);
  b["hurt"](cubes[1],10000);
  b.step();
  expect(tower.frozenBy).toBe(cubes[0].id);
  b["hurt"](cubes[0],10000);
  expect(tower.frozenBy).toBeUndefined();
  expect(tower.slow?.remaining).toBe(2);
});

it("rechecks a queued cube on caster death and retires an empty cube early",()=>{
  for(const survives of [false,true]) {
    const {b,actor}=deploy("ice-wizard");
    const v=b["spawn"]("knight","red",actor.x,actor.y-3,false,0);
    b["markCold"](actor,v,2.5);
    b.players.blue.elixir=5;
    b.activateAbility("blue","ice-wizard");
    expect(actor.cubeAim).toBeDefined();
    if(!survives) b["hurt"](v,10000);
    b["hurt"](actor,10000);
    expect(b.players.blue.elixir).toBe(survives?3:5);
    for(let i=0;i<6;i++) b.step();
    const cube=b.entities.find(e=>e.heroAppearance==="ice-wizard-snowman");
    if(!survives) expect(cube).toBeUndefined();
    else {
      expect(v.frozenBy).toBe(cube!.id);
      b["hurt"](v,10000);
      for(let i=0;i<65;i++) b.step();
      expect(b.entities).not.toContain(cube);
    }
  }
});

it("Coffin Cadets homes past flyers and towers, then deploys before dealing ground damage",()=>{
  const {b,actor}=deploy("balloon");
  for (const e of b.entities) if(e.kind==="tower") e.cooldown=100;
  const victim=b["spawn"]("knight","red",actor.x+4,actor.y,false,0);
  const air=b["spawn"]("mega-minion","red",actor.x+2,actor.y,false,0);
  const tower=b.entities.find(e=>e.team==="red" && e.kind==="tower" && !e.king)!;
  Object.assign(tower,{x:actor.x+2,y:actor.y});
  victim.speed=air.speed=actor.speed=0;
  victim.cooldown=air.cooldown=actor.cooldown=100;
  b.players.blue.elixir=5;
  b.activateAbility("blue","balloon");
  b.step();
  expect(b.projectiles).toHaveLength(0);
  b.step();
  const shot=b.projectiles.find(p=>p.dropHeight!==undefined)!;
  expect(shot.target).toBe(victim.id);
  const height=shot.dropHeight!;
  const paid=b.players.blue.elixir;
  b["hurt"](actor,10000);
  expect(b.players.blue.elixir).toBe(paid);
  victim.x+=0.5;
  for(let i=0;i<19;i++) b.step();
  expect(shot.tx).toBeCloseTo(victim.x);
  expect(shot.speed).toBeGreaterThan(3.5);
  expect(shot.dropHeight).toBeLessThan(height);
  for(let i=0;i<80 && shot.remaining>0;i++) b.step();
  const cadet=b.entities.find(e=>e.heroAppearance==="balloon-skydiver")!;
  expect(cadet).toMatchObject({hp:473,damage:204,range:0.8,interval:1.1,radius:0.45,deploy:0.5});
  expect(cadet.x).toBeCloseTo(victim.x);
  expect(victim.hp).toBe(victim.maxHp);
  const before=tower.hp;
  for(let i=0;i<15;i++) b.step();
  expect(victim.hp).toBe(victim.maxHp-230);
  expect(tower.hp).toBe(before-25);
  expect(air.hp).toBe(air.maxHp);
});

it("drops straight down without an eligible target and refunds only before launch",()=>{
  for(const early of [false,true]) {
    const {b,actor}=deploy("balloon");
    actor.speed=0;
    b.players.blue.elixir=5;
    b.activateAbility("blue","balloon");
    if (early) {
      b["hurt"](actor,10000);
      expect(b.players.blue.elixir).toBe(5);
      continue;
    }
    b.step(); b.step();
    const shot=b.projectiles.find(p=>p.dropHeight!==undefined)!;
    expect(shot.target).toBeNull();
    expect(shot.tx).toBeCloseTo(actor.x);
    expect(shot.ty).toBeCloseTo(actor.y);
    for(let i=0;i<90;i++) b.step();
    expect(b.entities.filter(e=>e.heroAppearance==="balloon-skydiver")).toHaveLength(1);
  }
});

function warpBattle() {
  const {b}=deploy("mega-minion");
  const actor=b.entities.find(e=>e.hero==="mega-minion")!;
  const step=(n:number)=>{for(let i=0;i<n;i++) b.step();};
  const tank=b["spawn"]("giant","red",6,9,false,0);
  tank.hp=1;
  const near=b["spawn"]("knight","red",4,14,false,0);
  const far=b["spawn"]("knight","red",4,7,false,0);
  for(const unit of b.entities) {
    unit.speed=0;
    unit.cooldown=100;
  }
  return {b,actor,near,far,step};
}

it("locks the furthest low-max-HP troop, gating payment during initial search and reacquisition",()=>{
  const {b,actor,near,far,step}=warpBattle();
  const pay=()=>b.activateAbility("blue","mega-minion").ok;
  const funds=b.players.blue.elixir;
  expect(pay()).toBe(false);
  expect(b.players.blue.elixir).toBe(funds);
  step(40);
  expect(b.warpMark(actor)?.id).toBe(far.id);
  near.y=4;
  step(2);
  expect(b.warpMark(actor)?.id).toBe(far.id);
  b["hurt"](far,10000);
  step(29);
  expect(pay()).toBe(false);
  step(3);
  expect(b.warpMark(actor)?.id).toBe(near.id);
  expect(pay()).toBe(true);
});

for(const early of [true,false]) it("flies to the mark, boosts one attack and flies back on "+(early?"death":"timeout"),()=>{
  const {b,actor,far,step}=warpBattle();
  step(40);
  const y=actor.y, hp=far.hp;
  expect(b.activateAbility("blue","mega-minion").ok).toBe(true);
  step(10);
  expect(actor.warpLeg).toBe("out");
  expect(actor.y).toBeLessThan(y);
  expect(actor.y).toBeGreaterThan(far.y);
  far.x+=2;
  step(20);
  expect(actor.x).toBeCloseTo(far.x,0);
  expect(hp-far.hp).toBe(422);
  if(early) b["hurt"](far,10000);
  else {
    step(93);
    expect(actor.warpLeg).toBeUndefined();
    expect(hp-far.hp).toBeGreaterThan(422);
  }
  step(5);
  expect(actor.warpLeg).toBe("back");
  expect(actor.y).toBeLessThan(y);
  step(20);
  expect(actor.returnX).toBeUndefined();
  expect(actor.y).toBeCloseTo(y);
});

it("keeps the injured Barbarian, restores half the deficit and rolls once through ground targets",()=>{
  const {b}=deploy("barbarian-barrel");
  const step=(n:number)=>{for(let i=0;i<n;i++) b.step();};
  step(50);
  const hero=b.abilityActor("blue","barbarian-barrel")!;
  const tower=b.entities.find(e=>e.team==="red" && e.kind==="tower")!;
  hero.x=tower.x;
  hero.y=tower.y+2;
  const ground=b["spawn"]("knight","red",hero.x,hero.y-1,false,0);
  const air=b["spawn"]("mega-minion","red",hero.x,hero.y-1,false,0);
  for(const unit of b.entities) {
    unit.speed=0;
    unit.cooldown=100;
  }
  const y=hero.y;
  b["hurt"](hero,301);
  expect(b.activateAbility("blue","barbarian-barrel").ok).toBe(true);
  step(3);
  expect(hero.hp).toBe(hero.maxHp-151);
  expect(b["validTarget"](ground,hero)).toBe(false);
  b["hurt"](hero,9999);
  expect(hero.hp).toBe(hero.maxHp-151);
  b.areas.push({id:9999,card:"clone",team:"blue",x:hero.x,y,radius:3,duration:1,remaining:1});
  step(10);
  expect(hero.y).toBeGreaterThan(y);
  expect(b.entities.some(e=>e.clone)).toBe(false);
  step(27);
  expect(hero.rerolled).toBe(true);
  expect(hero.y).toBeCloseTo(y-2);
  expect(hero.deploy).toBeGreaterThan(0.8);
  expect(b.entities.filter(e=>e.card==="barbarians").map(e=>e.id)).toEqual([hero.id]);
  expect(ground.maxHp-ground.hp).toBe(215);
  expect(tower.maxHp-tower.hp).toBe(107);
  expect(air.hp).toBe(air.maxHp);
  step(32);
  expect(b.abilityActor("blue","barbarian-barrel")).toBeUndefined();
  const beforeHit=hero.hp;
  b["hurt"](hero,50);
  expect(hero.hp).toBe(beforeHit-50);
});

for (const delay of [0,65]) it("queues Rowdy Reroll once during "+(delay?"deployment":"the first roll"),()=>{
  const hero="barbarian-barrel";
  const b=new Battle({hero,seed:123,ai:false});
  b.players.blue.elixir=10;
  expect(b.play("blue",stageCard(b,"blue",hero),4,22).ok).toBe(true);
  for(let i=0;i<delay;i++) b.step();
  expect(b.abilityActor("blue",hero)).toBeUndefined();
  expect(b.precastBarrel("blue")).toBeDefined();
  const funds=b.players.blue.elixir;
  expect(b.activateAbility("blue",hero).ok).toBe(true);
  expect(b.activateAbility("blue",hero).ok).toBe(false);
  expect(b.players.blue.elixir).toBeCloseTo(funds-1);
  for(let i=delay;i<84;i++) b.step();
  const unit=b.entities.find(e=>e.hero===hero)!;
  expect(unit.queuedBarrel).toBe(true);
  expect(unit.rerollStart).toBeUndefined();
  for(let i=0;i<9;i++) b.step();
  expect(unit.rerollStart).toBeDefined();
  expect(unit.abilityUses).toBe(1);
  expect(b.activateAbility("blue",hero).ok).toBe(false);
  for(let i=0;i<45;i++) b.step();
  expect(unit.rerolled).toBe(true);
  expect(b.exportReplay().actions.filter(a=>a.ability).map(a=>a.tick)).toEqual([delay]);
});

it("replays a paid barrel queue from the opening hand and preserves the earlier rules",()=>{
  const hero="barbarian-barrel";
  const deck=[...STARTER_DECK];
  deck[0]=hero;
  let seed=1;
  let b=new Battle({hero,deck,seed,ai:false});
  while(!b.players.blue.hand.includes(hero) && seed<40) b=new Battle({hero,deck,seed:++seed,ai:false});
  expect(b.play("blue",b.players.blue.hand.indexOf(hero),4,22).ok).toBe(true);
  expect(b.activateAbility("blue",hero).ok).toBe(true);
  for(let i=0;i<140;i++) b.step();
  const replay=b.exportReplay();
  for(const version of [121,122,123]) {
    const playback=new Battle({replay:{...replay,version}});
    for(let i=0;i<140;i++) playback.step();
    const body=playback.entities.find(e=>e.hero===hero)!;
    expect(!!body.rerolled).toBe(version>=122);
    expect(playback.players.blue.elixir).toBeCloseTo(b.players.blue.elixir+(version===121?1:0));
  }
});

it("reverses a Hero reroll once without converting its rider or granting another charge",()=>{
  const {b}=deploy("barbarian-barrel");
  for(let i=0;i<50;i++) b.step();
  const rider=b.abilityActor("blue","barbarian-barrel")!;
  rider.x=9;
  rider.y=18;
  const monk=b["spawn"]("monk","red",9,18,false,0);
  monk.speed=0;
  monk.protectedUntil=b.time+3;
  expect(b.activateAbility("blue","barbarian-barrel").ok).toBe(true);
  for(let i=0;i<41;i++) b.step();
  expect(rider).toMatchObject({team:"blue",rerolled:true,abilityUses:1});
  expect(rider.y).toBeGreaterThan(21);
  expect(monk.hp).toBe(monk.maxHp);
  expect(b.entities.filter(e=>e.card==="barbarians")).toHaveLength(1);
});
