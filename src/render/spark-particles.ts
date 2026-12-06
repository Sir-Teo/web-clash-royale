import * as T from "three";
import { mat } from "./models";

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
  size: number;
  life: number;
  invMax: number;
}

const colorScratch = new T.Color();

/** Small solid 3D sparks share one instanced mesh with flat scalar physics. */
export class SparkParticles {
  private particles: Spark[] = [];
  private pool: Spark[] = [];
  private mesh: T.InstancedMesh | null = null;
  private geometry = new T.IcosahedronGeometry(1, 0);
  private colorsDirty = false;

  constructor(private scene: T.Scene) {}

  get count() {
    return this.particles.length;
  }

  burst(
    position: T.Vector3,
    color: number,
    size: number,
    life: number,
    speed: number,
  ) {
    if (this.particles.length > 400) return;
    colorScratch.setHex(color);
    const vx = (Math.random() - 0.5) * speed;
    const vy = Math.random() * speed;
    const vz = (Math.random() - 0.5) * speed;
    const invMax = life > 0 ? 1 / life : 0;
    const p = this.pool.pop();
    if (p) {
      p.x = position.x;
      p.y = position.y;
      p.z = position.z;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.r = colorScratch.r;
      p.g = colorScratch.g;
      p.b = colorScratch.b;
      p.size = size;
      p.life = life;
      p.invMax = invMax;
      this.particles.push(p);
    } else {
      this.particles.push({
        x: position.x,
        y: position.y,
        z: position.z,
        vx,
        vy,
        vz,
        r: colorScratch.r,
        g: colorScratch.g,
        b: colorScratch.b,
        size,
        life,
        invMax,
      });
    }
    this.colorsDirty = true;
  }

  update(dt: number) {
    const particles = this.particles;
    const before = particles.length;
    if (before === 0) return;
    let live = 0;
    const gravity = dt * 5;
    for (let i = 0; i < before; i++) {
      const p = particles[i];
      p.life -= dt;
      if (p.life > 0) {
        p.vy -= gravity;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        particles[live++] = p;
      } else {
        this.pool.push(p);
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
      const capacity = 1 << Math.ceil(Math.log2(live));
      this.mesh = new T.InstancedMesh(this.geometry, mat(0xffffff), capacity);
      this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.mesh.frustumCulled = false;
      this.mesh.matrixAutoUpdate = false;
      this.mesh.matrixWorldAutoUpdate = false;
      this.mesh.instanceColor = new T.InstancedBufferAttribute(
        new Float32Array(capacity * 3),
        3,
      );
      this.scene.add(this.mesh);
      this.colorsDirty = true;
    }
    const matArr = this.mesh.instanceMatrix.array as Float32Array;
    const colAttr = this.mesh.instanceColor;
    const colArr = this.colorsDirty && colAttr ? (colAttr.array as Float32Array) : null;
    for (let i = 0; i < live; i++) {
      const p = particles[i];
      const s = p.size * (p.life > 0 ? p.life * p.invMax : 0);
      const o = i << 4;
      matArr[o] = s;
      matArr[o + 1] = 0;
      matArr[o + 2] = 0;
      matArr[o + 3] = 0;
      matArr[o + 4] = 0;
      matArr[o + 5] = s;
      matArr[o + 6] = 0;
      matArr[o + 7] = 0;
      matArr[o + 8] = 0;
      matArr[o + 9] = 0;
      matArr[o + 10] = s;
      matArr[o + 11] = 0;
      matArr[o + 12] = p.x;
      matArr[o + 13] = p.y;
      matArr[o + 14] = p.z;
      matArr[o + 15] = 1;
      if (colArr) {
        const c = i * 3;
        colArr[c] = p.r;
        colArr[c + 1] = p.g;
        colArr[c + 2] = p.b;
      }
    }
    this.mesh.count = live;
    this.mesh.visible = true;
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, live << 4);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (colArr && colAttr) {
      colAttr.clearUpdateRanges();
      colAttr.addUpdateRange(0, live * 3);
      colAttr.needsUpdate = true;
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
