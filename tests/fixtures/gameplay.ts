import { stageCard } from "./hand";
import * as T from "three";
import { Arena } from "../../src/render/arena";
import type { AnimatedSprite } from "../../src/render/sprites";
import { Battle, STEP } from "../../src/game/engine";
import { matchTimeline } from "../../src/game/match-pacing";
import type { Team } from "../../src/game/engine";
import { CARD_MAP, STARTER_DECK, type CardId } from "../../src/game/cards";
import { PLAYABLE_CARD_IDS } from "../../src/game/playable-cards";
import { SOLO_OPPONENTS } from "../../src/game/opponents";

const arena = new Arena(document.querySelector<HTMLElement>("#arena")!);
arena.renderer.debug.checkShaderErrors = true;
const visuals: ReadonlyMap<
  number,
  {
    object: T.Group;
    sprite?: AnimatedSprite;
    building?: { mesh: T.Mesh };
  }
> = Reflect.get(arena, "units");
const expectedMatrix = new T.Matrix4();
const expectedPosition = new T.Vector3();
let battle = new Battle({ seed: 12, ai: false });
let frames = 0;
const failures: string[] = [];
const played = new Set<CardId>();
const rendered = new Set<string>();
let auto = false;
let cursor = 0;
let selectedCard: CardId | null = null;
const status = document.querySelector<HTMLElement>("#status")!;

function cast(team: Team, card: CardId, x: number, y: number) {
  battle.players[team].elixir = 10;
  const result = battle.play(team, stageCard(battle, team, card), x, y);
  if (!result.ok) throw new Error(`${team} ${card}: ${result.reason}`);
  played.add(card);
}

function card(id: CardId) {
  battle = new Battle({ seed: 12, ai: false });
  selectedCard = id;
  auto = false;
  arena.setBattle(battle, "roster");
  for (const team of ["blue", "red"] as const) {
    const blue = team === "blue";
    cast(team, "knight", 9, blue ? 21 : 11);
    if (id === "heal") {
      const knight = battle.entities.find(
        (e) => e.card === "knight" && e.team === team,
      )!;
      knight.hp = knight.maxHp / 2;
    }
    cast(
      team,
      id,
      9,
      CARD_MAP[id].kind === "spell"
        ? ["clone", "rage", "mirror", "log"].includes(id)
          ? blue
            ? 21
            : 11
          : blue
            ? 11
            : 21
        : blue
          ? 22
          : 10,
    );
  }
  draw(0);
}

function squadScene(close: boolean) {
  battle = new Battle({ seed: 12, ai: false });
  selectedCard = "three-musketeers";
  auto = false;
  arena.setBattle(battle, "roster");
  cast("blue", selectedCard, 9, 22);
  cast("red", selectedCard, 9, 10);
  for (const e of battle.entities) {
    if (e.kind === "tower") e.cooldown = 100;
    if (e.squadSlot === undefined) continue;
    e.x = 4 + 5 * e.squadSlot;
    e.y = 21 + (e.team === "blue" ? 1 : -1) * (close ? 0.8 : 2.6);
    e.speed = e.deploy = e.cooldown = 0;
  }
  draw(0);
}

function match(index: number) {
  const deck = SOLO_OPPONENTS[index % SOLO_OPPONENTS.length].deck;
  battle = new Battle({
    seed: 12 + index,
    ai: true,
    deck: [...deck],
    enemyDeck: [...SOLO_OPPONENTS[(index + 7) % SOLO_OPPONENTS.length].deck],
  });
  selectedCard = null;
  auto = true;
  cursor = 0;
  arena.setBattle(battle, "roster");
  draw(0);
}

function playBlue() {
  if (!auto || battle.tick % 42 !== 0) return;
  const x = cursor++ % 2 ? 14 : 4;
  for (let slot = 0; slot < battle.players.blue.hand.length; slot++) {
    const id = battle.players.blue.hand[slot];
    const support = ["clone", "rage", "heal"].includes(id);
    const y = CARD_MAP[id].kind === "spell" && !support ? 10 : 22;
    if (battle.play("blue", slot, x, y).ok) {
      played.add(id);
      break;
    }
  }
}

