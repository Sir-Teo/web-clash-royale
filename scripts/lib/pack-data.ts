import { readFile } from "node:fs/promises";
import type { Plugin } from "vite";

function packRange(range: number[]) {
  return range[0] === range[1] ? range[0] : range;
}

function packPipeStrings(list: readonly string[]): string {
  for (let i = 0; i < list.length; i++) {
    if (list[i].includes("|")) {
      throw new Error(`Cannot pipe-encode string containing '|': ${list[i]}`);
    }
  }
  return list.join("|");
}

/**
 * Compacts `src/game/combat-audio-data.json` into a tiny JSON payload with lazy
 * hydration that reconstructs every runtime field read by `combat-audio.ts`.
 */
export function buildCombatAudioModule(raw: any): string {
  const soundNames = Object.keys(raw.sounds).sort();
  const soundIndex = new Map<string, number>();
  const sounds: unknown[] = new Array(soundNames.length);
  for (let i = 0; i < soundNames.length; i++) {
    const name = soundNames[i];
    soundIndex.set(name, i);
    sounds[i] = raw.sounds[name].map((s: any) => {
      const vol = packRange(s.volume);
      const pit = packRange(s.pitch);
      const del = packRange(s.startDelay);
      const row: unknown[] = [s.file, vol, pit, s.maximum];
      if (del !== 0 || s.repeat !== 0) row.push(del);
      if (s.repeat !== 0) row.push(s.repeat);
      return row;
    });
  }
  const compTable: unknown[] = [];
  const compMap = new Map<string, number>();
  const internComp = (a: any[]) => {
    const packed = a.map((x) => {
      const idx = soundIndex.get(x.sound);
      return x.delay === 0 ? idx : [idx, x.delay];
    });
    const key = JSON.stringify(packed);
    let id = compMap.get(key);
    if (id === undefined) {
      id = compTable.length;
      compTable.push(packed);
      compMap.set(key, id);
    }
    return id;
  };
  const profiles: Record<string, Record<string, unknown>> = {};
  for (const [profile, def] of Object.entries<Record<string, any>>(
    raw.profiles,
  )) {
    const out: Record<string, unknown> = {};
    for (const [phase, entry] of Object.entries<any>(def)) {
      if (phase === "source" || !entry || typeof entry !== "object") continue;
      const cRaw = entry.components ?? [];
      const eRaw = entry.enemyComponents ?? [];
      if (cRaw.length === 0 && eRaw.length === 0) continue;
      const ci = internComp(cRaw);
      const ei = internComp(eRaw);
      out[phase] = ci === ei ? ci : [ci, ei];
    }
    if (Object.keys(out).length > 0) profiles[profile] = out;
  }
  const payload = JSON.stringify({
    n: packPipeStrings(soundNames),
    s: sounds,
    c: compTable,
    p: profiles,
  });
  return `const R=${JSON.stringify(payload)};
let C;
const rng=v=>Array.isArray(v)?v:[v,v];
function U(){
  if(C)return C;
  const d=JSON.parse(R),names=d.n?d.n.split("|"):[],sounds={},profiles={};
  for(let i=0;i<names.length;i++){
    sounds[names[i]]=d.s[i].map(s=>({file:s[0],volume:rng(s[1]),pitch:rng(s[2]),startDelay:rng(s.length>4?s[4]:0),maximum:s[3],repeat:s.length>5?s[5]:0}));
  }
  const comps=d.c.map(a=>a.map(x=>Array.isArray(x)?{sound:names[x[0]],delay:x[1]}:{sound:names[x],delay:0}));
  for(const k in d.p){
    const src=d.p[k],dst={};
    for(const ph in src){
      const v=src[ph];
      if(Array.isArray(v))dst[ph]={components:comps[v[0]],enemyComponents:comps[v[1]]};
      else{const c=comps[v];dst[ph]={components:c,enemyComponents:c};}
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
    const del = packRange(s.startDelay);
    const row: unknown[] = [
      s.files.length === 1 ? s.files[0] : s.files,
      packRange(s.volume),
      packRange(s.pitch),
      s.maximum,
    ];
    if (del !== 0) row.push(del);
    sounds.push(row);
  }
  const effects: Record<string, unknown> = {};
  for (const [effect, entry] of Object.entries<any>(raw.effects)) {
    const c = (entry.components ?? []).map((x: any) =>
      x.delay === 0 ? soundIndex.get(x.sound) : [soundIndex.get(x.sound), x.delay],
    );
    const e = (entry.enemyComponents ?? []).map((x: any) =>
      x.delay === 0 ? soundIndex.get(x.sound) : [soundIndex.get(x.sound), x.delay],
    );
    if (c.length === 0 && e.length === 0) continue;
    effects[effect] = JSON.stringify(c) === JSON.stringify(e) ? [c] : [c, e];
  }
  const payload = JSON.stringify({
    n: packPipeStrings(soundNames),
    s: sounds,
    e: effects,
  });
  return `const R=${JSON.stringify(payload)};
let C;
const rng=v=>Array.isArray(v)?v:[v,v];
function U(){
  if(C)return C;
  const d=JSON.parse(R),names=d.n?d.n.split("|"):[],sounds={},effects={};
  for(let i=0;i<names.length;i++){
    const s=d.s[i];
    sounds[names[i]]={files:Array.isArray(s[0])?s[0]:[s[0]],volume:rng(s[1]),pitch:rng(s[2]),startDelay:rng(s.length>4?s[4]:0),maximum:s[3]};
  }
  const mapC=a=>a.map(x=>Array.isArray(x)?{sound:names[x[0]],delay:x[1]}:{sound:names[x],delay:0});
  for(const k in d.e){
    const pair=d.e[k],c=mapC(pair[0]);
    effects[k]={components:c,enemyComponents:pair.length>1?mapC(pair[1]):c};
  }
  return C={sounds,effects};
}
export default {get sounds(){return U().sounds;},get effects(){return U().effects;}};
`;
}

/**
 * Compacts `src/game/combat-data.json` (used in both the main bundle and
 * `peer-host-worker.js`) into positional tuples that shrink both raw and gzipped size.
 */
export function buildCombatDataModule(raw: Record<string, any>): string {
  const rows: Record<string, unknown[]> = {};
  for (const [card, entry] of Object.entries(raw)) {
    const p = entry.projectile;
    const row: unknown[] = [
      entry.source,
      entry.windup,
      entry.sight,
      entry.ignoresKnockback ? 1 : 0,
    ];
    if (p) row.push([p.source, p.speed, p.homing ? 1 : 0, p.gravity]);
    rows[card] = row;
  }
  const payload = JSON.stringify(rows);
  return `const R=${JSON.stringify(payload)};
const d=JSON.parse(R),out={};
for(const k in d){
  const r=d[k],p=r[4];
  out[k]={source:r[0],windup:r[1],sight:r[2],ignoresKnockback:!!r[3],projectile:p?{source:p[0],speed:p[1],homing:!!p[2],gravity:p[3]}:null};
}
export default out;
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

// Sparse emitter defaults: [key, defaultValue, isRange, unitKind]
// unitKind: 0 = raw, 1 = /30 integer (exact IEEE-754 check), 2 = deg * PI / 180
const EMITTER_DEFAULTS: readonly [string, unknown, boolean, 0 | 1 | 2][] = [
  ["emissionLife", 0, true, 0],
  ["interval", 0, true, 0],
  ["life", 0, true, 0],
  ["angle", 0, true, 2],
  ["radius", 0, true, 1],
  ["speed", 0, true, 1],
  ["height", 0, false, 1],
  ["verticalSpeed", 0, true, 1],
  ["tailDelayMs", 0, true, 0],
  ["gravity", 0, false, 1],
  ["startScale", 1, false, 0],
  ["endScale", 1, false, 0],
  ["fadeIn", 0, false, 0],
  ["fadeOut", 0, false, 0],
  ["inertia", 0, false, 1],
];

const DEG_TO_RAD = Math.PI / 180;
function encodeScaledNum(v: number, kind: 0 | 1 | 2): number | null {
  if (kind === 1) {
    const n = Math.round(v * 30);
    if (n / 30 === v) return n;
    return null;
  }
  if (kind === 2) {
    const d = Math.round((v * 180) / Math.PI);
    if (d * DEG_TO_RAD === v) return d;
    return null;
  }
  return null;
}

/**
 * Compacts `src/render/destruction-data.json` into an interned sparse payload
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
  const packField = (val: unknown, isRange: boolean, kind: 0 | 1 | 2): unknown => {
    if (kind === 0) return isRange ? packRange(val as number[]) : val;
    if (!isRange) {
      const enc = encodeScaledNum(val as number, kind);
      return enc !== null ? enc : [val];
    }
    const arr = val as number[];
    const a = encodeScaledNum(arr[0], kind);
    const b = encodeScaledNum(arr[1], kind);
    if (a !== null && b !== null) return a === b ? a : [a, b];
    // Tag fallback raw range with 3rd element 0 so decoder distinguishes from scaled pair.
    return arr[0] === arr[1] ? [arr[0]] : [arr[0], arr[1], 0];
  };
  for (const [name, e] of Object.entries<any>(raw.emitters)) {
    emitterIndex.set(name, emitterNames.length);
    emitterNames.push(name);
    let mask = (e.rotate ? 1 : 0) | (e.loop ? 2 : 0);
    const clipIds = e.clips.map(getClip);
    const row: unknown[] = [
      e.count,
      clipIds.length === 1 ? clipIds[0] : clipIds,
      0,
    ];
    for (let bit = 0; bit < EMITTER_DEFAULTS.length; bit++) {
      const [key, defVal, isRange, kind] = EMITTER_DEFAULTS[bit];
      const packed = isRange ? packRange(e[key]) : e[key];
      if (packed !== defVal) {
        mask |= 1 << (bit + 2);
        row.push(packField(e[key], isRange, kind));
      }
    }
    row[2] = mask;
    emitters.push(row);
  }
  const compTable: unknown[] = [];
  const compMap = new Map<string, number>();
  const internCompList = (arr: any[]) => {
    const packed = arr.map((c) => {
      const ei = emitterIndex.get(c.emitter);
      const li = getLayer(c.layer);
      const row: unknown[] = [ei, li];
      if (c.delay !== 0 || c.scale !== 1 || c.ground) row.push(c.delay);
      if (c.scale !== 1 || c.ground) row.push(c.scale);
      if (c.ground) row.push(1);
      return row;
    });
    const key = JSON.stringify(packed);
    let id = compMap.get(key);
    if (id === undefined) {
      id = compTable.length;
      compTable.push(packed);
      compMap.set(key, id);
    }
    return id;
  };
  const sections: Record<string, Record<string, unknown>> = {};
  for (const sec of DESTRUCTION_SECTIONS) {
    const out: Record<string, unknown> = {};
    for (const [k, def] of Object.entries<any>(raw[sec])) {
      const ci = internCompList(def.components ?? []);
      const ei = def.enemyComponents ? internCompList(def.enemyComponents) : ci;
      if (def.cycle !== undefined)
        out[k] = ci === ei ? [ci, -1, def.cycle] : [ci, ei, def.cycle];
      else if (ci !== ei) out[k] = [ci, ei];
      else out[k] = ci;
    }
    sections[sec] = out;
  }
  const payload = JSON.stringify({
    l: packPipeStrings(layers),
    c: packPipeStrings(clips),
    n: packPipeStrings(emitterNames),
    e: emitters,
    p: compTable,
    s: sections,
  });
  return `const R=${JSON.stringify(payload)};
let C;
const PI180=Math.PI/180;
const rng=v=>Array.isArray(v)?v:[v,v];
const s30=v=>Array.isArray(v)?v[0]:v/30;
const r30=v=>Array.isArray(v)?(v.length===1?[v[0],v[0]]:v.length===3?[v[0],v[1]]:[v[0]/30,v[1]/30]):[v/30,v/30];
const rad=v=>Array.isArray(v)?(v.length===1?[v[0],v[0]]:v.length===3?[v[0],v[1]]:[v[0]*PI180,v[1]*PI180]):[v*PI180,v*PI180];
function U(){
  if(C)return C;
  const d=JSON.parse(R),L=d.l?d.l.split("|"):[],CL=d.c?d.c.split("|"):[],N=d.n?d.n.split("|"):[],emitters={};
  for(let i=0;i<N.length;i++){
    const e=d.e[i],m=e[2];let p=3;
    const g=(b,dv)=>m&(1<<(b+2))?e[p++]:dv;
    const rc=e[1];
    emitters[N[i]]={count:e[0],emissionLife:rng(g(0,0)),interval:rng(g(1,0)),life:rng(g(2,0)),angle:rad(g(3,0)),radius:r30(g(4,0)),speed:r30(g(5,0)),height:s30(g(6,0)),verticalSpeed:r30(g(7,0)),tailDelayMs:rng(g(8,0)),gravity:s30(g(9,0)),startScale:g(10,1),endScale:g(11,1),fadeIn:g(12,0),fadeOut:g(13,0),inertia:s30(g(14,0)),rotate:!!(m&1),loop:!!(m&2),clips:Array.isArray(rc)?rc.map(j=>CL[j]):[CL[rc]]};
  }
  const comps=d.p.map(a=>a.map(x=>({emitter:N[x[0]],delay:x.length>2?x[2]:0,scale:x.length>3?x[3]:1,layer:L[x[1]],ground:x.length>4?!!x[4]:false})));
  const out={emitters};
  for(const sec in d.s){
    const src=d.s[sec],dst={};
    for(const k in src){
      const row=src[k];
      if(Array.isArray(row)){
        const c=comps[row[0]],e=row[1]>=0?comps[row[1]]:c;
        dst[k]=row.length>2?{cycle:row[2],components:c,enemyComponents:e}:{components:c,enemyComponents:e};
      }else{
        const c=comps[row];
        dst[k]={components:c,enemyComponents:c};
      }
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

/**
 * Compacts render filter timelines (`*-filter-data.json`, `bat-wiggle-data.json`)
 * by deduplicating repeated color tuples and packing 1/1024 fixed-point diagonal matrices.
 */
export function buildFilterTimelineModule(raw: any): string {
  const colors: number[][] = [];
  const colorMap = new Map<string, number>();
  const internColor = (c: number[]) => {
    const key = c.join(",");
    let idx = colorMap.get(key);
    if (idx === undefined) {
      idx = colors.length;
      colors.push(c);
      colorMap.set(key, idx);
    }
    return idx;
  };
  const packMatrix = (m: number[]) => {
    if (m[1] === 0 && m[2] === 0) {
      const a = Math.round(m[0] * 1024);
      const d = Math.round(m[3] * 1024);
      if (a / 1024 === m[0] && d / 1024 === m[3]) {
        // Length 4 = scaled [a*1024, d*1024, tx, ty]
        return [a, d, m[4], m[5]];
      }
      // Length 5 = raw diagonal [m0, m3, tx, ty, 0]
      return [m[0], m[3], m[4], m[5], 0];
    }
    return m;
  };
  const packFrames = (frames: { matrix: number[]; color: number[] }[]) =>
    frames.map((f) => [packMatrix(f.matrix), internColor(f.color)]);
  const packColors = (list: number[][]) => list.map(internColor);
  const encodeNode = (node: any): any => {
    if (Array.isArray(node)) return node;
    if (!node || typeof node !== "object") return node;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      if (
        k === "sources" ||
        k === "sourceFile" ||
        k === "sourceFiles" ||
        k === "notes" ||
        k === "note"
      )
        continue;
      if (
        k === "frames" &&
        Array.isArray(v) &&
        v.length > 0 &&
        v[0] &&
        typeof v[0] === "object" &&
        "matrix" in v[0] &&
        "color" in v[0]
      ) {
        out.$f = packFrames(v as any);
      } else if (
        (k === "colors" || k === "deploy" || k === "character") &&
        Array.isArray(v) &&
        v.length > 0 &&
        Array.isArray(v[0]) &&
        v[0].length === 7
      ) {
        out[`$c_${k}`] = packColors(v as number[][]);
      } else if (v && typeof v === "object" && !Array.isArray(v)) {
        out[k] = encodeNode(v);
      } else {
        out[k] = v;
      }
    }
    return out;
  };
  const tree = encodeNode(raw);
  const payload = JSON.stringify({ c: colors, t: tree });
  const getters = Object.keys(tree)
    .map((k) => {
      const pub = k === "$f" ? "frames" : k.startsWith("$c_") ? k.slice(3) : k;
      return `get ${JSON.stringify(pub)}(){return U()[${JSON.stringify(pub)}];}`;
    })
    .join(",");
  return `const R=${JSON.stringify(payload)};
let C;
function U(){
  if(C)return C;
  const d=JSON.parse(R),cols=d.c;
  const decM=m=>m.length===4?[m[0]/1024,0,0,m[1]/1024,m[2],m[3]]:m.length===5?[m[0],0,0,m[1],m[2],m[3]]:m;
  const dec=n=>{
    if(!n||typeof n!=="object"||Array.isArray(n))return n;
    const o={};
    for(const k in n){
      const v=n[k];
      if(k==="$f")o.frames=v.map(f=>({matrix:decM(f[0]),color:cols[f[1]]}));
      else if(k.startsWith("$c_"))o[k.slice(3)]=v.map(i=>cols[i]);
      else o[k]=dec(v);
    }
    return o;
  };
  return C=dec(d.t);
}
export default {${getters}};
`;
}

