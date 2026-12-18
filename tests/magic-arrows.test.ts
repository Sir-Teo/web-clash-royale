import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import * as T from "three";
import arrows from "../reference/client/apk-magic-arrows.json";
import { addProjectileArt, EffectLibrary } from "../src/render/effects";
import mounted from "../reference/client/apk-mounted-art.json";
import { projectileArt, makeProjectile, updateProjectile } from "../src/render/projectiles";
import { effectMaterials, type SpriteData } from "../src/render/sprites";
import type { Projectile } from "../src/game/engine";

it("renders distinct package arrows with their own textures and facing",()=>{
  const data:SpriteData=JSON.parse(readFileSync("public/assets/effects/effects.json","utf8"));
  addProjectileArt(data);
  const library=new EffectLibrary();
  const textures=data.textures.map(()=>new T.Texture());
  library.asset={data,textures,materials:effectMaterials(textures),geometry:new Map(),scale:1/30};
  for(const team of ["blue","red"] as const) for(const hero of [true,false]){
    const name=hero?"vmc_magicarcher_hero_projectile_arrow":`magic_arrow_projectile_${team}` as const;
    const shot:Projectile={style:"magic-archer",team,heroArrow:hero?true:undefined,x:5,y:8,tx:15,ty:8,
      id:1,source:2,damage:135,target:null,remaining:0.5,duration:1,air:true,stun:0,splash:0,arc:0};
    const view=makeProjectile(shot,library);
    updateProjectile(view,shot,library,new T.Camera());
    const sprite=view.sprites[0];
    expect(sprite.name).toBe(name);
    const sheet=sprite.mesh.geometry.groups[0].materialIndex!;
    const file=data.textures[sheet].file;
    expect(file).toBe(name+".png");
    const png=readFileSync("public/assets/effects/"+file);
    expect(createHash("sha256").update(png).digest("hex")).toBe(arrows[name].sha256);
    expect(sprite.mesh.rotation.z).toBeCloseTo(hero?0:0.064);
  }
  library.destroy();
});

it("registers the mounted and toxin projectile textures for both teams", () => {
  const data: SpriteData = JSON.parse(readFileSync("public/assets/effects/effects.json","utf8"));
  addProjectileArt(data);
  const names = new Set<string>();
  for (const team of ["blue","red"] as const) {
    for (const style of ["goblin-machine","ram-rider","minion-giant","goblin-giant"]) {
      const name = projectileArt({ team, style })!;
      expect(data.clips[name]).toBeDefined();
      if (style === "goblin-giant") expect(name).toBe("projectile_spear_360");
      else names.add(name);
    }
  }
  for (const shot of [
    {style:"hunter",net:true}, {style:"firecracker",burst:true},
    {style:"firecracker",burst:true,evolved:true}, {style:"firecracker",pellet:true},
    {style:"ice-spirit",evolved:true},
  ] as const) {
    const name=projectileArt({...shot,team:"blue"})!;
    expect(data.clips[name]).toBeDefined();
    names.add(name);
  }
  expect(names).toEqual(new Set(Object.keys(mounted)));
  for (const [name, entry] of Object.entries(mounted)) {
    const png = readFileSync("public/assets/effects/" + name + ".png");
    expect(createHash("sha256").update(png).digest("hex")).toBe(entry.sha256);
  }
});