function audit() {
  // Inspect the exact matrices submitted to the GPU, not just simulation positions.
  arena.scene.traverse((object) => {
    if (!(object instanceof T.Mesh) || !object.visible) return;
    const m = object.matrixWorld.elements;
    if (!m.every(Number.isFinite) && failures.length < 20)
      failures.push(`nonfinite transform: ${object.id}, tick ${battle.tick}`);
    const source = Array.isArray(object.material)
      ? object.material[0]
      : object.material;
    if (
      source instanceof T.MeshBasicMaterial &&
      source.map?.image instanceof HTMLImageElement
    ) {
      const file = source.map.image.src.split("/").pop()!;
      if (file === "goblin-field.png") {
        const normal = new T.Vector3(0, 0, 1).transformDirection(
          object.matrixWorld,
        );
        if (normal.y < 0.99 && failures.length < 20)
          failures.push(
            `upright battlefield: normal ${normal.toArray()}, tick ${battle.tick}`,
          );
      }
    }
  });
  for (const e of battle.entities) {
    const visual = visuals.get(e.id);
    if (!visual) {
      if (failures.length < 20)
        failures.push(`missing visual: ${e.card}, tick ${battle.tick}`);
      continue;
    }
    if (e.kind === "troop" && !visual.sprite && failures.length < 20)
      failures.push(`missing troop artwork: ${e.card}, tick ${battle.tick}`);
    if (e.kind === "building" && !visual.building && failures.length < 20)
      failures.push(`missing building artwork: ${e.card}, tick ${battle.tick}`);
    if (visual.sprite) {
      const mesh = visual.sprite.mesh;
      expectedPosition.copy(visual.object.position).add(mesh.position);
      expectedMatrix.compose(
        expectedPosition,
        arena.camera.quaternion,
        mesh.scale,
      );
      if (
        expectedMatrix.elements.some(
          (value, i) => Math.abs(value - mesh.matrixWorld.elements[i]) > 1e-6,
        ) &&
        failures.length < 20
      )
        failures.push(`stale sprite transform: ${e.card}, tick ${battle.tick}`);
      if (mesh.geometry.getAttribute("position").count > 0)
        rendered.add(e.card);
    }
  }
}

const render = arena.renderer.render.bind(arena.renderer);
arena.renderer.render = (scene, camera) => {
  audit();
  render(scene, camera);
};

function draw(dt: number) {
  arena.render(dt, battle.time);
  frames++;
  status.textContent = `${selectedCard ?? "AI match"} | ${battle.time.toFixed(2)}s | ${battle.entities.length} entities | ${battle.winner ?? "playing"}`;
}

function advance(ticks: number) {
  for (let i = 0; i < ticks && !battle.winner; i++) {
    playBlue();
    battle.step();
    draw(STEP);
  }
}

arena.setBattle(battle, "roster");
function idle() {
  if (arena.needsFrame) draw(0);
  requestAnimationFrame(idle);
}
requestAnimationFrame(idle);

Object.defineProperty(window, "__gameplay", {
  value: {
    card,
    match,
    advance,
    redraw: () => draw(0),
    squadScene,
    get squadClips() {
      return battle.entities.filter(e => e.squadSlot !== undefined)
        .map(e => visuals.get(e.id)?.sprite?.cachedClip?.source);
    },
    get impacts() { return arena.impactSpriteState; },
    get shots() { return arena.projectileState; },
    get state() {
      return {
        ready: !arena.needsFrame,
        frames,
        time: battle.time,
        tick: battle.tick,
        endTick: matchTimeline(battle.mode, battle.pacing, battle.rulesVersion).endTick,
        winner: battle.winner,
        reason: battle.reason,
        actions: battle.actions.length,
        played: [...played],
        rendered: [...rendered],
        failures: [...failures],
        loadedAnimations: arena.loadedAnimations,
        units: battle.entities.map(({ id, card, team, x, y, hp }) => ({
          id,
          card,
          team,
          x,
          y,
          hp,
        })),
      };
    },
    get floor() {
      let floor: T.Mesh | undefined;
      arena.scene.traverse((object) => {
        if (!(object instanceof T.Mesh) || Array.isArray(object.material))
          return;
        const image = object.material.map?.image;
        if (
          image instanceof HTMLImageElement &&
          image.src.endsWith("/goblin-field.png")
        )
          floor = object;
      });
      return floor
        ? {
            local: floor.matrix.elements,
            world: floor.matrixWorld.elements,
          }
        : null;
    },
    project(x: number, y: number) {
      return arena.screen(x, y);
    },
    cards: PLAYABLE_CARD_IDS,
    starter: STARTER_DECK,
  },
});
