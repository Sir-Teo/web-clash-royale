import * as T from "three";
import { entityProjectileStartHeight, projectileHitHeight } from "../game/battle-core";
import type { FrameEntities } from "./frame-entities";
import type { EffectLibrary, EffectSprite } from "./effects";
import infernoTower from "../game/inferno-tower-data.json" with { type: "json" };

interface BeamActor {
  frame: number;
  target: number;
  stage: number;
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
  private frame = 0;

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

  update(
    frame: FrameEntities,
    camera: T.Camera,
    version?: number,
    /** Ground position of the drawn body, in world units. */
    drawn: (id: number) => { x: number; z: number } | undefined = () => undefined,
  ) {
    const stamp = ++this.frame;
    let active = 0;
    let invReady = false;
    const sources = frame.infernos;
    for (let i = 0; i < sources.length; i++) {
      const entity = sources[i];
      const lock = entity.inferno!;
      const tower = entity.card === "inferno-tower";
      if (entity.card !== "inferno-dragon" && !tower) continue;
      const target = frame.get(lock.target);
      if (!target || target.hp <= 0) continue;
      let actor = this.actors.get(entity.id);
      const stage = lock.tankStage ?? lock.stage;
      if (!actor || actor.stage !== stage) {
        // There are three beam clips. Widen the hottest one for the fourth hit tier.
        const clip = Math.min(stage, BEAMS.length - 1);
        const beamName = tower ? infernoTower.beamArt[clip] : BEAMS[clip];
        const muzzleName = tower ? infernoTower.muzzleArt[clip]
          : clip === 2 ? "inferno_shoot_st2" : "inferno_shoot";
        if (!actor) {
          const beam = this.effects.make(beamName);
          const muzzle = this.effects.make(muzzleName);
          const hit = this.effects.make("inferno_hit_lines");
          if (!beam || !muzzle || !hit) continue;
          actor = { frame: stamp, target: lock.target, stage, beam, muzzle, hit };
          this.actors.set(entity.id, actor);
          this.scene.add(beam.mesh, muzzle.mesh, hit.mesh);
        } else {
          // All stages use the same atlas and materials. Animation selects
          // the new geometry below, including when a shield resets the beam.
          const clips = this.effects.asset?.data.clips;
          if (!clips?.[beamName] || !clips[muzzleName]) continue;
          actor.stage = stage;
          actor.beam.name = beamName;
          actor.muzzle.name = muzzleName;
        }
      }
      actor.frame = stamp;
      active++;
      actor.target = lock.target;
      if (!invReady) {
        tmpInvQuat.copy(camera.quaternion).invert();
        invReady = true;
      }
      const from = drawn(entity.id), to = drawn(target.id);
      tmpSource.set(
        from?.x ?? entity.x - 9,
        entityProjectileStartHeight(entity) ??
          (tower ? infernoTower.projectileStartHeight : 2.3),
        from?.z ?? entity.y - 16,
      );
      tmpDest.set(
        to?.x ?? target.x - 9,
        projectileHitHeight(target, version),
        to?.z ?? target.y - 16,
      );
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
      actor.beam.mesh.scale.set(scaleX, stage === 3 ? 1.45 : 1, 1);
      actor.muzzle.mesh.position.copy(tmpSource);
      actor.muzzle.mesh.quaternion.copy(camera.quaternion);
      actor.muzzle.mesh.rotateZ(angle);
      actor.hit.mesh.position.copy(tmpDest);
      actor.hit.mesh.quaternion.copy(camera.quaternion);
      this.effects.animate(actor.beam, lock.elapsed, true);
      this.effects.animate(actor.muzzle, lock.elapsed, true);
      this.effects.animate(actor.hit, lock.elapsed, true);
    }
    if (this.actors.size > active) {
      for (const [id, actor] of this.actors)
        if (actor.frame !== stamp) {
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