/**
 * Compacts `src/render/charge-marker-data.json` (18.5 kB -> ~2 kB) with lazy
 * hydration that reconstructs every NativeData field read by `charge-marker.ts`.
 */
export function buildChargeMarkerModule(raw: any): string {
  const colors: number[][] = [];
  const colorMap = new Map<string, number>();
  const internColor = (c: number[]) => {
    const key = c.join(",");
    let idx = colorMap.get(key);
    if (idx === undefined) {
      idx = colors.length;
      colors.push(c);
      colorMap.set(key, idx);
    }
    return idx;
  };
  const bindings: string[] = [];
  const bindingMap = new Map<string, number>();
  const internBinding = (b: string) => {
    let idx = bindingMap.get(b);
    if (idx === undefined) {
      idx = bindings.length;
      bindings.push(b);
      bindingMap.set(b, idx);
    }
    return idx;
  };
  const clips: Record<string, unknown> = {};
  for (const [name, clip] of Object.entries<any>(raw.clips)) {
    const frames = clip.frames.map((frame: any[]) =>
      frame.map((part) => {
        const m = part.matrix;
        const pm = m[1] === 0 && m[2] === 0 ? [m[0], m[3], m[4], m[5]] : m;
        return [
          part.text,
          internBinding(part.binding),
          pm,
          internColor(part.color),
        ];
      }),
    );
    clips[name] = [clip.fps, frames];
  }
  const payload = JSON.stringify({
    c: colors,
    b: packPipeStrings(bindings),
    l: clips,
    t: raw.texts,
    tr: raw.translations,
    s: raw.shapes,
    a: raw.audio,
  });
  return `const R=${JSON.stringify(payload)};
let C;
function U(){
  if(C)return C;
  const d=JSON.parse(R),cols=d.c,B=d.b?d.b.split("|"):[],clips={};
  const decM=m=>m.length===4?[m[0],0,0,m[1],m[2],m[3]]:m;
  for(const k in d.l){
    const cl=d.l[k];
    clips[k]={fps:cl[0],frames:cl[1].map(fr=>fr.map(p=>({text:p[0],binding:B[p[1]],matrix:decM(p[2]),color:cols[p[3]]})))};
  }
  return C={clips,texts:d.t,translations:d.tr,shapes:d.s,audio:d.a};
}
export default {get clips(){return U().clips;},get texts(){return U().texts;},get translations(){return U().translations;},get shapes(){return U().shapes;},get audio(){return U().audio;}};
`;
}

