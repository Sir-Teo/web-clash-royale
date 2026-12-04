import * as T from "three";
import { mat } from "./models";

interface Particle {
  position: T.Vector3;
  velocity: T.Vector3;
  color: T.Color;
  size: number;
  life: number;
  max: number;
}

/** Small solid sparks share a single draw while keeping independent physics. */
export class LegacyParticles {
  private particles: Particle[] = [];
  private pool: Particle[] = [];
  private mesh: T.InstancedMesh | null = null;
  private geometry = new T.IcosahedronGeometry(1, 0);
  private matrix = new T.Matrix4();
  private scale = new T.Vector3();
  private rotation = new T.Quaternion();
  private colorsDirty = false;

  constructor(private scene: T.Scene) {}

  get count() {
    return this.particles.length;
  }

  burst(position: T.Vector3, color: number, size: number, life: number, speed: number) {
    if (this.particles.length > 400) return;
    const p = this.pool.pop();
    if (p) {
      p.position.copy(position);
      p.velocity.set(
        (Math.random() - 0.5) * speed,
        Math.random() * speed,
        (Math.random() - 0.5) * speed,
      );
      p.color.setHex(color);
      p.size = size;
      p.life = life;
      p.max = life;
      this.particles.push(p);
    } else {
      this.particles.push({
        position: position.clone(),
        velocity: new T.Vector3(
          (Math.random() - 0.5) * speed,
          Math.random() * speed,
          (Math.random() - 0.5) * speed,
        ),
        color: new T.Color(color),
        size,
        life,
        max: life,
      });
    }
    this.colorsDirty = true;
  }

  update(dt: number) {
    const particles = this.particles;
    const before = particles.length;
    if (before === 0) return;
    let live = 0;
    for (let i = 0; i < before; i++) {
      const particle = particles[i];
      particle.life -= dt;
      if (particle.life > 0) {
        particle.velocity.y -= dt * 5;
        particle.position.addScaledVector(particle.velocity, dt);
        particles[live++] = particle;
      } else {
        this.pool.push(particle);
      }
    }
    particles.length = live;
    if (live !== before) this.colorsDirty = true;
    if (live === 0) {
      if (this.mesh) this.mesh.visible = false;
      return;
    }
    if (!this.mesh || this.mesh.instanceMatrix.count < live) {
      if (this.mesh) {
        this.scene.remove(this.mesh);
        this.mesh.dispose();
      }
      const capacity = 2 ** Math.ceil(Math.log2(live));
      this.mesh = new T.InstancedMesh(this.geometry, mat(0xffffff), capacity);
      this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.mesh.frustumCulled = false;
      this.mesh.matrixAutoUpdate = false;
      this.mesh.matrixWorldAutoUpdate = false;
      this.scene.add(this.mesh);
      this.colorsDirty = true;
    }
    for (let i = 0; i < live; i++) {
      const particle = particles[i];
      const size = particle.size * Math.max(0, particle.life / particle.max);
      this.scale.setScalar(size);
      this.matrix.compose(particle.position, this.rotation, this.scale);
      this.mesh.setMatrixAt(i, this.matrix);
      if (this.colorsDirty) this.mesh.setColorAt(i, particle.color);
    }
    this.mesh.count = live;
    this.mesh.visible = true;
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, live * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.colorsDirty && this.mesh.instanceColor) {
      this.mesh.instanceColor.clearUpdateRanges();
      this.mesh.instanceColor.addUpdateRange(0, live * 3);
      this.mesh.instanceColor.needsUpdate = true;
    }
    this.colorsDirty = false;
  }

  clear() {
    this.particles = [];
    this.pool = [];
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.dispose();
      this.mesh = null;
    }
    this.colorsDirty = false;
  }

  destroy() {
    this.clear();
    this.geometry.dispose();
  }
}
