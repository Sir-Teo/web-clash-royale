import { readFile } from "node:fs/promises";
import type { Plugin } from "vite";

function packRange(range: number[]) {
  return range[0] === range[1] ? range[0] : range;
}

/**
 * Compacts `src/game/combat-audio-data.json` into a tiny JSON payload with lazy
 * hydration that reconstructs every runtime field read by `combat-audio.ts`.
 */
export function buildCombatAudioModule(raw: any): string {
  const soundNames: string[] = [];
  const soundIndex = new Map<string, number>();
  const sounds: unknown[] = [];
  for (const [name, list] of Object.entries<any[]>(raw.sounds)) {
    soundIndex.set(name, soundNames.length);
    soundNames.push(name);
    sounds.push(
      list.map((s) => [
        s.file,
        packRange(s.volume),
        packRange(s.pitch),
        packRange(s.startDelay),
        s.maximum,
        s.repeat,
      ]),
    );
  }
  const profiles: Record<string, Record<string, unknown>> = {};
  for (const [profile, def] of Object.entries<Record<string, any>>(
    raw.profiles,
  )) {
    const out: Record<string, unknown> = {};
    for (const [phase, entry] of Object.entries<any>(def)) {
      if (phase === "source" || !entry || typeof entry !== "object") continue;
      const c = (entry.components ?? []).map((x: any) => [
        soundIndex.get(x.sound),
        x.delay,
      ]);
      const e = (entry.enemyComponents ?? []).map((x: any) => [
        soundIndex.get(x.sound),
        x.delay,
      ]);
      if (c.length === 0 && e.length === 0) continue;
      out[phase] = JSON.stringify(c) === JSON.stringify(e) ? [c] : [c, e];
    }
    if (Object.keys(out).length > 0) profiles[profile] = out;
  }
  const payload = JSON.stringify({ n: soundNames, s: sounds, p: profiles });
  return `const R=${JSON.stringify(payload)};
let C;
const rng=v=>Array.isArray(v)?v:[v,v];
function U(){
  if(C)return C;
  const d=JSON.parse(R),names=d.n,sounds={},profiles={};
  for(let i=0;i<names.length;i++){
    sounds[names[i]]=d.s[i].map(s=>({file:s[0],volume:rng(s[1]),pitch:rng(s[2]),startDelay:rng(s[3]),maximum:s[4],repeat:s[5]}));
  }
  const mapC=a=>a.map(x=>({sound:names[x[0]],delay:x[1]}));
  for(const k in d.p){
    const src=d.p[k],dst={};
    for(const ph in src){
      const pair=src[ph],c=mapC(pair[0]);
      dst[ph]={components:c,enemyComponents:pair.length>1?mapC(pair[1]):c};
    }
    profiles[k]=dst;
  }
  return C={sounds,profiles};
}
export default {get sounds(){return U().sounds;},get profiles(){return U().profiles;}};
`;
}

/**
 * Compacts `src/game/death-audio-data.json` into a tiny JSON payload with lazy
 * hydration that reconstructs every runtime field read by `death-audio.ts`.
 */