/**
 * Compacts `src/render/screen-shake-data.json` (6.4 kB -> ~1.2 kB) with lazy
 * hydration and interned component lists.
 */
export function buildScreenShakeModule(raw: any): string {
  const compTable: unknown[] = [];
  const compMap = new Map<string, number>();
  const intern = (arr: any[]) => {
    const packed = arr.map((c) => [c.effect, c.delay, c.duration]);
    const key = JSON.stringify(packed);
    let idx = compMap.get(key);
    if (idx === undefined) {
      idx = compTable.length;
      compTable.push(packed);
      compMap.set(key, idx);
    }
    return idx;
  };
  const profiles: Record<string, Record<string, unknown>> = {};
  for (const [profile, phases] of Object.entries<Record<string, any>>(
    raw.profiles,
  )) {
    const out: Record<string, unknown> = {};
    for (const [phase, entry] of Object.entries<any>(phases)) {
      const ci = intern(entry.components ?? []);
      const ei = intern(entry.enemyComponents ?? []);
      out[phase] = ci === ei ? ci : [ci, ei];
    }
    profiles[profile] = out;
  }
  const payload = JSON.stringify({ c: compTable, p: profiles });
  return `const R=${JSON.stringify(payload)};
let C;
function U(){
  if(C)return C;
  const d=JSON.parse(R),comps=d.c.map(a=>a.map(x=>({effect:x[0],delay:x[1],duration:x[2]}))),profiles={};
  for(const k in d.p){
    const src=d.p[k],dst={};
    for(const ph in src){
      const v=src[ph];
      if(Array.isArray(v))dst[ph]={components:comps[v[0]],enemyComponents:comps[v[1]]};
      else{const c=comps[v];dst[ph]={components:c,enemyComponents:c};}
    }
    profiles[k]=dst;
  }
  return C=profiles;
}
export default {radiusFactor:${JSON.stringify(raw.radiusFactor)},angleFactor:${JSON.stringify(raw.angleFactor)},get profiles(){return U();}};
`;
}

