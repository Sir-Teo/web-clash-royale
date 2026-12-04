import * as T from "three";
import type { AnimatedSprite } from "./sprites";
import { uploadInstanceMatrices, writeInstanceMatrix } from "./instance-matrix";

interface Batch {
  mesh: T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
  capacity: number;
  lastUsed: number;
}

interface Group {
  geometry: T.BufferGeometry;
  asset: AnimatedSprite["asset"];
  meshes: T.Mesh[];
}

/** Submit identical unfiltered animation frames once, while keeping each actor's pose. */
export class SpriteBatcher {
  private batches = new Map<T.BufferGeometry, Batch>();
  private activeBatches: Batch[] = [];
  private hidden: T.Mesh[] = [];
  private groups = new Map<T.BufferGeometry, Group>();
  private groupPool: Group[] = [];
  private activeGroups: Group[] = [];
  private normal = new T.Vector3();
  private depths = new Float64Array(64);
  private frame = 0;

  constructor(private scene: T.Scene) {}

  prepare(visuals: Iterable<{ sprite?: AnimatedSprite }>, camera: T.Camera) {
    this.frame++;
    const groups = this.groups;
    const activeGroups = this.activeGroups;
    for (const visual of visuals) {
      const sprite = visual.sprite;
      if (!sprite) continue;
      const mesh = sprite.mesh;
      // Actor-local color filters have their own material uniforms and cannot
      // share a draw call with the unfiltered source art.
      if (!mesh.visible || mesh.material !== sprite.asset.materials) continue;
      const geometry = mesh.geometry;
      let group = groups.get(geometry);
      if (!group) {
        const pooled = this.groupPool.pop();
        if (pooled) {
          pooled.geometry = geometry;
          pooled.asset = sprite.asset;
          pooled.meshes.length = 0;
          group = pooled;
        } else {
          group = { geometry, asset: sprite.asset, meshes: [] };
        }
        groups.set(geometry, group);
        activeGroups.push(group);
      }
      group.meshes.push(mesh);
    }
    camera.updateWorldMatrix(true, false);
    const normal = this.normal.set(0, 0, 1).applyQuaternion(camera.quaternion);
    const nx = normal.x,
      ny = normal.y,
      nz = normal.z;
    for (let g = 0; g < activeGroups.length; g++) {
      const group = activeGroups[g];
      const meshes = group.meshes;
      const count = meshes.length;
      if (count < 2) continue;
      const geometry = group.geometry;
      let batch = this.batches.get(geometry);
      if (batch && batch.capacity < count) {
        this.remove(geometry, batch);
        batch = undefined;
      }
      if (!batch) {
        const capacity = 2 ** Math.ceil(Math.log2(count));
        const mesh = new T.InstancedMesh(geometry, group.asset.materials, capacity);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.matrixWorldAutoUpdate = false;
        mesh.renderOrder = 1;
        mesh.visible = false;
        this.scene.add(mesh);
        batch = { mesh, capacity, lastUsed: this.frame };
        this.batches.set(geometry, batch);
      }
      if (count > this.depths.length) {
        let cap = this.depths.length;
        while (cap < count) cap *= 2;
        this.depths = new Float64Array(cap);
      }
      const depths = this.depths;
      for (let i = 0; i < count; i++) {
        const mesh = meshes[i];
        mesh.updateWorldMatrix(false, false);
        const m = mesh.matrixWorld.elements;
        depths[i] = m[12] * nx + m[13] * ny + m[14] * nz;
      }
      // Stable insertion sort avoids wrapper allocations; sprite batches are small.
      for (let i = 1; i < count; i++) {
        const d = depths[i];
        const mesh = meshes[i];
        let j = i - 1;
        while (j >= 0 && depths[j] > d) {
          depths[j + 1] = depths[j];
          meshes[j + 1] = meshes[j];
          j--;
        }
        depths[j + 1] = d;
        meshes[j + 1] = mesh;
      }
      const matrices = batch.mesh.instanceMatrix;
      let firstChanged = count;
      let lastChanged = -1;
      for (let i = 0; i < count; i++) {
        const mesh = meshes[i];
        if (writeInstanceMatrix(matrices, i, mesh.matrixWorld)) {
          if (firstChanged === count) firstChanged = i;
          lastChanged = i;
        }
        mesh.visible = false;
        this.hidden.push(mesh);
      }
      batch.mesh.count = count;
      uploadInstanceMatrices(matrices, firstChanged, lastChanged);
      batch.mesh.visible = true;
      batch.lastUsed = this.frame;
      this.activeBatches.push(batch);
    }
    for (let g = 0; g < activeGroups.length; g++) {
      const group = activeGroups[g];
      group.meshes.length = 0;
      this.groupPool.push(group);
    }
    activeGroups.length = 0;
    groups.clear();
    // Animation caches can contain hundreds of frames. Retain recent batches
    // for reuse but release GPU instance buffers after they go quiet.
    this.prune();
  }

  idle() {
    this.frame++;
    this.prune();
  }

  finish() {
    const hidden = this.hidden;
    for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
    hidden.length = 0;
    const activeBatches = this.activeBatches;
    for (let i = 0; i < activeBatches.length; i++)
      activeBatches[i].mesh.visible = false;
    activeBatches.length = 0;
  }

  clear() {
    this.finish();
    for (const [geometry, batch] of this.batches) this.remove(geometry, batch);
  }

  private remove(geometry: T.BufferGeometry, batch: Batch) {
    this.scene.remove(batch.mesh);
    batch.mesh.dispose();
    this.batches.delete(geometry);
  }

  private prune() {
    for (const [geometry, batch] of this.batches)
      if (this.frame - batch.lastUsed > 120) this.remove(geometry, batch);
  }
}
