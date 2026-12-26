import * as T from "three";
import { CARD_EFFECT_RULES, CURRENT_RULES } from "../game/match-pacing";
import { cardsForRules } from "../game/cards";
import type { Hero } from "../game/heroes";
import type { CardId } from "../game/cards";
import { entityVisualHeight } from "../game/battle-core";
import type { Point } from "../game/engine";
import { deploymentBody, deploymentPositions } from "../game/deployment";
import type { DeploymentYBounds } from "../game/placement-bounds";
import { troopModel } from "./models";
import { evolutionSprite, SpriteLibrary } from "./sprites";
import type { AnimatedSprite, SpriteState } from "./sprites";

export class DeploymentPreview {
  readonly object = new T.Group();
  private card: CardId | null = null;
  private version = CURRENT_RULES;
  private layout?: {
    x: number;
    y: number;
    mirrored?: true;
    low?: number;
    high?: number;
    valid: boolean;
    first: CardId;
    general: boolean;
    evolved: boolean;
    hero?: Hero;
    points: Point[];
  };
  private units: {
    object: T.Group;
    sprite?: AnimatedSprite;
    state: SpriteState;
  }[] = [];
  private materials = new Set<T.Material>();
  constructor(
    private library: SpriteLibrary,
    private building: (id: CardId, evolved: boolean) => T.Group,
  ) {
    this.object.visible = false;
  }
  get nativeCount() {
    let count = 0;
    for (const unit of this.units) if (unit.sprite) count++;
    return count;
  }
  get positions(): readonly Point[] {
    return this.layout?.points ?? [];
  }
  get artwork() {
    return this.units.map(u => u.sprite?.asset.data.textures[0]?.file ?? u.object.userData.artwork);
  }
  get count() {
    return this.units.length;
  }
  show(id: CardId, point: Point, valid: boolean, rulesVersion = CURRENT_RULES, armyViewMirrored?: true, yBounds?: DeploymentYBounds, cost?: number | null, evolved = false, hero?: Hero) {
    // Aim can stay fixed while the match advances. Keep the animation running
    // but only reposition bodies when the formation or its legal bounds move.
    const last = this.layout;
    const first = deploymentBody(id, 0, rulesVersion, cost);
    const general = evolved && id === "skeleton-army" && rulesVersion >= CARD_EFFECT_RULES;
    const same = last && last.first === first && last.general === general &&
      last.evolved === evolved && last.hero === hero && this.card === id && this.version === rulesVersion;
    if (same &&
        last.x === point.x && last.y === point.y && last.mirrored === armyViewMirrored &&
        last.low === yBounds?.[0] && last.high === yBounds?.[1]) {
      this.object.visible = true;
      if (last.valid !== valid) {
        last.valid = valid;
        this.tint(valid);
      }
      return;
    }
    const points = deploymentPositions(id, point, "blue", undefined, rulesVersion, armyViewMirrored, yBounds);
    if (general) points.unshift({ x: point.x, y: Math.min(31.2, point.y + 1) });
    const cards = cardsForRules(rulesVersion);
    if (!same || this.units.length !== points.length) {
      this.clear();
      this.card = id;
      this.version = rulesVersion;
      const card = cards[id],
        materialCopies = new Map<T.Material, T.Material>();
      for (let i = 0; i < points.length; i++) {
        const body = deploymentBody(id, i, rulesVersion, cost);
        let object: T.Group, sprite: AnimatedSprite | undefined;
        // Only the General wears the special rig. His followers are ordinary Skeletons.
        const form = hero ? `hero-${hero}` as const :
          evolved && (id !== "skeleton-army" || (general && i === 0)) ? evolutionSprite(body, 1) : undefined;
        sprite = (form && this.library.make(form)) || undefined;
        if (card.kind === "building" && !sprite) object = this.building(id, evolved);
        else {
          sprite ??= this.library.make(body, true) ?? undefined;
          object = sprite ? new T.Group() : troopModel(body, "blue").group;
          if (sprite) object.add(sprite.mesh);
          else object.rotation.y = Math.PI;
        }
        object.traverse((child) => {
          if (!(child instanceof T.Mesh)) return;
          const originals: T.Material[] = Array.isArray(child.material)
            ? child.material
            : [child.material];
          const copies = originals.map((original) => {
            let copy = materialCopies.get(original);
            if (!copy) {
              copy = original.clone();
              copy.onBeforeCompile = original.onBeforeCompile;
              copy.customProgramCacheKey = original.customProgramCacheKey;
              copy.transparent = true;
              copy.depthWrite = false;
              copy.opacity = 0.56;
              this.materials.add(copy);
              materialCopies.set(original, copy);
              if (original.userData.previewOwned) original.dispose();
            }
            return copy;
          });
          child.material = Array.isArray(child.material) ? copies : copies[0];
          child.castShadow = false;
          child.renderOrder = 5;
        });
        this.object.add(object);
        this.units.push({
          object,
          sprite,
          state: {
            id: i,
            card: body,
            squadSlot: body === "three-musketeers" ? i : undefined,
            team: "blue",
            x: 0,
            y: 0,
            attack: 0,
            interval: cards[body].interval,
            move: 0,
            deploy: 0,
          },
        });
      }
    }
    this.object.visible = true;
    for (let i = 0; i < points.length; i++) {
      const unit = this.units[i], { x, y } = points[i];
      const body = unit.state.card as CardId;
      const height = entityVisualHeight({ card: body, air: !!cards[body].air || (evolved && body === "royal-hogs") }, rulesVersion);
      unit.object.position.set(x - 9, height, y - 16);
      unit.state.x = x;
      unit.state.y = y;
    }
    if (!this.layout || this.layout.valid !== valid) this.tint(valid);
    this.layout = {
      first, general, points, evolved, hero, x: point.x, y: point.y, mirrored: armyViewMirrored,
      low: yBounds?.[0], high: yBounds?.[1], valid,
    };
  }
  private tint(valid: boolean) {
    for (const m of this.materials) {
      (m as T.MeshBasicMaterial).color.set(valid ? 0xffffff : 0xff6677);
      m.opacity = valid ? 0.56 : 0.4;
    }
  }
  render(time: number, camera: T.Camera) {
    if (!this.object.visible) return;
    for (const unit of this.units) {
      if (unit.sprite)
        this.library.update(
          unit.sprite,
          unit.state,
          undefined,
          false,
          time,
          camera,
        );
      else if (cardsForRules(this.version)[unit.state.card as CardId].kind === "building")
        unit.object.traverse((o) => {
          if (o.userData.billboard) o.quaternion.copy(camera.quaternion);
        });
    }
  }
  clear() {
    this.object.traverse((o) => {
      if (o instanceof T.Mesh && !o.geometry.userData.shared)
        o.geometry.dispose();
    });
    for (const material of this.materials) material.dispose();
    this.materials.clear();
    this.units = [];
    this.card = null;
    this.layout = undefined;
    this.object.clear();
    this.object.visible = false;
  }
}