/**
 * Compacts `src/game/placement-bounds-data.json` (5.5 kB -> ~1.3 kB) using
 * bitmask card flags and compact body footprints.
 */
export function buildPlacementBoundsModule(raw: any): string {
  const cards: Record<string, number> = {};
  for (const [k, v] of Object.entries<any>(raw.cards)) {
    cards[k] = (v.flying ? 1 : 0) | (v.canDeployOnEnemySide ? 2 : 0);
  }
  const bodies: Record<string, unknown> = {};
  for (const [k, v] of Object.entries<any>(raw.bodies)) {
    bodies[k] =
      v.noDeployWidth === 0 && v.noDeployHeight === 0
        ? v.tileSize
        : [v.tileSize, v.noDeployWidth, v.noDeployHeight];
  }
  const payload = JSON.stringify({
    u: raw.sourceUnitsPerTile,
    w: raw.width,
    h: raw.height,
    c: cards,
    b: bodies,
  });
  return `const R=${JSON.stringify(payload)};
let C;
function U(){
  if(C)return C;
  const d=JSON.parse(R),cards={},bodies={};
  for(const k in d.c){const f=d.c[k];cards[k]={flying:!!(f&1),canDeployOnEnemySide:!!(f&2)};}
  for(const k in d.b){const v=d.b[k];bodies[k]=Array.isArray(v)?{tileSize:v[0],noDeployWidth:v[1],noDeployHeight:v[2]}:{tileSize:v,noDeployWidth:0,noDeployHeight:0};}
  return C={sourceUnitsPerTile:d.u,width:d.w,height:d.h,cards,bodies};
}
export default {get sourceUnitsPerTile(){return U().sourceUnitsPerTile;},get width(){return U().width;},get height(){return U().height;},get cards(){return U().cards;},get bodies(){return U().bodies;}};
`;
}

