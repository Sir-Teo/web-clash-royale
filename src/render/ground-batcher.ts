import * as T from "three";
import { uploadInstanceMatrices, writeInstanceMatrix } from "./instance-matrix";

interface Batch {
  mesh: T.InstancedMesh;
  capacity: number;
  lastMeshes: (T.Mesh | undefined)[];
  lastVersions: Int32Array;
}

const noopUpdateMatrixWorld = () => {};

/** Draw troop shadows and team rings with one instance per marker. */
export class GroundBatcher {
  private batches = new Map<T.Material, Batch>();
  private activeBatches: Batch[] = [];
  private groups = new Map<T.Material, T.Mesh[]>();
  private groupMats: T.Material[] = [];
  private groupLists: T.Mesh[][] = [];
  private hidden: T.Mesh[] = [];

  constructor(private scene: T.Scene) {}

  private groupFor(material: T.Material): T.Mesh[] {
    const mats = this.groupMats;
    for (let i = 0; i < mats.length; i++)
      if (mats[i] === material) return this.groupLists[i];
    let group = this.groups.get(material);
    if (!group) {
      group = [];
      this.groups.set(material, group);
      mats.push(material);
      this.groupLists.push(group);
    }
    return group;
  }

  prepare(visuals: Iterable<{ shadow?: T.Mesh; ring?: T.Mesh }>) {
    const mats = this.groupMats;
    const lists = this.groupLists;
    const m0 = mats[0],
      m1 = mats[1],
      m2 = mats[2];
    const g0 = lists[0],
      g1 = lists[1],
      g2 = lists[2];
    const add = (mesh: T.Mesh | undefined) => {
      if (!mesh || !mesh.visible) return;
      const mat = mesh.material;
      if (mat === m0) g0.push(mesh);
      else if (mat === m1) g1.push(mesh);
      else if (mat === m2) g2.push(mesh);
      else if (!Array.isArray(mat)) this.groupFor(mat).push(mesh);
    };
    if (Array.isArray(visuals)) {
      for (let i = 0; i < visuals.length; i++) {
        const v = visuals[i];
        add(v.shadow);
        add(v.ring);
      }
    } else {
      for (const v of visuals) {
        add(v.shadow);
        add(v.ring);
      }
    }
    for (let gi = 0; gi < lists.length; gi++) {
      const material = mats[gi];
      const meshes = lists[gi];
      const count = meshes.length;
      if (count < 2) {
        meshes.length = 0;
        continue;
      }
      let batch = this.batches.get(material);
      if (batch && batch.capacity < count) {
        this.remove(material, batch);
        batch = undefined;
      }
      if (!batch) {
        const capacity = 2 ** Math.ceil(Math.log2(count));
        const mesh = new T.InstancedMesh(meshes[0].geometry, material, capacity);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.matrixWorldAutoUpdate = false;
        mesh.updateMatrixWorld = noopUpdateMatrixWorld;
        mesh.visible = false;
        this.scene.add(mesh);
        batch = {
          mesh,
          capacity,
          lastMeshes: new Array(capacity),
          lastVersions: new Int32Array(capacity),
        };
        this.batches.set(material, batch);
      }
      const matrices = batch.mesh.instanceMatrix;
      const lastMeshes = batch.lastMeshes;
      const lastVersions = batch.lastVersions;
      let firstChanged = count;
      let lastChanged = -1;
      for (let i = 0; i < count; i++) {
        const mesh = meshes[i];
        if (mesh.matrixWorldAutoUpdate) mesh.updateWorldMatrix(false, false);
        const ver = (mesh.userData.worldVersion as number | undefined) ?? 0;
        if (ver !== 0 && lastMeshes[i] === mesh && lastVersions[i] === ver) {
          mesh.visible = false;
          this.hidden.push(mesh);
          continue;
        }
        if (writeInstanceMatrix(matrices, i, mesh.matrixWorld)) {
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
      this.activeBatches.push(batch);
      meshes.length = 0;
    }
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
    this.groups.clear();
    this.groupMats.length = 0;
    this.groupLists.length = 0;
    for (const [material, batch] of this.batches) this.remove(material, batch);
  }

  private remove(material: T.Material, batch: Batch) {
    this.scene.remove(batch.mesh);
    batch.mesh.dispose();
    this.batches.delete(material);
  }
}
