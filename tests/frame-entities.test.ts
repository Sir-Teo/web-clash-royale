import { readFileSync } from "node:fs";
import * as T from "three";
import { expect, it } from "vitest";
import { Battle, type Entity } from "../src/game/engine";
import { FrameEntities } from "../src/render/frame-entities";
import { EffectLibrary } from "../src/render/effects";
import { NativeInfernoBeams } from "../src/render/inferno-beam";
import { makeMaterial } from "../src/render/sprites";

function index(frame: FrameEntities, entities: Entity[]) {
  frame.begin(entities);
  for (let i = 0; i < entities.length; i++) expect(frame.index(i)).toBe(entities[i]);
}

it("resolves only current objects across removals, slot reuse, overflow and seeks", () => {
  const frame = new FrameEntities();
  const base = new Battle({ seed: 1 }).entities[0];
  const a = { ...base, id: 8191 }, b = { ...base, id: 8192 }, c = { ...base, id: 5 };
  index(frame, [a, b, c]);
  for (const unit of [a, b, c]) expect(frame.get(unit.id)).toBe(unit);
  expect(frame.get(0)).toBeUndefined();
  expect(frame.get(null)).toBeUndefined();
  const replacement = { ...c, x: c.x + 1 };
  index(frame, [replacement]);
  expect(frame.get(a.id)).toBeUndefined();
  expect(frame.get(b.id)).toBeUndefined();
  expect(frame.get(c.id)).toBe(replacement);
  index(frame, [b, c, a]);
  for (const unit of [a, b, c]) expect(frame.get(unit.id)).toBe(unit);
  index(frame, []);
  for (const unit of [a, b, c]) expect(frame.get(unit.id)).toBeUndefined();
});

it("reuses all beam meshes across stage changes and releases them when the target disappears", () => {
  const library = new EffectLibrary();
  const data = JSON.parse(readFileSync("public/assets/effects/effects.json", "utf8"));
  const textures = data.textures.map(() => new T.Texture());
  library.asset = { data, textures, materials: textures.map(makeMaterial), geometry: new Map(), scale: 1 / 30 };
  const scene = new T.Scene(), camera = new T.Camera(), frame = new FrameEntities();
  const beams = new NativeInfernoBeams(scene, library);
  const [source, target] = new Battle({ seed: 3 }).entities;
  source.card = "inferno-tower";
  target.id = 9000;
  const draw = (entities: Entity[]) => {
    index(frame, entities);
    beams.update(frame, camera);
  };
  source.inferno = { target: target.id, elapsed: 5, hitTimer: 0.4, stage: 2 };
  draw([source, target]);
  expect(beams.state[0].beam).toBe("inferno_beam_stage3");
  const objects = [...scene.children];
  expect(objects).toHaveLength(3);
  const geometry = (objects[0] as T.Mesh).geometry;
  source.inferno.stage = 0;
  source.inferno.elapsed = 0;
  draw([target, source]);
  expect(beams.state[0].beam).toBe("inferno_beam");
  objects.forEach((mesh, i) => expect(scene.children[i]).toBe(mesh));
  expect((objects[0] as T.Mesh).geometry).not.toBe(geometry);
  source.card = "inferno-dragon";
  source.inferno.tankStage = 3;
  draw([source, target]);
  expect(beams.state[0]).toMatchObject({ stage: 3, beam: "inferno_dragon_beam2" });
  expect(objects[0].scale.y).toBeGreaterThan(1);
  source.inferno.tankStage = 2;
  draw([source, target]);
  expect(beams.state[0]).toMatchObject({ stage: 2, beam: "inferno_dragon_beam2" });
  expect(objects[0].scale.y).toBe(1);
  objects.forEach((mesh, i) => expect(scene.children[i]).toBe(mesh));
  draw([source]);
  expect(scene.children).toHaveLength(0);
  expect(beams.hasActive).toBe(false);
  draw([source, target]);
  expect(beams.hasActive).toBe(true);
  target.hp = 0;
  draw([source, target]);
  expect(scene.children).toHaveLength(0);
  library.destroy();
});
