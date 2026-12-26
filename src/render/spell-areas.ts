import * as T from "three";
import layers from "./apk-spell-layers.json" with {type:"json"};
import { isExtraSpell, type ExtraSpell } from "../game/extra-spells";
import cloud from "../game/apk-cloud-settings.json" with { type: "json" };
import freezeArt from "../game/freeze-data.json" with { type: "json" };
import graveyardArt from "../game/graveyard-data.json" with { type: "json" };
import type { AreaEffect } from "../game/engine";
import type { EffectLibrary, EffectSprite } from "./effects";

type Emitter = typeof layers.vine;

function animateEmitter(library: EffectLibrary, sprite: EffectSprite, age: number, layer: Emitter) {
  const time = age - layer.delay;
  sprite.mesh.visible = time >= 0 && time < layer.life;
  if (!sprite.mesh.visible) return;
  sprite.mesh.scale.setScalar(T.MathUtils.lerp(layer.start,layer.end,time/layer.life));
  library.animate(sprite,time);
}

function spellClips(id: ExtraSpell, team: AreaEffect["team"]): [string|null,string] {
  switch (id) {
    case "earthquake": return [layers.quake.clip,"spell_poison_radius_"+team];
    case "goblin-curse": return [layers.curseIntro.clip,layers.curse.clip];
    case "vines": return [layers.vineBurst.clip,layers.vine.clip];
    case "void": return [layers.voidIntro.clip,layers.void.clip];
    case "barbarian-barrel": return [null,"barb_barrel_roll_projectile_"+team];
    case "royal-delivery": return [layers.deliveryShadow.clip,
      team==="blue" ? layers.deliveryBlue.clip : layers.deliveryRed.clip];
    case "giant-snowball": return [null,team==="blue" ? "snowball_projectile" : "snowball_projectile_enemy"];
  }
}

interface Visual {
  team: AreaEffect["team"];
  card: AreaEffect["card"];
  ground: EffectSprite | null;
  radius: EffectSprite;
  frame: number;
}

/** Source ground and radius clips follow active persistent spell areas. */
export class NativeSpellAreas {
  private visuals = new Map<number, Visual>();
  private activeIds = new Set<number>();

  constructor(
    private scene: T.Scene,
    private effects: EffectLibrary,
  ) {}

  get state() {
    return [...this.visuals.entries()].map(([id, visual]) => ({
      id,
      team: visual.team,
      card: visual.card,
      frame: visual.frame,
      ...(isExtraSpell(visual.card) && {clip:visual.radius.name,visible:visual.radius.mesh.visible,
        y:visual.radius.mesh.position.z+16,height:visual.radius.mesh.position.y}),
      ...(visual.card === "graveyard" || visual.card === "ice-golem" || visual.card === "tornado" ? { scale: visual.radius.mesh.scale.x } : {}),
    }));
  }

