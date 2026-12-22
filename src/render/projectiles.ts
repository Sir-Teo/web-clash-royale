import { facing, selectClip } from "./animation";
import { spriteGeometry, type AnimatedSprite, type SpriteLibrary } from "./sprites";
import * as T from "three";
import type { Entity, Projectile } from "../game/engine";
import { sphere } from "./models";
import { EffectLibrary } from "./effects";
import type { EffectSprite } from "./effects";
import { arrowOffsets } from "./arrow-volley";
import { leadFlight } from "./motion";

export interface ProjectileVisual {
  object: T.Group;
  sprites: EffectSprite[];
  unitShot?: AnimatedSprite;
  isShadow?: boolean[];
  groundDrop: boolean;
}
const tmpTangent = new T.Vector3();
const tmpFlight = { x: 0, y: 0 };
const tmpInvQuat = new T.Quaternion();
let cachedCamQx = NaN;
let cachedCamQy = NaN;
let cachedCamQz = NaN;
let cachedCamQw = NaN;
const ARROW_STYLES = new Set(["arrow", "arrows", "archers", "x-bow"]);
const SMALL_CANNON_STYLES = new Set(["musketeer", "three-musketeers", "mega-minion", "minions", "minion-horde"]);
const BOMB_STYLES = new Set(["bomber", "balloon"]);
const CANNON_STYLES = new Set(["cannon", "cannonball", "royal-giant"]);
const ARROW_SHADOW_STYLES = new Set([
  ...SMALL_CANNON_STYLES, "magic-archer", "archers", "baby-dragon", "bomber", "dart-goblin",
  "fire-spirits", "ice-spirit", "lava-hound", "lava-pup", "princess", "royal-giant",
  "spear-goblins", "goblin-giant", "ram-rider", "cannon", "mortar", "bomb-tower", "x-bow",
]);
function projectileShadow(style: Projectile["style"]) {
  if (ARROW_SHADOW_STYLES.has(style)) return "projectile_arrow_shadow";
  if (style === "bowler" || style === "executioner") return "bowler_projectile_shadow";
  if (style === "rocket" || style === "goblin-machine") return "projectile_shadow_rocket";
  if (style === "goblin-barrel") return "Barrel_shadow";
  if (style === "log-launch") return "log_projectile_shadow";
}
const SHADOW_SPRITES = new Set([
  "projectile_shadow_rocket",
  "log_projectile_shadow",
  "bowler_projectile_shadow",
  "Barrel_shadow",
  "projectile_arrow_shadow",
]);
export function rocketFlightPoint(p: Projectile, seconds: number) {
  const duration = Math.hypot(p.tx - p.x, p.ty - p.y) / (p.speed ?? 1);
  const t = T.MathUtils.clamp(seconds / Math.max(duration, 1e-8), 0, 1);
  return new T.Vector3(
    T.MathUtils.lerp(p.x, p.tx, t) - 9,
    T.MathUtils.lerp(p.fromHeight ?? 2.4, p.toHeight ?? 0.2, t) +
      Math.sin(t * Math.PI) * (p.arc ?? 6),
    T.MathUtils.lerp(p.y, p.ty, t) - 16,
  );
}
export function logFlightPoint(p: Projectile, seconds: number) {
  const t = T.MathUtils.clamp(seconds / p.duration, 0, 1);
  return new T.Vector3(p.x - 9, 0.45, T.MathUtils.lerp(p.y, p.ty, t) - 16);
}
export function curvedFlightPoint(p: Projectile, seconds: number) {
  const duration = Math.hypot(p.tx - p.x, p.ty - p.y) / (p.speed ?? 1);
  const t = T.MathUtils.clamp(seconds / Math.max(duration, 1e-8), 0, 1);
  return new T.Vector3(
    T.MathUtils.lerp(p.x, p.tx, t) - 9,
    T.MathUtils.lerp(p.fromHeight ?? 0.8, p.toHeight ?? 0.6, t) +
      Math.sin(t * Math.PI) * (p.arc ?? 0),
    T.MathUtils.lerp(p.y, p.ty, t) - 16,
  );
}
export function executionerFlightSeconds(p: Projectile) {
  if (!p.turn || !p.speed) return 0;
  const distance = Math.hypot(p.turn.x - p.x, p.turn.y - p.y);
  return (Math.max(0, distance - 0.6) + distance) / p.speed;
}
export function executionerFlightPoint(p: Projectile, seconds: number) {
  const turn = p.turn ?? { x: p.tx, y: p.ty };
  const distance = Math.hypot(turn.x - p.x, turn.y - p.y) || 1;
  const ux = (turn.x - p.x) / distance, uy = (turn.y - p.y) / distance;
  const away = Math.max(0, distance - 0.6) / (p.speed ?? 1);
  const traveled = Math.max(0, seconds) * (p.speed ?? 1);
  const remaining = Math.max(0, seconds - away) * (p.speed ?? 1);
  const offset = seconds <= away
    ? Math.min(distance, 0.6 + traveled)
    : Math.max(0, distance - remaining);
  return new T.Vector3(p.x + ux * offset - 9,
    p.fromHeight ?? 3, p.y + uy * offset - 16);
}
export function projectileArt(p: Pick<Projectile, "style" | "team" | "heroArrow" | "evolved" | "net" | "burst" | "pellet">) {
  if (p.style === "magic-archer")
    return p.heroArrow ? "vmc_magicarcher_hero_projectile_arrow" : "magic_arrow_projectile_" + p.team;
  const style = p.style;
  if (ARROW_STYLES.has(style))
    return p.team === "blue"
      ? "projectile_arrow_basic"
      : "projectile_arrow_basic_enemy";
  if (style === "mortar") return "catapult_projectile1";
  if (style === "bomb-tower") return "projectile_bomb";
  if (style === "hunter") return p.net ? "evo_hunter_net_projectile" : "projectile_cannonball_small";
  if (style === "firecracker" && p.burst)
    return p.evolved ? "evofirecracker_projectile" : "firecracker_projectile";
  if (style === "firecracker" && p.pellet) return "firecracker_projectile2";
  if (style === "ice-spirit" && p.evolved) return "projectile_icespirit_evo";
  if (style === "ram-rider") return "bola_projectile";
  if (style === "minion-giant") return "vmc_miniongiant_projectile";
  if (style === "goblin-machine") return p.team === "blue" ? "projectile_goblin_rocket" : "projectile_goblin_rocket_enemy";
  if (style === "spear-goblins" || style === "goblin-giant") return "projectile_spear_360";
  if (style === "dart-goblin") return "projectile_arrow_basic";
  if (style === "ice-wizard") return "ice_wizard_projectile";
  if (style === "ice-spirit") return "projectile_icespirit";
  if (style === "fire-spirits") return "projectile_firespirit";
  if (style === "princess") return "projectile_princess";
  if (style === "bomb") return `balloon_bomb_${p.team}`;
  if (style === "giant-skeleton-bomb")
    return `giant_skeleton_bomb_${p.team}`;
  if (BOMB_STYLES.has(style)) return "projectile_bomb";
  if (CANNON_STYLES.has(style))
    return "projectile_cannonball_large";
  if (SMALL_CANNON_STYLES.has(style))
    return "projectile_cannonball_small";
  if (style === "giant-snowball") return p.team === "blue" ? "snowball_projectile" : "snowball_projectile_enemy";
  if (style === "fireball") return "fireball_projectile1";
  if (style === "rocket") return "projectile_rocket";
  if (style === "goblin-barrel") return "spell_goblin_barrel_projectile";
  if (style === "log-launch") return "log_projectile";
  if (style === "log")
    return p.team === "blue"
      ? "log_roll_projectile"
      : "log_roll_projectile_red";
  if (style === "bowler") return "bowler_projectile";
  if (style === "executioner") return "executioner_projectile";
  if (style === "sparky") return "zapMachine_projectile";
  if (style === "rage-bottle") return "rage_bottle_fall";
  if (style === "baby-dragon") return "dragon_projectile";
  if (style === "wizard") return "fireball_small";
  if (style === "lava-hound" || style === "lava-pup") return "particle_coal1";
  if (style === "witch") return "Tower_projectile1";
  return null;
}
export function makeProjectile(
  p: Projectile,
  library: EffectLibrary,
  units?: SpriteLibrary,
): ProjectileVisual {
  const object = new T.Group(),
    sprites: EffectSprite[] = [];
  if (p.style === "heal" || p.style === "furnace" || p.style === "hero-balloon-drop") {
    const unitShot = units?.make(p.style);
    if (unitShot) {
      object.add(unitShot.mesh);
      return { object, sprites, unitShot, groundDrop: false };
    }
  }
  const art = projectileArt(p),
    offsets =
      p.style === "arrows"
        ? arrowOffsets(p.id, p.delay !== undefined, p.team, p.towerDamage !== undefined)
        : [],
    count = offsets.length || 1;
  if (art)
    for (let i = 0; i < count; i++) {
      const sprite = library.make(art);
      if (!sprite) break;
      if (offsets.length)
        sprite.mesh.position.set(offsets[i].x, 0, offsets[i].y);
      object.add(sprite.mesh);
      sprites.push(sprite);
    }
  const shadowName = projectileShadow(p.style);
  if (shadowName && sprites.length) {
    const shadow = library.make(shadowName);
    if (shadow) {
      object.add(shadow.mesh);
      sprites.push(shadow);
    }
  }
  if (!sprites.length && p.style !== "zap" && p.style !== "tesla")
    sphere(object, 0, 0, 0, p.style === "fireball" ? 0.4 : 0.14, 0xffc561);
  const groundDrop = sprites.length > 0 &&
    (p.style === "bomb" || p.style === "giant-skeleton-bomb" || p.style === "rage-bottle");
  if (groundDrop && p.style === "giant-skeleton-bomb") sprites[0].mesh.scale.setScalar(1.25);
  const isShadow = sprites.map((sprite) => SHADOW_SPRITES.has(sprite.name));
  return { object, sprites, isShadow, groundDrop };
}
export function updateProjectile(
  v: ProjectileVisual,
  p: Projectile,
  library: EffectLibrary,
  camera: T.Camera,
  target?: Entity,
  lead = 0,
) {
  v.object.visible =
    !(p.delay && p.delay > 1e-8) && p.style !== "zap" && p.style !== "tesla";
  // A Cadet falls on its own curve. Other shots continue between ticks.
  if (p.dropHeight !== undefined || !v.object.visible) lead = 0;
  const progress = T.MathUtils.clamp(1 - (p.remaining - lead) / p.duration, 0, 1);
  const elapsed = p.elapsed === undefined ? undefined : p.elapsed + lead;
  // Version-1 replays do not have a flight point; preserve their visual path.
  const tx = p.flight ? p.tx : (target?.x ?? p.tx),
    ty = p.flight ? p.ty : (target?.y ?? p.ty);
  const flight = p.flight && leadFlight(p, lead, tmpFlight);
  const x = (flight?.x ?? T.MathUtils.lerp(p.x, tx, progress)) - 9;
  const z = (flight?.y ?? T.MathUtils.lerp(p.y, ty, progress)) - 16;
  const cq = camera.quaternion;
  if (v.groundDrop) {
    // The clip includes the fall. Draw the billboard one tile toward the
    // orthographic camera so its lower edge clears the turf at the same pixel.
    v.object.position.set(x, 0.2, z);
    const sprite = v.sprites[0];
    sprite.mesh.quaternion.copy(cq);
    sprite.mesh.position.set(0, 0, 1).applyQuaternion(cq);
    library.animate(sprite, elapsed ?? progress * p.duration);
    return;
  }
  const fromHeight = p.fromHeight ?? 1,
    toHeight = p.toHeight ?? 1;
  const arc = p.arc ?? (p.source === 0 ? 7 : 1.5);
  v.object.position.set(
    x,
    p.dropHeight ?? (T.MathUtils.lerp(fromHeight, toHeight, progress) +
      Math.sin(progress * Math.PI) * arc),
    z,
  );
  if (
    cq.x !== cachedCamQx ||
    cq.y !== cachedCamQy ||
    cq.z !== cachedCamQz ||
    cq.w !== cachedCamQw
  ) {
    cachedCamQx = cq.x;
    cachedCamQy = cq.y;
    cachedCamQz = cq.z;
    cachedCamQw = cq.w;
    tmpInvQuat.copy(cq).invert();
  }
  tmpTangent.set(
    tx - p.x,
    toHeight - fromHeight + Math.cos(progress * Math.PI) * Math.PI * arc,
    ty - p.y,
  );
  tmpTangent.applyQuaternion(tmpInvQuat);
  const angle = Math.atan2(tmpTangent.y, tmpTangent.x);
  if (v.unitShot) {
    const sprite = v.unitShot;
    const drop = p.dropHeight !== undefined;
    const face = drop ? facing(tx-p.x,ty-p.y) : undefined;
    const { frames, fps } = face ? selectClip(sprite.asset.data.clips,p.team,"idle",face.direction)
      : sprite.asset.data.clips["blue-projectile-1"];
    const directional = p.style === "heal";
    const index = directional
      ? Math.round(((angle / (2 * Math.PI) + 1) % 1) * frames.length) % frames.length
      : Math.floor((elapsed ?? progress * p.duration) * fps) % frames.length;
    const frame = frames[index];
    if (frame !== sprite.lastFrame) {
      sprite.mesh.geometry = spriteGeometry(sprite.asset, frame);
      sprite.lastFrame = frame;
    }
    sprite.mesh.quaternion.copy(cq);
    if (face) sprite.mesh.scale.x = face.flip ? -1 : 1;
    else if (!directional) sprite.mesh.rotateZ(angle);
    return;
  }
  const sprites = v.sprites;
  const isShadow = v.isShadow;
  for (let i = 0; i < sprites.length; i++) {
    const sprite = sprites[i];
    const name = sprite.name;
    if (isShadow ? isShadow[i] : SHADOW_SPRITES.has(name)) {
      sprite.mesh.position.set(0, -v.object.position.y + 0.205, 0);
      sprite.mesh.rotation.set(-Math.PI / 2, 0, 0);
      sprite.mesh.scale.setScalar(1.25);
      continue;
    }
    sprite.mesh.quaternion.copy(cq);
    if (p.style === "magic-archer") {
      // The normal arrow export points slightly below the horizontal.
      sprite.mesh.rotateZ(angle + (p.heroArrow ? 0 : 0.064));
    } else if (p.net) {
      sprite.mesh.rotateZ(angle + progress * Math.PI);
    } else if (p.style === "firecracker") {
      sprite.mesh.rotateZ(angle);
    } else if (p.style === "ram-rider") {
      sprite.mesh.rotateZ(angle + (elapsed ?? progress * p.duration) * 6 * Math.PI);
    } else if (p.style === "goblin-machine") {
      sprite.mesh.rotateZ(angle - Math.PI / 2);
    } else if (p.style === "minion-giant") {
      sprite.mesh.rotateZ(angle);
    } else if (name.includes("arrow_basic")) {
      library.frame(sprite, 7);
      sprite.mesh.rotateZ(angle);
    } else if (name === "projectile_spear_360") {
      library.frame(sprite, 4);
      sprite.mesh.rotateZ(angle + Math.PI / 2);
    } else if (name === "fireball_projectile1") {
      library.frame(sprite, 7);
      sprite.mesh.rotateZ(angle);
      sprite.mesh.scale.setScalar(1.4);
    } else if (name === "projectile_rocket") {
      // The source's 60 frames turn the missile in 3D. Its first frame gives
      // the clearest silhouette; align that nose with the projected flight.
      library.frame(sprite, 0);
      sprite.mesh.rotateZ(angle - Math.PI / 2);
      sprite.mesh.scale.setScalar(1.25);
    } else if (name === "log_projectile") {
      library.frame(sprite, 0);
      sprite.mesh.rotateZ(angle - Math.PI / 2);
      sprite.mesh.scale.setScalar(1.25);
    } else if (p.style === "giant-snowball") {
      library.animate(sprite,elapsed ?? progress*p.duration,true);
      sprite.mesh.rotateZ(angle-Math.PI/2);
    } else if (name === "spell_goblin_barrel_projectile") {
      library.animate(sprite, elapsed ?? progress * p.duration, true);
      sprite.mesh.rotateZ(angle - Math.PI / 2);
      sprite.mesh.scale.setScalar(1.35);
    } else if (name.startsWith("log_roll_projectile")) {
      library.animate(sprite, elapsed ?? 0, true);
      sprite.mesh.rotateZ(Math.PI / 2);
      sprite.mesh.scale.setScalar(1.4);
    } else if (name === "bowler_projectile") {
      library.animate(sprite, elapsed ?? 0, true);
      sprite.mesh.scale.setScalar(1.3);
    } else if (name === "catapult_projectile1") {
      library.animate(sprite, elapsed ?? 0, true);
      sprite.mesh.scale.setScalar(1.1);
    } else if (name === "executioner_projectile") {
      library.animate(sprite, elapsed ?? 0, true);
      sprite.mesh.scale.setScalar(1.1);
    } else if (name === "zapMachine_projectile") {
      library.animate(sprite, elapsed ?? 0, true);
      sprite.mesh.rotateZ(angle);
      sprite.mesh.scale.setScalar(1.1);
    } else if (name === "fireball_small" || name === "Tower_projectile1") {
      library.animate(sprite, elapsed ?? progress * p.duration, true);
      sprite.mesh.rotateZ(angle);
      sprite.mesh.scale.setScalar(0.45);
    } else if (
      name === "ice_wizard_projectile" ||
      name === "projectile_icespirit" ||
      name === "projectile_firespirit"
    ) {
      library.animate(sprite, elapsed ?? progress * p.duration, true);
      sprite.mesh.rotateZ(angle);
      sprite.mesh.scale.setScalar(0.65);
    } else if (name === "projectile_princess") {
      library.animate(sprite, elapsed ?? progress * p.duration, true);
      sprite.mesh.rotateZ(angle);
      sprite.mesh.scale.setScalar(0.8);
    } else if (name === "projectile_bomb") {
      sprite.mesh.rotateZ(
        p.style === "bomber" || p.style === "bomb-tower"
          ? progress * Math.PI * 2
          : 0,
      );
      sprite.mesh.scale.setScalar(p.style === "balloon" ? 0.85 : 0.6);
    } else if (name === "particle_coal1") {
      library.animate(sprite, elapsed ?? progress * p.duration, true);
      sprite.mesh.scale.setScalar(p.style === "lava-hound" ? 0.7 : 0.45);
    } else library.animate(sprite, elapsed ?? progress * p.duration, true);
  }
}
