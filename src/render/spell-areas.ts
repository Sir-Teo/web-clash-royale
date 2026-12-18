import * as T from "three";
import freezeArt from "../game/freeze-data.json" with { type: "json" };
import graveyardArt from "../game/graveyard-data.json" with { type: "json" };
import type { AreaEffect } from "../game/engine";
import type { EffectLibrary, EffectSprite } from "./effects";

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
      ...(visual.card === "graveyard" || visual.card === "ice-golem" ? { scale: visual.radius.mesh.scale.x } : {}),
    }));
  }

  update(areas: readonly AreaEffect[]) {
    if (areas.length === 0 && this.visuals.size === 0) return;
    const active = this.activeIds;
    active.clear();
    for (let i = 0; i < areas.length; i++) {
      const area = areas[i];
      if (area.card === "lightning" || (area.card === "ice-golem" && !area.storm) || area.card === "heal") continue;
      active.add(area.id);
      let visual = this.visuals.get(area.id);
      if (visual?.team !== area.team || visual.card !== area.card) {
        if (visual) this.release(area.id, visual);
        const groundName =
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
                    : "Poison_radius";
        const radiusName =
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
                      : "spell_poison_radius_red";
        const ground = groundName ? this.effects.make(groundName) : null;
        const radius = this.effects.make(radiusName);
        if ((groundName && !ground) || !radius) continue;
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
      const age = Math.max(0, area.duration - area.remaining);
      const frame = Math.floor(age * 30 + 1e-6);
      const px = area.x - 9;
      const pz = area.y - 16;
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