const FILTER_TIMELINE_FILES = new Set([
  "/src/render/deploy-filter-data.json",
  "/src/render/bandit-filter-data.json",
  "/src/render/bat-wiggle-data.json",
  "/src/render/clone-filter-data.json",
  "/src/render/poison-filter-data.json",
  "/src/render/charge-filter-data.json",
  "/src/render/rage-filter-data.json",
  "/src/render/cold-filter-data.json",
]);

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

// Store the repeated column names once for the 510 prize rows and 274 tasks.
// Keep the authored tables intact for tools and development builds.
export function buildCollectionModule(raw: typeof import("../../src/game/apk-collection.json")) {
  const packed = {
    ...raw,
    track: raw.track.map(r => [r.amount, r.arena, r.at, r.key, r.kind]),
    rewards: raw.rewards.map(r => [r.alt, r.amount, r.at, r.key, r.kind]),
    mastery: Object.fromEntries(Object.entries(raw.mastery).map(([card, tasks]) =>
      [card, tasks.map(t => [t.kind, t.level, t.single, t.tiers])])),
  };
  return `const data=JSON.parse(${JSON.stringify(JSON.stringify(packed))});
data.track=data.track.map(([amount,arena,at,key,kind])=>({amount,arena,at,key,kind}));
data.rewards=data.rewards.map(([alt,amount,at,key,kind])=>({alt,amount,at,key,kind}));
for(const id of Object.keys(data.mastery))
  data.mastery[id]=data.mastery[id].map(([kind,level,single,tiers])=>({kind,level,single,tiers}));
export default data;`;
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
      if (clean.endsWith("/src/game/apk-collection.json"))
        return buildCollectionModule(data);
      if (clean.endsWith("/src/game/combat-audio-data.json"))
        return buildCombatAudioModule(data);
      if (clean.endsWith("/src/game/death-audio-data.json"))
        return buildDeathAudioModule(data);
      if (clean.endsWith("/src/game/combat-data.json"))
        return buildCombatDataModule(data);
      if (clean.endsWith("/src/game/placement-bounds-data.json"))
        return buildPlacementBoundsModule(data);
      if (clean.endsWith("/src/render/destruction-data.json"))
        return buildDestructionModule(data);
      if (clean.endsWith("/src/render/charge-marker-data.json"))
        return buildChargeMarkerModule(data);
      if (clean.endsWith("/src/render/screen-shake-data.json"))
        return buildScreenShakeModule(data);
      for (const suffix of FILTER_TIMELINE_FILES) {
        if (clean.endsWith(suffix)) return buildFilterTimelineModule(data);
      }
      const stripped = stripNonRuntimeProvenance(data);
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(stripped))});`;
    },
  };
}
