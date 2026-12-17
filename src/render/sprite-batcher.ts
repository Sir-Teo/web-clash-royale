import * as T from "three";
import type { AnimatedSprite } from "./sprites";
import type { BuildingSprite } from "./buildings";
import type { HealthSprite } from "./health";
import { uploadInstanceMatrices, writeInstanceMatrix } from "./instance-matrix";

interface Batch {
  mesh: T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
  capacity: number;
  lastUsed: number;
  lastMeshes: (T.Mesh | undefined)[];
  lastVersions: Int32Array;
  anchorY: number;
  anchorZ: number;
}

interface Group {
  geometry: T.BufferGeometry;
  materials: T.MeshBasicMaterial[];
  renderOrder: number;
  preserveDepthAnchor: boolean;
  meshes: T.Mesh[];
}

export interface SpriteBatchableVisual {
  sprite?: AnimatedSprite;
  archer?: AnimatedSprite;
  building?: BuildingSprite;
  nativeHealth?: HealthSprite;
}

const noopUpdateMatrixWorld = () => {};

/** Submit identical unfiltered animation frames, princess towers, and health bars once. */
export class SpriteBatcher {
  private batches = new Map<T.BufferGeometry, Batch>();
  private activeBatches: Batch[] = [];
  private hidden: T.Mesh[] = [];
  private groups = new Map<T.BufferGeometry, Group>();
  private groupPool: Group[] = [];
  private activeGroups: Group[] = [];
  private normal = new T.Vector3();
  private lastCamQx = NaN;
  private lastCamQy = NaN;
  private lastCamQz = NaN;
  private lastCamQw = NaN;
  private depths = new Float64Array(64);
  private shiftedMatrix = new T.Matrix4();
  private frame = 0;
  private nextPruneFrame = Infinity;

  constructor(private scene: T.Scene) {}

