import * as T from "three";
import { uploadInstanceMatrices, writeInstanceMatrix } from "./instance-matrix";

interface Batch {
  mesh: T.InstancedMesh;
  capacity: number;
}

/** Draw troop shadows and team rings with one instance per marker. */
export class GroundBatcher {
  private batches = new Map<T.Material, Batch>();
  private activeBatches: Batch[] = [];
  private groups = new Map<T.Material, T.Mesh[]>();
  private hidden: T.Mesh[] = [];

  constructor(private scene: T.Scene) {}

  private addMesh(mesh: T.Mesh | undefined) {
    if (!mesh || !mesh.visible || Array.isArray(mesh.material)) return;
    let group = this.groups.get(mesh.material);
    if (!group) this.groups.set(mesh.material, (group = []));
    group.push(mesh);
  }

  prepare(visuals: Iterable<{ shadow?: T.Mesh; ring?: T.Mesh }>) {
    for (const visual of visuals) {
      this.addMesh(visual.shadow);
      this.addMesh(visual.ring);
    }
    for (const [material, meshes] of this.groups) {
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
        mesh.visible = false;
        this.scene.add(mesh);
        batch = { mesh, capacity };
        this.batches.set(material, batch);
      }
      const matrices = batch.mesh.instanceMatrix;
      let firstChanged = count;
      let lastChanged = -1;
      for (let i = 0; i < count; i++) {
        const mesh = meshes[i];
        mesh.updateWorldMatrix(false, false);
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
    for (const [material, batch] of this.batches) this.remove(material, batch);
  }

  private remove(material: T.Material, batch: Batch) {
    this.scene.remove(batch.mesh);
    batch.mesh.dispose();
    this.batches.delete(material);
  }
}