export function buildDeathAudioModule(raw: any): string {
  const soundNames: string[] = [];
  const soundIndex = new Map<string, number>();
  const sounds: unknown[] = [];
  for (const [name, s] of Object.entries<any>(raw.sounds)) {
    soundIndex.set(name, soundNames.length);
    soundNames.push(name);
    sounds.push([
      s.files,
      packRange(s.volume),
      packRange(s.pitch),
      packRange(s.startDelay),
      s.maximum,
    ]);
  }
  const effects: Record<string, unknown> = {};
  for (const [effect, entry] of Object.entries<any>(raw.effects)) {
    const c = (entry.components ?? []).map((x: any) => [
      soundIndex.get(x.sound),
      x.delay,
    ]);
    const e = (entry.enemyComponents ?? []).map((x: any) => [
      soundIndex.get(x.sound),
      x.delay,
    ]);
    if (c.length === 0 && e.length === 0) continue;
    effects[effect] = JSON.stringify(c) === JSON.stringify(e) ? [c] : [c, e];
  }
  const payload = JSON.stringify({ n: soundNames, s: sounds, e: effects });
  return `const R=${JSON.stringify(payload)};
let C;
const rng=v=>Array.isArray(v)?v:[v,v];
function U(){
  if(C)return C;
  const d=JSON.parse(R),names=d.n,sounds={},effects={};
  for(let i=0;i<names.length;i++){
    const s=d.s[i];
    sounds[names[i]]={files:s[0],volume:rng(s[1]),pitch:rng(s[2]),startDelay:rng(s[3]),maximum:s[4]};
  }
  const mapC=a=>a.map(x=>({sound:names[x[0]],delay:x[1]}));
  for(const k in d.e){
    const pair=d.e[k],c=mapC(pair[0]);
    effects[k]={components:c,enemyComponents:pair.length>1?mapC(pair[1]):c};
  }
  return C={sounds,effects};
}
export default {get sounds(){return U().sounds;},get effects(){return U().effects;}};
`;
}

const DESTRUCTION_SECTIONS = [
  "effects",
  "impacts",
  "trails",
  "launches",
  "movements",
  "continuities",
  "charges",
  "landings",
  "deployments",
] as const;

/**
 * Compacts `src/render/destruction-data.json` into an interned positional payload
 * with lazy hydration that reconstructs every runtime field read by `destruction.ts`
 * and `continuous-effects.ts`.
 */
export function buildDestructionModule(raw: any): string {
  const layers: string[] = [];
  const layerIndex = new Map<string, number>();
  const getLayer = (l: string) => {
    let idx = layerIndex.get(l);
    if (idx === undefined) {
      idx = layers.length;
      layers.push(l);
      layerIndex.set(l, idx);
    }
    return idx;
  };
  const clips: string[] = [];
  const clipIndex = new Map<string, number>();
  const getClip = (c: string) => {
    let idx = clipIndex.get(c);
    if (idx === undefined) {
      idx = clips.length;
      clips.push(c);
      clipIndex.set(c, idx);
    }
    return idx;
  };
  const emitterNames: string[] = [];
  const emitterIndex = new Map<string, number>();
  const emitters: unknown[] = [];
  for (const [name, e] of Object.entries<any>(raw.emitters)) {
    emitterIndex.set(name, emitterNames.length);
    emitterNames.push(name);
    emitters.push([
      e.count,
      packRange(e.emissionLife),
      packRange(e.interval),
      packRange(e.life),
      packRange(e.angle),
      packRange(e.radius),
      packRange(e.speed),
      e.height,
      packRange(e.verticalSpeed),
      packRange(e.tailDelayMs),
      e.gravity,
      e.startScale,
      e.endScale,
      e.fadeIn,
      e.fadeOut,
      e.inertia,
      (e.rotate ? 1 : 0) | (e.loop ? 2 : 0),
      e.clips.map(getClip),
    ]);
  }
  const packComp = (arr: any[]) =>
    arr.map((c) => [
      emitterIndex.get(c.emitter),
      c.delay,
      c.scale,
      getLayer(c.layer),
      c.ground ? 1 : 0,
    ]);
  const sections: Record<string, Record<string, unknown>> = {};
  for (const sec of DESTRUCTION_SECTIONS) {
    const out: Record<string, unknown> = {};
    for (const [k, def] of Object.entries<any>(raw[sec])) {
      const c = packComp(def.components ?? []);
      const e = def.enemyComponents ? packComp(def.enemyComponents) : null;
      const sameE = e !== null && JSON.stringify(c) === JSON.stringify(e);
      if (def.cycle !== undefined) out[k] = [c, sameE ? 0 : e, def.cycle];
      else if (e !== null && !sameE) out[k] = [c, e];
      else out[k] = [c];
    }
    sections[sec] = out;
  }
  const payload = JSON.stringify({
    l: layers,
    c: clips,
    n: emitterNames,
    e: emitters,
    s: sections,
  });
  return `const R=${JSON.stringify(payload)};
let C;
const rng=v=>Array.isArray(v)?v:[v,v];
function U(){
  if(C)return C;
  const d=JSON.parse(R),L=d.l,CL=d.c,N=d.n,emitters={};
  for(let i=0;i<N.length;i++){
    const e=d.e[i];
    emitters[N[i]]={count:e[0],emissionLife:rng(e[1]),interval:rng(e[2]),life:rng(e[3]),angle:rng(e[4]),radius:rng(e[5]),speed:rng(e[6]),height:e[7],verticalSpeed:rng(e[8]),tailDelayMs:rng(e[9]),gravity:e[10],startScale:e[11],endScale:e[12],fadeIn:e[13],fadeOut:e[14],inertia:e[15],rotate:!!(e[16]&1),loop:!!(e[16]&2),clips:e[17].map(j=>CL[j])};
  }
  const mapC=a=>a.map(x=>({emitter:N[x[0]],delay:x[1],scale:x[2],layer:L[x[3]],ground:!!x[4]}));
  const out={emitters};
  for(const sec in d.s){
    const src=d.s[sec],dst={};
    for(const k in src){
      const row=src[k],c=mapC(row[0]),e=row.length>1&&Array.isArray(row[1])?mapC(row[1]):c;
      dst[k]=row.length>2?{cycle:row[2],components:c,enemyComponents:e}:{components:c,enemyComponents:e};
    }
    out[sec]=dst;
  }
  return C=out;
}
export default {
  get emitters(){return U().emitters;},
  get effects(){return U().effects;},
  get impacts(){return U().impacts;},
  get trails(){return U().trails;},
  get launches(){return U().launches;},
  get movements(){return U().movements;},
  get continuities(){return U().continuities;},
  get charges(){return U().charges;},
  get landings(){return U().landings;},
  get deployments(){return U().deployments;},
};
`;
}

