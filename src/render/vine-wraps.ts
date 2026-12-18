import type * as T from "three";
import type { Entity } from "../game/engine";
import { fields } from "../game/extra-spells";
import type { EffectLibrary, EffectSprite } from "./effects";
import art from "./apk-spell-layers.json" with {type:"json"};

type Size = keyof typeof art.traps;
type Phase = keyof typeof art.traps.S;

export function vineSize(e: Pick<Entity,"card"|"radius"|"king">): Size {
  switch (e.card) {
    case "tower": return e.king ? "XXL" : "XL";
    case "barbarian-hut": return "XL";
    case "elixir-golem": case "inferno-dragon": case "mighty-miner":
    case "cannon-cart": case "bomb-tower": case "inferno-tower": return "L";
    case "mini-pekka": case "goblin-drill": case "tombstone": return "M";
    default: return e.radius<=0.5 ? "S" : e.radius<0.75 ? "M" : "L";
  }
}

interface Wrap {
  size: Size;
  phase: Phase;
  start: number;
  seen: boolean;
  x: number;
  y: number;
  pair: EffectSprite[];
}

// Both halves follow the same actor, even when the cast area is long gone.
// A released or defeated target leaves the end clip at its final position.
export class VineWraps {
  private wraps = new Map<number,Wrap>();
  constructor(private scene:T.Scene,private effects:EffectLibrary) {}
  get active() {return this.wraps.size>0;}
  get state() {
    return [...this.wraps].map(([id,w])=>({id,size:w.size,phase:w.phase,clips:w.pair.map(s=>s.name)}));
  }

  update(entities:readonly Entity[],now:number,camera:T.Camera) {
    const asset=this.effects.asset;
    if (!asset) return;
    for(const w of this.wraps.values()) w.seen=false;
    for(const e of entities) {
      if (e.vineStarted===undefined || e.hp<=0 || e.burrow?.phase==="hidden") continue;
      let w=this.wraps.get(e.id);
      if (!w) {
        w={size:vineSize(e),phase:"start",start:e.vineStarted,x:e.x,y:e.y,seen:true,pair:[]};
        this.wraps.set(e.id,w);
      }
      w.seen=true;
      w.start=e.vineStarted;
      w.x=e.x;
      w.y=e.y;
    }
    for(const [id,w] of this.wraps) {
      if (!w.seen && w.phase!=="end") w.start=now;
      const intro=fields.vines.intro/1000;
      const phase:Phase=!w.seen ? "end" : now-w.start<intro ? "start" : "loop";
      const elapsed=now-w.start-(phase==="loop"?intro:0);
      const names=art.traps[w.size][phase];
      if (phase==="end" && names.every(name=>{
        const clip=asset.data.clips[name];
        return !clip || elapsed>=clip.frames.length/clip.fps;
      })) {
        this.release(w);
        this.wraps.delete(id);
        continue;
      }
      if (w.phase!==phase || !w.pair.length) {
        this.release(w);
        w.phase=phase;
        names.forEach((name,i)=>{
          const sprite=this.effects.make(name);
          if (!sprite) return;
          sprite.mesh.renderOrder=i ? 2.1 : 0.4;
          sprite.mesh.scale.setScalar(fields.vines.scale/100);
          this.scene.add(sprite.mesh);
          w.pair.push(sprite);
        });
      }
      for(const sprite of w.pair) {
        sprite.mesh.position.set(w.x-9,0.26,w.y-16);
        sprite.mesh.quaternion.copy(camera.quaternion);
        this.effects.animate(sprite,elapsed,phase==="loop");
      }
    }
  }

  private release(w:Wrap) {
    for(const sprite of w.pair) this.scene.remove(sprite.mesh);
    w.pair.length=0;
  }
  clear() {
    for (const w of this.wraps.values()) this.release(w);
    this.wraps.clear();
  }
}
