import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import * as T from "three";
import { addProjectileArt, addSpellClips, EffectLibrary, type SpellClips } from "../src/render/effects";
import { effectMaterials, type SpriteData } from "../src/render/sprites";
import { VineWraps, vineSize } from "../src/render/vine-wraps";
import { NativeSpellAreas } from "../src/render/spell-areas";
import { projectileArt } from "../src/render/projectiles";
import { Battle, type AreaEffect } from "../src/game/engine";
import { stageCard } from "./fixtures/hand";

const read=(name:string)=>JSON.parse(readFileSync("public/assets/effects/"+name+".json","utf8"));
function library() {
  const data:SpriteData=read("effects");
  addProjectileArt(data);
  const extra:SpellClips=read("apk-spells");
  addSpellClips(data,extra);
  const effects=new EffectLibrary();
  const textures=data.textures.map(()=>new T.Texture());
  effects.asset={data,textures,materials:effectMaterials(textures),geometry:new Map(),scale:1/30};
  return {effects,extra};
}

it("builds every package frame with finite vertices on the additional sheets",()=>{
  const {effects,extra}=library();
  expect(Object.keys(extra.clips)).toHaveLength(47);
  for (const sheet of extra.textures)
    expect(readFileSync("public/assets/effects/"+sheet.file).toString("ascii",8,12)).toBe("WEBP");
  for(const [name,clip] of Object.entries(extra.clips)) {
    const sprite=effects.make(name)!;
    let visible=false;
    for(let i=0;i<clip.frames.length;i++){
      effects.frame(sprite,i);
      const geometry=sprite.mesh.geometry;
      const positions=geometry.getAttribute("position").array;
      if(positions.length) visible=true;
      if(!positions.every(Number.isFinite)) throw new Error(name+" has invalid frame "+i);
      for(const group of geometry.groups) {
        const sheet=effects.asset!.data.textures[group.materialIndex!];
        if(!sheet?.file.startsWith("apk-")) throw new Error(name+" used another effect's sheet");
      }
    }
    expect(visible,name).toBe(true);
  }
  effects.destroy();
});

for (const team of ["blue","red"] as const) it("positions and releases "+team+" spell clips",()=>{
  const {effects}=library();
  const scene=new T.Scene(), camera=new T.Camera();
  const areas=new NativeSpellAreas(scene,effects);
  const show=(card:AreaEffect["card"],age:number,params:Partial<AreaEffect>={})=>{
    areas.update([{card,id:1,team,x:8,y:16,radius:2,duration:5,remaining:5-age,...params}],camera);
    return areas.state[0];
  };
  expect(show("earthquake",1).clip).toBe("spell_poison_radius_"+team);
  expect(scene.children[0].scale.x).toBeCloseTo(1.2);
  expect(show("void",0.1).visible).toBe(false);
  expect(scene.children[0].visible).toBe(true);
  expect(show("void",1).clip).toBe("sauron_eye_ground");
  expect(show("vines",0).visible).toBe(false);
  expect(show("vines",0.2).clip).toBe("spell_vine_deploy_aoe_01");
  expect(show("goblin-curse",1).clip).toBe("goblin_curse_ground");
  expect(show("royal-delivery",1).visible).toBe(false);
  expect(scene.children[0].visible).toBe(true);
  expect(show("royal-delivery",1.6)).toMatchObject({clip:"royale_delivery_"+team,visible:true});
  const roll={owner:team,launch:0.5,originY:22};
  const barrel=show("barbarian-barrel",0.25,{roll,y:20});
  expect(barrel).toMatchObject({clip:"barb_barrel_roll_projectile_"+team,y:20});
  expect(show("barbarian-barrel",1,{roll}).height!).toBeLessThan(barrel.height!);
  expect(show("barbarian-barrel",1,{rider:8})).toBeUndefined();
  expect(scene.children).toHaveLength(0);
  expect(projectileArt({style:"giant-snowball",team})).toBe(team==="blue"?"snowball_projectile":"snowball_projectile_enemy");
  effects.destroy();
});

it("records Void targets at impact so its beams survive a lethal pulse",()=>{
  const b=new Battle({ai:false,seed:42});
  b.players.blue.elixir=10;
  b.play("blue",stageCard(b,"blue","void"),9,10);
  const targets=Array.from({length:5},(_,i)=>b["spawn"]("knight","red",8+i/2,10,false,0));
  for(const e of targets) e.speed=0;
  targets[0].hp=1;
  for(let i=0;i<120;i++) b.step();
  const pulses=b.events.flatMap(e=>e.voidPulse?[e.voidPulse]:[]);
  expect(pulses.map(p=>p.targets.length)).toEqual([5,4,4]);
  expect(pulses.map(p=>p.last)).toEqual([false,false,true]);
});

it("selects wrap size by type before radius, follows movement and cleans up after death",()=>{
  const {effects}=library();
  const scene=new T.Scene(),camera=new T.Camera();
  const wraps=new VineWraps(scene,effects);
  expect(vineSize({card:"tower",king:true,radius:1})).toBe("XXL");
  expect(vineSize({card:"barbarian-hut",radius:1})).toBe("XL");
  expect(vineSize({card:"inferno-dragon",radius:0.4})).toBe("L");
  expect(vineSize({card:"mini-pekka",radius:0.5})).toBe("M");
  expect(vineSize({card:"skeletons",radius:0.5})).toBe("S");
  const b=new Battle({ai:false,seed:99});
  const king=b.entities.find(e=>e.king)!;
  king.vineStarted=1;
  wraps.update(b.entities,1,camera);
  expect(wraps.state[0].phase).toBe("start");
  expect(scene.children).toHaveLength(2);
  king.x+=0.25;
  wraps.update(b.entities,1.75,camera);
  expect(wraps.state[0].clips).toEqual(["vine2_XL_back_loop","vine2_XXL_front_loop"]);
  expect(scene.children.every(m=>m.position.x===king.x-9)).toBe(true);
  king.hp=0;
  wraps.update(b.entities,2,camera);
  expect(wraps.state[0].phase).toBe("end");
  wraps.update([],7,camera);
  expect(wraps.active).toBe(false);
  expect(scene.children).toHaveLength(0);
  effects.destroy();
});

it("fits the Tornado ring to both vortex sizes when seeking reuses an area ID", () => {
  const { effects } = library();
  const scene = new T.Scene();
  const areas = new NativeSpellAreas(scene, effects);
  for (const radius of [5.5, 4, 5, 5.5]) {
    areas.update([{id:1, card:"tornado", team:"blue", x:5, y:19, radius,
      duration:0.5, remaining:0.25, nativeTornado:true}]);
    expect(scene.children).toHaveLength(1);
    expect(scene.children[0].visible).toBe(true);
    expect((scene.children[0] as T.Mesh).geometry.getAttribute("position").count).toBeGreaterThan(0);
    expect(scene.children[0].scale.x).toBeCloseTo(radius / 5.5);
    expect(scene.children[0].scale.y).toBeCloseTo(radius / 5.5);
  }
  areas.clear();
  effects.destroy();
});