  update(areas: readonly AreaEffect[], camera?: T.Camera) {
    if (areas.length === 0 && this.visuals.size === 0) return;
    const active = this.activeIds;
    active.clear();
    for (let i = 0; i < areas.length; i++) {
      const area = areas[i];
      if (area.card === "lightning" || (area.card === "ice-golem" && !area.storm) || area.card === "heal") continue;
      // The second roll already has a body rig. Never paint a spell disk under it.
      if (area.rider !== undefined) continue;
      const extra = isExtraSpell(area.card) ? area.card : undefined;
      active.add(area.id);
      let visual = this.visuals.get(area.id);
      if (visual?.team !== area.team || visual.card !== area.card) {
        if (visual) this.release(area.id, visual);
        const [groundName,radiusName] = extra ? spellClips(extra,area.team) : [
          area.card === "clone"
            ? "clone_effect_ground"
            : area.card === "graveyard"
              ? area.team === "blue"
                ? "Graveyard_ground_area_blue"
                : "Graveyard_ground_area_red"
              : area.card === "tornado"
                ? null
                : area.card === "freeze" || area.storm
                  ? area.team === "blue"
                    ? "freeze_effect_ground"
                    : "freeze_effect_ground_red"
                  : area.card === "rage"
                    ? "rage_effect_ground"
                    : "Poison_radius",
          area.card === "clone"
            ? area.team === "blue"
              ? "spell_clone_radius_blue"
              : "spell_clone_radius_red"
            : area.card === "graveyard"
              ? area.team === "blue"
                ? "spell_graveyard_radius_blue"
                : "spell_graveyard_radius_red"
              : area.card === "tornado"
                ? area.team === "blue"
                  ? "spell_tornado_radius_blue"
                  : "spell_tornado_radius_red"
                : area.card === "freeze" || area.storm
                  ? area.team === "blue"
                    ? "spell_freeze_radius_blue"
                    : "spell_freeze_radius_red"
                  : area.card === "rage"
                    ? area.team === "blue"
                      ? "spell_rage_radius_blue"
                      : "spell_rage_radius_red"
                    : area.team === "blue"
                      ? "spell_poison_radius_blue"
                      : "spell_poison_radius_red"];
        const ground = groundName ? this.effects.make(groundName) : null;
        const radius = this.effects.make(radiusName);
        if ((groundName && !ground) || !radius) continue;
        if (area.sparks) {
          const scale = area.radius / 3.5;
          ground?.mesh.scale.setScalar(scale);
          radius.mesh.scale.setScalar(scale);
        }
        if (area.card === "graveyard" || area.storm) {
          const scale = area.radius / (area.storm ? freezeArt.radius : graveyardArt.radius);
          ground?.mesh.scale.setScalar(scale);
          radius.mesh.scale.setScalar(scale);
        }
        let idx = 0;
        if (ground) {
          // Clone's 181-frame ground export includes a tall rising shaft;
          // retain its upright SWF orientation instead of laying it flat.
          ground.mesh.rotation.x = area.card === "clone" ? 0 : -Math.PI / 2;
          ground.mesh.renderOrder = 0.25;
          this.scene.add(ground.mesh);
          idx = 1;
        }
        radius.mesh.rotation.x = -Math.PI / 2;
        radius.mesh.renderOrder = 0.25 + idx * 0.01;
        this.scene.add(radius.mesh);
        visual = { team: area.team, card: area.card, ground, radius, frame: 0 };
        this.visuals.set(area.id, visual);
      }
      // A rewind can reuse the same area ID for a different size of vortex.
      if (area.card === "tornado" && area.nativeTornado)
        visual.radius.mesh.scale.setScalar(area.radius / cloud.cards.tornado.radius);
      const age = Math.max(0, area.duration - area.remaining);
      const frame = Math.floor(age * 30 + 1e-6);
      const px = area.x - 9;
      const pz = area.y - 16;
      if (extra) {
        const {radius,ground} = visual;
        radius.mesh.position.set(px,0.215,pz);
        ground?.mesh.position.set(px,0.21,pz);
        if (extra === "barbarian-barrel" || extra === "giant-snowball") {
          const launch = area.roll?.launch ?? area.duration;
          const progress = Math.min(1,age/launch);
          if (!area.roll && extra === "barbarian-barrel")
            radius.mesh.position.z += (area.team==="blue" ? -1 : 1)*4.5*progress;
          radius.mesh.position.y = 0.95 + (1-progress)*1.35 + Math.sin(progress*Math.PI)*1.2;
          if (camera) radius.mesh.quaternion.copy(camera.quaternion);
          else radius.mesh.quaternion.identity();
          radius.mesh.rotateZ(area.team==="blue" ? Math.PI/2 : -Math.PI/2);
          this.effects.animate(radius,age,true);
        } else if (extra === "royal-delivery") {
          animateEmitter(this.effects,ground!,age,layers.deliveryShadow);
          animateEmitter(this.effects,radius,age,area.team==="blue" ? layers.deliveryBlue : layers.deliveryRed);
          if (camera) radius.mesh.quaternion.copy(camera.quaternion);
        } else if (extra === "vines") {
          animateEmitter(this.effects,ground!,age,layers.vineBurst);
          animateEmitter(this.effects,radius,age,layers.vine);
        } else if (extra === "earthquake") {
          animateEmitter(this.effects,ground!,age,layers.quake);
          this.effects.animate(radius,age);
        } else {
          const intro = extra==="void" ? layers.voidIntro : layers.curseIntro;
          ground!.mesh.visible = age < 0.5;
          ground!.mesh.scale.setScalar(intro.scale);
          if (ground!.mesh.visible) this.effects.animate(ground!,age);
          radius.mesh.visible = age >= 0.5;
          radius.mesh.scale.setScalar(extra==="void" ? layers.void.scale : layers.curse.scale);
          if (radius.mesh.visible) this.effects.animate(radius,extra==="void" ? age-0.5 : age);
        }
        visual.frame = frame;
        continue;
      }
      let idx = 0;
      if (visual.ground) {
        visual.ground.mesh.position.set(px, 0.21, pz);
        this.effects.frame(visual.ground, frame);
        idx = 1;
      }
      visual.radius.mesh.position.set(px, 0.21 + idx * 0.002, pz);
      this.effects.frame(visual.radius, frame);
      visual.frame = frame;
    }
    if (this.visuals.size > active.size) {
      for (const [id, visual] of this.visuals)
        if (!active.has(id)) this.release(id, visual);
    }
  }

  clear() {
    for (const [id, visual] of this.visuals) this.release(id, visual);
  }

  private release(id: number, visual: Visual) {
    if (visual.ground) this.scene.remove(visual.ground.mesh);
    this.scene.remove(visual.radius.mesh);
    this.visuals.delete(id);
  }
}