function stripNonRuntimeProvenance(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripNonRuntimeProvenance);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (
        k === "sources" ||
        k === "sourceFile" ||
        k === "sourceFiles" ||
        k === "notes" ||
        k === "note"
      )
        continue;
      out[k] = stripNonRuntimeProvenance(v);
    }
    return out;
  }
  return value;
}

const VIRTUAL_PREFIX = "\0compact-data:";

/** Vite build plugin that compacts large static game data JSONs without touching files on disk. */
export function compactGameDataPlugin(): Plugin {
  return {
    name: "compact-game-data",
    apply: "build",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (!source.endsWith(".json")) return null;
      const resolved = await this.resolve(source, importer, {
        ...options,
        skipSelf: true,
      });
      if (!resolved || resolved.external) return null;
      const clean = resolved.id.split("?")[0].replace(/\\/g, "/");
      if (!clean.endsWith(".json") || !clean.includes("/src/")) return null;
      return `${VIRTUAL_PREFIX}${resolved.id}.js`;
    },
    async load(id) {
      if (!id.startsWith(VIRTUAL_PREFIX)) return null;
      const filePath = id.slice(VIRTUAL_PREFIX.length, -3).split("?")[0];
      const clean = filePath.replace(/\\/g, "/");
      const text = await readFile(filePath, "utf8");
      const data = JSON.parse(text);
      if (clean.endsWith("/src/game/combat-audio-data.json"))
        return buildCombatAudioModule(data);
      if (clean.endsWith("/src/game/death-audio-data.json"))
        return buildDeathAudioModule(data);
      if (clean.endsWith("/src/render/destruction-data.json"))
        return buildDestructionModule(data);
      const stripped = stripNonRuntimeProvenance(data);
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(stripped))});`;
    },
  };
}
