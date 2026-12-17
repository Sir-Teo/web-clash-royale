import * as T from "three";
import { entityProjectileStartHeight, projectileHitHeight } from "../game/battle-core";
import type { Entity } from "../game/engine";
import type { EffectLibrary, EffectSprite } from "./effects";
import infernoTower from "../game/inferno-tower-data.json" with { type: "json" };

interface BeamActor {
  target: number;
  stage: 0 | 1 | 2;
  beam: EffectSprite;
  muzzle: EffectSprite;
  hit: EffectSprite;
}

const BEAMS = ["inferno_dragon_beam", "inferno_dragon_beam1", "inferno_dragon_beam2"] as const;
const tmpSource = new T.Vector3();
const tmpDest = new T.Vector3();
const tmpProj = new T.Vector3();
const tmpOffset = new T.Vector3();
const tmpInvQuat = new T.Quaternion();

/** Original three-stage SWF beam, muzzle and target impact follow the live lock. */
export class NativeInfernoBeams {
  private actors = new Map<number, BeamActor>();
  private activeIds = new Set<number>();

  constructor(private scene: T.Scene, private effects: EffectLibrary) {}

  get hasActive() {
    return this.actors.size > 0;
  }

  get state() {
    return [...this.actors.entries()].map(([id, actor]) => ({
      id,
      target: actor.target,
      stage: actor.stage,
      beam: actor.beam.name,
    }));
  }

  update(entities: readonly Entity[], camera: T.Camera, version?: number) {
    const active = this.activeIds;
    active.clear();
    let invReady = false;
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      const lock = entity.inferno;
      if (!lock || entity.hp <= 0) continue;
      const tower = entity.card === "inferno-tower";
      if (entity.card !== "inferno-dragon" && !tower) continue;
      let target: Entity | undefined;
      for (let j = 0; j < entities.length; j++) {
        const candidate = entities[j];
        if (candidate.id === lock.target && candidate.hp > 0) {
          target = candidate;
          break;
        }
      }
      if (!target) continue;
      let actor = this.actors.get(entity.id);
      if (actor && actor.stage !== lock.stage) {
        this.release(actor);
        this.actors.delete(entity.id);
        actor = undefined;
      }
      if (!actor) {
        const beam = this.effects.make(tower
          ? infernoTower.beamArt[lock.stage] : BEAMS[lock.stage]);
        const muzzle = this.effects.make(tower
          ? infernoTower.muzzleArt[lock.stage]
          : lock.stage === 2 ? "inferno_shoot_st2" : "inferno_shoot");
        const hit = this.effects.make("inferno_hit_lines");
        if (!beam || !muzzle || !hit) continue;
        actor = { target: lock.target, stage: lock.stage, beam, muzzle, hit };
        this.actors.set(entity.id, actor);
        this.scene.add(beam.mesh, muzzle.mesh, hit.mesh);
      }
      active.add(entity.id);
      actor.target = lock.target;
      if (!invReady) {
        tmpInvQuat.copy(camera.quaternion).invert();
        invReady = true;
      }
      tmpSource.set(
        entity.x - 9,
        entityProjectileStartHeight(entity) ??
          (tower ? infernoTower.projectileStartHeight : 2.3),
        entity.y - 16,
      );
      tmpDest.set(target.x - 9, projectileHitHeight(target, version), target.y - 16);
      tmpProj.copy(tmpDest).sub(tmpSource).applyQuaternion(tmpInvQuat);
      const angle = Math.atan2(tmpProj.y, tmpProj.x);
      const bounds = (this.effects.asset!.data.clips[actor.beam.name] as unknown as { bounds: number[] }).bounds;
      const scaleX = Math.hypot(tmpProj.x, tmpProj.y) / ((bounds[2] - bounds[0]) / 30);
      tmpOffset.set(
        Math.cos(angle) * -bounds[0] / 30 * scaleX,
        Math.sin(angle) * -bounds[0] / 30 * scaleX,
        0,
      ).applyQuaternion(camera.quaternion);
      actor.beam.mesh.position.copy(tmpSource).add(tmpOffset);
      actor.beam.mesh.quaternion.copy(camera.quaternion);
      actor.beam.mesh.rotateZ(angle);
      actor.beam.mesh.scale.set(scaleX, 1, 1);
      actor.muzzle.mesh.position.copy(tmpSource);
      actor.muzzle.mesh.quaternion.copy(camera.quaternion);
      actor.muzzle.mesh.rotateZ(angle);
      actor.hit.mesh.position.copy(tmpDest);
      actor.hit.mesh.quaternion.copy(camera.quaternion);
      this.effects.animate(actor.beam, lock.elapsed, true);
      this.effects.animate(actor.muzzle, lock.elapsed, true);
      this.effects.animate(actor.hit, lock.elapsed, true);
    }
    if (this.actors.size > active.size) {
      for (const [id, actor] of this.actors)
        if (!active.has(id)) {
          this.release(actor);
          this.actors.delete(id);
        }
    }
  }

  clear() {
    for (const actor of this.actors.values()) this.release(actor);
    this.actors.clear();
  }

  private release(actor: BeamActor) {
    this.scene.remove(actor.beam.mesh, actor.muzzle.mesh, actor.hit.mesh);
  }
}