  prepare(visuals: Iterable<SpriteBatchableVisual>, camera: T.Camera) {
    this.frame++;
    const groups = this.groups;
    const activeGroups = this.activeGroups;
    let lastGeo0: T.BufferGeometry | null = null;
    let lastGrp0: Group | null = null;
    let lastGeo1: T.BufferGeometry | null = null;
    let lastGrp1: Group | null = null;
    const addMesh = (
      mesh: T.Mesh,
      materials: T.MeshBasicMaterial[],
      renderOrder: number,
      preserveDepthAnchor: boolean,
    ) => {
      const geometry = mesh.geometry;
      let group: Group | undefined;
      if (geometry === lastGeo0) {
        group = lastGrp0!;
      } else if (geometry === lastGeo1) {
        group = lastGrp1!;
      } else {
        group = groups.get(geometry);
        if (!group) {
          const pooled = this.groupPool.pop();
          if (pooled) {
            pooled.geometry = geometry;
            pooled.materials = materials;
            pooled.renderOrder = renderOrder;
            pooled.preserveDepthAnchor = preserveDepthAnchor;
            pooled.meshes.length = 0;
            group = pooled;
          } else {
            group = {
              geometry,
              materials,
              renderOrder,
              preserveDepthAnchor,
              meshes: [],
            };
          }
          groups.set(geometry, group);
          activeGroups.push(group);
        }
        lastGeo1 = lastGeo0;
        lastGrp1 = lastGrp0;
        lastGeo0 = geometry;
        lastGrp0 = group;
      }
      group.meshes.push(mesh);
    };

    const addVisual = (visual: SpriteBatchableVisual) => {
      const sprite = visual.sprite;
      if (sprite) {
        const mesh = sprite.mesh;
        // Actor-local color filters have their own material uniforms and cannot
        // share a draw call with the unfiltered source art.
        if (mesh.visible && mesh.material === sprite.asset.materials)
          addMesh(mesh, sprite.asset.materials, 1, false);
      } else if (visual.building) {
        const building = visual.building;
        const princess = building.princess;
        if (princess) {
          const bMesh = building.mesh;
          if (bMesh.visible && bMesh.material === building.asset.materials)
            addMesh(bMesh, building.asset.materials, 1, true);
          const fMesh = princess.front;
          if (fMesh.visible && fMesh.material === building.asset.materials)
            addMesh(fMesh, building.asset.materials, 1, true);
          const archer = visual.archer;
          if (archer) {
            const aMesh = archer.mesh;
            if (aMesh.visible && aMesh.material === archer.asset.materials)
              addMesh(aMesh, archer.asset.materials, 1, true);
          }
        }
      }
      const health = visual.nativeHealth;
      if (health) {
        const mesh = health.mesh;
        if (mesh.visible)
          addMesh(mesh, mesh.material as T.MeshBasicMaterial[], 4, false);
      }
    };

    if (Array.isArray(visuals)) {
      for (let i = 0; i < visuals.length; i++) addVisual(visuals[i]);
    } else {
      for (const visual of visuals) addVisual(visual);
    }

    if (activeGroups.length === 0) {
      this.prune();
      return;
    }
    if (camera.matrixWorldAutoUpdate) camera.updateWorldMatrix(true, false);
    const cq = camera.quaternion;
    if (
      cq.x !== this.lastCamQx ||
      cq.y !== this.lastCamQy ||
      cq.z !== this.lastCamQz ||
      cq.w !== this.lastCamQw
    ) {
      this.lastCamQx = cq.x;
      this.lastCamQy = cq.y;
      this.lastCamQz = cq.z;
      this.lastCamQw = cq.w;
      this.normal.set(0, 0, 1).applyQuaternion(cq);
    }
    const nx = this.normal.x,
      ny = this.normal.y,
      nz = this.normal.z;
    for (let g = 0; g < activeGroups.length; g++) {
      const group = activeGroups[g];
      const meshes = group.meshes;
      const count = meshes.length;
      if (count < 2) continue;
      if (count > this.depths.length) {
        let cap = this.depths.length;
        while (cap < count) cap *= 2;
        this.depths = new Float64Array(cap);
      }
      const depths = this.depths;
      let anchorY = 0,
        anchorZ = 0;
      if (group.preserveDepthAnchor) {
        // Coplanar tower layers (base, archer, front) must retain their exact
        // world depth for transparent painter sorting relative to troops.
        for (let i = 0; i < count; i++) {
          const mesh = meshes[i];
          mesh.updateWorldMatrix(true, false);
          const m = mesh.matrixWorld.elements;
          depths[i] = m[12] * nx + m[13] * ny + m[14] * nz;
        }
        const refDepth = depths[0];
        let coplanar = true;
        for (let i = 1; i < count; i++) {
          if (Math.abs(depths[i] - refDepth) > 1e-3) {
            coplanar = false;
            break;
          }
        }
        if (!coplanar) continue;
        const m0 = meshes[0].matrixWorld.elements;
        anchorY = m0[13];
        anchorZ = m0[14];
      } else {
        for (let i = 0; i < count; i++) {
          const mesh = meshes[i];
          if (mesh.matrixWorldAutoUpdate) mesh.updateWorldMatrix(false, false);
          const m = mesh.matrixWorld.elements;
          depths[i] = m[12] * nx + m[13] * ny + m[14] * nz;
        }
      }
      const geometry = group.geometry;
      let batch = this.batches.get(geometry);
      if (batch && batch.capacity < count) {
        this.remove(geometry, batch);
        batch = undefined;
      }
      if (!batch) {
        const capacity = 2 ** Math.ceil(Math.log2(count));
        const mesh = new T.InstancedMesh(geometry, group.materials, capacity);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.matrixWorldAutoUpdate = false;
        mesh.updateMatrixWorld = noopUpdateMatrixWorld;
        mesh.renderOrder = group.renderOrder;
        mesh.visible = false;
        this.scene.add(mesh);
        batch = {
          mesh,
          capacity,
          lastUsed: this.frame,
          lastMeshes: new Array(capacity),
          lastVersions: new Int32Array(capacity),
          anchorY: 0,
          anchorZ: 0,
        };
        this.batches.set(geometry, batch);
        const expiresAt = this.frame + 121;
        if (expiresAt < this.nextPruneFrame) this.nextPruneFrame = expiresAt;
      }
      const anchorChanged =
        batch.anchorY !== anchorY || batch.anchorZ !== anchorZ;
      if (anchorChanged) {
        batch.anchorY = anchorY;
        batch.anchorZ = anchorZ;
        const bm = batch.mesh.matrixWorld.elements;
        bm[12] = 0;
        bm[13] = anchorY;
        bm[14] = anchorZ;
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
      const lastMeshes = batch.lastMeshes;
      const lastVersions = batch.lastVersions;
      let firstChanged = count;
      let lastChanged = -1;
      const shifted = anchorY !== 0 || anchorZ !== 0;
      for (let i = 0; i < count; i++) {
        const mesh = meshes[i];
        const ver = (mesh.userData.worldVersion as number | undefined) ?? 0;
        if (
          !anchorChanged &&
          ver !== 0 &&
          lastMeshes[i] === mesh &&
          lastVersions[i] === ver
        ) {
          mesh.visible = false;
          this.hidden.push(mesh);
          continue;
        }
        let worldMatrix = mesh.matrixWorld;
        if (shifted) {
          this.shiftedMatrix.copy(worldMatrix);
          const sm = this.shiftedMatrix.elements;
          sm[13] -= anchorY;
          sm[14] -= anchorZ;
          worldMatrix = this.shiftedMatrix;
        }
        if (writeInstanceMatrix(matrices, i, worldMatrix)) {
          if (firstChanged === count) firstChanged = i;
          lastChanged = i;
        }
        lastMeshes[i] = mesh;
        lastVersions[i] = ver;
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
    this.groupPool.length = 0;
    for (const [geometry, batch] of this.batches) this.remove(geometry, batch);
    this.nextPruneFrame = Infinity;
  }

  private remove(geometry: T.BufferGeometry, batch: Batch) {
    this.scene.remove(batch.mesh);
    batch.mesh.dispose();
    this.batches.delete(geometry);
  }

  private prune() {
    if (this.frame < this.nextPruneFrame) return;
    let earliest = Infinity;
    for (const [geometry, batch] of this.batches) {
      if (this.frame - batch.lastUsed > 120) this.remove(geometry, batch);
      else {
        const expiresAt = batch.lastUsed + 121;
        if (expiresAt < earliest) earliest = expiresAt;
      }
    }
    this.nextPruneFrame = earliest;
  }
}
