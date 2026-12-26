import { specialAttacks } from "../../src/game/special-attacks";
import physicalGroups from "../../src/game/group-formation-data.json" with { type: "json" };
import { applySnapshot, snapshot } from "../../src/network/perspective";
import { defensiveThreats } from "../../src/game/defensive-threats";
import { attackReach, minimumAttackDistance } from "../../src/game/attack-range";
import mortarRules from "../../src/game/mortar-data.json" with { type: "json" };
import { acquisitionSight } from "../../src/game/sight-range";
import { Arena } from "../../src/render/arena";
import { geometryLayout } from "./geometry-layout";
import { spriteGeometry } from "../../src/render/sprites";
import { Battle, STEP, entityVisualHeight } from "../../src/game/engine";
import type { Entity, Replay, Team } from "../../src/game/engine";
import { chargeRange } from "../../src/game/charge";
import type { CardId } from "../../src/game/cards";
import { CARD_MAP, CARDS, STARTER_DECK } from "../../src/game/cards";
const sceneSelect = document.querySelector<HTMLSelectElement>("#scenario")!;
const initialScene = new URL(location.href).searchParams.get("scene");
if (
  initialScene &&
  Array.from(sceneSelect.options).some(
    (option) => option.value === initialScene,
  )
)
  sceneSelect.value = initialScene;
const arena = new Arena(document.querySelector("#arena")!);
const geometryView = geometryLayout(arena.renderer, arena.scene);
Object.defineProperty(window, "__geometryLayout", {
  value: {
    setExpanded: geometryView.setExpanded,
    get ready() { return !arena.needsFrame; },
    get state() { return geometryView.state; },
  },
});
const unitPlanes = (id: number) => {
  const visual = (arena as any).units.get(id);
  if (!visual) return null;
  return {
    height: visual.object.position.y,
    shadowHeight: visual.shadow ? visual.shadow.matrixWorld.elements[13] : null,
    ringHeight: visual.ring ? visual.ring.matrixWorld.elements[13] : null,
  };
};
let chargeCues = 0;
arena.onCharge = () => chargeCues++;
arena.crownTarget = (team) => {
  const target = document
    .querySelector(`#crown-${team}`)!
    .getBoundingClientRect();
  const host = arena.host.getBoundingClientRect();
  return {
    x: target.left + target.width / 2 - host.left,
    y: target.top + target.height / 2 - host.top,
  };
};
let battle: Battle,
  playing = false,
  elapsed = 0,
  renderedTime = 0,
  extraVisualTime = 0,
  last = performance.now();
let guestLayoutToggle = false;
let distantStage = 0;
let barrelSpawnIds: number[] = [];
let armyGuestPhase = 0;
let groupGuestPhase = 0;
let victims: { team: Team; x: number; y: number }[] = [];
const clockModes = new Map<number, string>();
const attackClockTargets = new Map<number, number>();
const muzzleReleases = new Map<number, unknown>();
const lostWitnesses = new Map<number, number>();
const lostPoints = new Map<number, { x: number; y: number }>();
const attackClockReleases = new Map<number, number>();
const primaryScoreTargets = new Map<number, { mode: string; candidates: number[] }>();
const sightTargets = new Map<number, number>();
const minimumTargets = new Map<number, number>();
const electroTargets = new Map<number, { primary: number; other?: number }>();
document.querySelector("#death-card")!.innerHTML = CARDS.filter(
  (c) => c.kind !== "spell",
)
  .map(
    (c) =>
      `<option value="${c.id}" ${c.id === "skeleton-army" ? "selected" : ""}>${c.name}</option>`,
  )
  .join("");
function cast(id: CardId, team: Team, x: number, y: number) {
  battle.players[team].elixir = 10;
  battle.players[team].hand[0] = id;
  // Injected setup casts populate the scene before the playable hand is dealt.
  battle.play(team, 0, x, y);
  delete battle.players[team].draws;
}
function unit(id: CardId, team: Team, x: number, y: number) {
  const ids = new Set(battle.entities.map((e) => e.id));
  cast(id, team, x, team === "blue" ? 22 : 10);
  const units = battle.entities.filter((e) => !ids.has(e.id));
  for (const e of units) {
    e.y += y - (team === "blue" ? 22 : 10);
    e.deploy = 0;
    e.cooldown = 0;
  }
  return units;
}
function setup() {
  chargeCues = 0;
  guestLayoutToggle = false;
  playing = false;
  elapsed = 0;
  renderedTime = 0;
  extraVisualTime = 0;
  victims = [];
  clockModes.clear();
  attackClockTargets.clear();
  muzzleReleases.clear();
  lostWitnesses.clear();
  lostPoints.clear();
  attackClockReleases.clear();
  primaryScoreTargets.clear();
  sightTargets.clear();
  minimumTargets.clear();
  electroTargets.clear();
  document.querySelector("#play")!.textContent = "Play";
  const selectedScene = (
    document.querySelector("#scenario") as HTMLSelectElement
  ).value;
  battle = new Battle({
    seed:
      selectedScene === "ai-lightning-combo"
        ? 8
        : selectedScene === "ai-lightning-followup"
          ? 1
          : selectedScene === "ai-spells-mirror"
            ? 2
            : 12,
    // Zap must finish drawing before the last Lightning pulse.
    mode: selectedScene === "ai-lightning-combo" ? "double" : "classic",
    ai: selectedScene.startsWith("ai-"),
  });
  if (selectedScene === "ai-miner-defense-legal") battle = new Battle({ seed: 17, ai: true,
    deck: ["hog-rider", "knight", "archers", "skeletons", "goblins", "fireball", "zap", "cannon"],
    enemyDeck: ["miner", "pekka", "three-musketeers", "golem", "rocket", "lightning", "freeze", "balloon"],
  });
  if (selectedScene === "ai-pulled-log-legal") battle = new Battle({ seed: 2, ai: true,
    deck: ["wizard", "knight", "archers", "skeletons", "goblins", "fireball", "zap", "cannon"],
    enemyDeck: ["tornado", "log", "pekka", "golem", "lava-hound", "three-musketeers", "rocket", "lightning"],
  });
  const archivedVersion = selectedScene === "ai-heal" ? 70 :
    ["furnace", "ai-spawner-furnace", "ai-spawner-blast"].includes(selectedScene) ? 71 : undefined;
  if (archivedVersion) {
    battle = new Battle({ replay: { ...battle.exportReplay(), version: archivedVersion } });
    Object.assign(battle, { ai: selectedScene.startsWith("ai-"), replayActions: null, replayDuration: undefined });
  }
  if (selectedScene === "rage")
    Object.assign(battle, { replayActions: null, replayDuration: undefined });
  const rangeRules = new URL(location.href).searchParams.get("rules");
  if (["attack-range", "sight-range", "minimum-range", "electro-bolts", "attack-clock", "pending-range", "projectile-muzzle", "target-loss", "sparky-preload", "sparky", "primary-score", "primary-geometry", "tower-layout", "distant-targets", "barrel-formation", "army-formation", "group-formation", "ground-deployment", "deployment"].includes(selectedScene) && ["23", "24", "25", "26", "27", "28", "29", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "59", "90"].includes(rangeRules ?? "")) {
    battle = new Battle({ replay: { ...battle.exportReplay(), version: Number(rangeRules) as Replay["version"] } });
    Object.assign(battle, { replayActions: null, replayDuration: undefined });
  }
  for (const t of battle.entities) t.active = ["ai-miner-defense-legal", "ai-pulled-log-legal"].includes(selectedScene) && !t.king;
  const scenario = (document.querySelector("#scenario") as HTMLSelectElement)
    .value;
  (document.querySelector("#five") as HTMLButtonElement).hidden = !scenario.startsWith("ai-army-");
  (document.querySelector("#lose-target") as HTMLElement).hidden = scenario !== "target-loss";
  (document.querySelector("#preload-in") as HTMLElement).hidden = scenario !== "sparky-preload";
  (document.querySelector("#open-deployment") as HTMLElement).hidden = scenario !== "ground-deployment";
  (document.querySelector("#guest-ruins") as HTMLElement).hidden = scenario !== "tower-layout" && scenario !== "army-formation" && scenario !== "group-formation" && scenario !== "ground-deployment";
  (document.querySelector("#warm-sprite-cache") as HTMLElement).hidden = scenario !== "sprite-cache";
  for (const id of ["clock-clear", "clock-freeze"])
    (document.querySelector(`#${id}`) as HTMLElement).hidden = scenario !== "animation-clock" && scenario !== "sparky-preload";
  (document.querySelector("#attackers") as HTMLButtonElement).hidden =
    scenario !== "burrow";
  for (const id of ["death-config", "defeat", "death-stats"])
    (document.querySelector(`#${id}`) as HTMLElement).hidden =
      scenario !== "death";
  (document.querySelector("#death-config") as HTMLElement).hidden =
    scenario !== "death" && scenario !== "deployment" && scenario !== "army-formation" && scenario !== "group-formation" && scenario !== "ground-deployment";
  (document.querySelector("#attack-config") as HTMLElement).hidden =
    scenario !== "projectile-muzzle" && scenario !== "target-loss" && scenario !== "pending-range" && scenario !== "attack-impacts" && scenario !== "inferno-clock" && scenario !== "attack-range" && scenario !== "sight-range";
  (document.querySelector("#range-out") as HTMLElement).hidden = scenario !== "pending-range" && scenario !== "attack-range" && scenario !== "sight-range" && scenario !== "primary-geometry" && scenario !== "distant-targets" && scenario !== "barrel-formation";
  document.querySelector("#range-out")!.textContent = scenario === "sight-range"
    ? "Move targets outside sight" : scenario === "barrel-formation" ? "Release Goblins to attack" : scenario === "distant-targets" ? "Remove lane tower, then reveal Cannon" : scenario === "primary-geometry" ? "Bring selected target into attack reach" : "Move targets outside attack reach";
  (document.querySelector("#minimum-config") as HTMLElement).hidden = scenario !== "minimum-range";
  (document.querySelector("#electro-config") as HTMLElement).hidden = scenario !== "electro-bolts";
  (document.querySelector("#break-shield") as HTMLElement).hidden =
    scenario !== "dark-prince" && scenario !== "guards";
  (document.querySelector("#kill-night-witch") as HTMLElement).hidden =
    scenario !== "night-witch";
  (document.querySelector("#kill-tombstone") as HTMLElement).hidden =
    scenario !== "tombstone";
  (document.querySelector("#kill-golem") as HTMLElement).hidden =
    scenario !== "golem";
  (document.querySelector("#kill-ice-golem") as HTMLElement).hidden =
    scenario !== "ice-golem";
  const bombButton = document.querySelector<HTMLElement>("#kill-giant-skeleton")!;
  bombButton.hidden = scenario !== "giant-skeleton" && scenario !== "bomb-tower";
  bombButton.textContent = scenario === "bomb-tower" ? "Destroy Bomb Tower" : "Defeat Giant Skeleton";
  (document.querySelector("#kill-lava-hound") as HTMLElement).hidden =
    scenario !== "lava-hound";
  (document.querySelector("#spawn") as HTMLElement).hidden =
    scenario !== "deployment" && scenario !== "army-formation" && scenario !== "group-formation" && scenario !== "ground-deployment";
  (document.querySelector("#preview-formation") as HTMLElement).hidden =
    scenario !== "deployment" && scenario !== "army-formation" && scenario !== "group-formation" && scenario !== "ground-deployment";
  for (const id of ["preview-invalid", "preview-hide"])
    (document.querySelector(`#${id}`) as HTMLElement).hidden = scenario !== "deployment" && scenario !== "army-formation" && scenario !== "group-formation" && scenario !== "ground-deployment";
  (document.querySelector("#freeze-cast") as HTMLElement).hidden =
    scenario !== "freeze";
  for (const id of ["rage-cast", "rage-towers"])
    (document.querySelector(`#${id}`) as HTMLElement).hidden =
      !["rage", "rage-troops"].includes(scenario);
  (document.querySelector("#poison-cast") as HTMLElement).hidden =
    scenario !== "poison";
  (document.querySelector("#tornado-cast") as HTMLElement).hidden =
    scenario !== "tornado";
  (document.querySelector("#poison-towers") as HTMLElement).hidden =
    scenario !== "poison";
  (document.querySelector("#freeze-towers") as HTMLElement).hidden =
    scenario !== "freeze";
  for (const id of [
    "wake",
    "princess",
    "king-hits",
    "destroy-king",
    "destroy-both-kings",
    "result-state",
    "rebuild",
    "destruction",
  ])
    (document.querySelector(`#${id}`) as HTMLButtonElement).hidden =
      scenario !== "king" && scenario !== "tower-layout" &&
      !(scenario === "rocket" && ["rebuild", "destruction"].includes(id)) &&
      !(["animation-clock", "sprite-cache", "inferno-clock", "attack-clock", "pending-range", "projectile-muzzle", "target-loss", "sparky-preload", "primary-score", "primary-geometry", "distant-targets", "barrel-formation", "army-formation", "group-formation", "ground-deployment", "attack-range", "sight-range", "minimum-range", "electro-bolts"].includes(scenario) && ["rebuild", "destruction"].includes(id));
  if (scenario === "volley") {
    unit("skeleton-army", "red", 4, 12);
    unit("giant", "red", 14, 12);
    unit("archers", "red", 14, 10);
    cast("arrows", "blue", 4, 12);
    cast("fireball", "blue", 14, 12);
  } else if (scenario.startsWith("ai-inferno-")) {
    const zap = scenario === "ai-inferno-zap";
    const mirror = scenario === "ai-inferno-mirror";
    const king = battle.entities.find((e) => e.team === "red" && e.king)!;
    Object.assign(king, { hp: 1700, active: true, activation: 10 });
    battle.entities.find((e) => e.team === "blue" && e.king)!.hp = mirror ? 50 : zap ? 100 : 48;
    const dragon = unit("inferno-dragon", "blue", king.x, king.y + 3)[0];
    Object.assign(dragon, { target: king.id, inferno: {
      target: king.id, elapsed: 1.7, stage: 0, hitTimer: 0.4,
    } });
    if (mirror) battle.players.red.lastPlayed = "zap";
    battle.players.red.hand = [mirror ? "mirror" : "rocket", zap ? "zap" : "freeze", "pekka", "pekka"];
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = 6;
  } else if (["ai-freeze-king", "ai-freeze-race", "ai-freeze-ranged", "ai-freeze-ranged-fast"].includes(scenario)) {
    const ranged = scenario.startsWith("ai-freeze-ranged");
    const fast = scenario.endsWith("-fast");
    const king = battle.entities.find((e) => e.team === "red" && e.king)!;
    Object.assign(king, { hp: 100, active: true, cooldown: 3 });
    for (const [i, id] of (["giant", "witch"] as const).entries())
      for (const e of unit(id, "red", 4 + i, 20)) {
        e.active = false;
        e.speed = 0;
      }
    for (const e of unit(ranged ? "musketeer" : "lumberjack", "blue", king.x, king.y + (ranged ? 5.5 : 2)))
      Object.assign(e, { hp: 200, deploy: 2.3 });
    const race = scenario === "ai-freeze-race" || ranged;
    if (race) battle.entities.find((e) => e.team === "blue" && e.king)!.hp = 48;
    battle.players.red.hand = fast ? ["zap", "freeze", "pekka", "pekka"]
      : race ? ["rocket", "freeze", "pekka", "pekka"]
      : ["freeze", "clone", "pekka", "pekka"];
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = fast ? 4 : race ? 6 : 4;
  } else if (scenario.startsWith("ai-army-")) {
    const card = scenario.endsWith("hound") ? "lava-hound"
      : ["ai-army-musketeers", "ai-army-mirror", "ai-army-blast"].includes(scenario) ? "three-musketeers" : "golem";
    for (const tower of battle.entities.filter(e => e.team === "blue" && !e.king)) tower.active = true;
    battle.players.red.hand = [card, "knight", "skeletons", "archers"];
    battle.players.red.queue = ["pekka", "mirror", "rocket", "lightning"];
    battle.players.red.elixir = scenario.endsWith("saving") || scenario.endsWith("pressure") ? 6 : Math.min(10, CARD_MAP[card].cost + 2);
    if (scenario.endsWith("pressure")) {
      battle.players.red.hand[3] = "musketeer";
      for (const body of unit("baby-dragon", "blue", 4, 10)) Object.assign(body, { active: false, speed: 0 });
    } else if (scenario.endsWith("late")) {
      battle.tick = 166 * 30;
      battle.players.red.elixir = 6;
    } else {
      battle.entities.find(e => e.team === "blue" && e.lane === (scenario.endsWith("blast") ? "left" : "right"))!.hp = 2500;
      if (scenario.endsWith("mirror")) {
        battle.players.red.hand[0] = "mirror";
        battle.players.red.lastPlayed = "three-musketeers";
        battle.players.red.elixir = 10;
      } else if (scenario.endsWith("blast")) {
        cast("rocket", "blue", 3.5, 9);
        battle.projectiles.find(p => p.style === "rocket")!.delay = 2;
      }
    }
  } else if (scenario.startsWith("ai-graveyard-")) {
    for (const tower of battle.entities.filter(e => e.team === "blue" && !e.king)) tower.active = true;
    battle.players.red.hand = ["graveyard", "knight", "golem", "three-musketeers"];
    battle.players.red.queue = ["golem", "three-musketeers", "knight", "archers"];
    battle.players.red.elixir = scenario.endsWith("saving") || scenario.endsWith("pressure") ? 6 : 7;
    if (scenario.endsWith("king")) {
      for (const tower of battle.entities.filter(e => e.team === "blue" && !e.king))
        (battle as unknown as { hurt: (body: Entity, damage: number) => void }).hurt(tower, tower.hp);
      Object.assign(battle.entities.find(e => e.team === "blue" && e.king)!, { hp: 1000, active: true });
    } else if (scenario.endsWith("pressure")) {
      battle.players.red.hand[3] = "musketeer";
      for (const body of unit("baby-dragon", "blue", 4, 10)) Object.assign(body, { active: false, speed: 0 });
    } else if (scenario.endsWith("late")) battle.tick = 166 * 30;
    else if (!scenario.endsWith("saving")) {
      battle.entities.find(e => e.team === "blue" && e.lane === "right")!.hp = 1000;
      if (scenario.endsWith("mirror")) {
        battle.players.red.hand[0] = "mirror";
        battle.players.red.lastPlayed = "graveyard";
        battle.players.red.elixir = 8;
      } else if (scenario.endsWith("blast")) cast("poison", "blue", 14.5, 25.5);
      else if (scenario.endsWith("guard"))
        for (const body of unit("wizard", "blue", 14.5, 25.5)) body.speed = 0;
    }
  } else if (scenario.startsWith("ai-barrel-")) {
    for (const tower of battle.entities.filter(e => e.team === "blue" && !e.king)) tower.active = true;
    battle.players.red.hand = ["goblin-barrel", "knight", "golem", "three-musketeers"];
    battle.players.red.queue = ["golem", "three-musketeers", "knight", "archers"];
    battle.players.red.elixir = 6;
    if (scenario.endsWith("collector")) unit("elixir-collector", "blue", 1.5, 30.5);
    else if (scenario.endsWith("king")) {
      for (const tower of battle.entities.filter(e => e.team === "blue" && !e.king))
        (battle as unknown as { hurt: (body: Entity, damage: number) => void }).hurt(tower, tower.hp);
      Object.assign(battle.entities.find(e => e.team === "blue" && e.king)!, { hp: 1000, active: true });
    } else if (scenario.endsWith("pressure")) {
      battle.players.red.hand[3] = "musketeer";
      for (const body of unit("baby-dragon", "blue", 4, 10)) Object.assign(body, { active: false, speed: 0 });
    } else {
      battle.entities.find(e => e.team === "blue" && e.lane === "right")!.hp = 1000;
      if (scenario.endsWith("mirror")) {
        battle.players.red.hand[0] = "mirror";
        battle.players.red.lastPlayed = "goblin-barrel";
      } else if (scenario.endsWith("blast")) cast("poison", "blue", 14.5, 25.5);
      else if (scenario.endsWith("guard"))
        for (const body of unit("wizard", "blue", 14.5, 25.5)) body.speed = 0;
    }
  } else if (scenario.startsWith("ai-miner-defense-")) {
    if (scenario.endsWith("legal")) battle.play("blue", battle.players.blue.hand.indexOf("hog-rider"), 14.5, 18);
    else {
      if (scenario.endsWith("king")) {
        const tower = battle.entities.find(e => e.team === "red" && e.lane === "right")!;
        (battle as unknown as { hurt: (body: Entity, damage: number) => void }).hurt(tower, tower.hp);
        Object.assign(battle.entities.find(e => e.team === "red" && e.king)!, { active: false, activation: 0 });
      }
      for (const hog of unit("hog-rider", "blue", 14.5, 14.2)) {
        hog.deploy = 2.6;
        if (scenario.endsWith("rage")) hog.rage = { remaining: 7.6 };
        if (scenario.endsWith("stun")) hog.stun = 4.6;
      }
      if (scenario.endsWith("rage-area")) cast("rage", "blue", 14.5, 14.2);
      if (scenario.endsWith("freeze-area")) {
        cast("freeze", "red", 14.5, 14.2);
        battle.actions = battle.actions.filter(action => action.team !== "red");
      }
      battle.players.red.hand = [scenario.endsWith("mirror") ? "mirror" : "miner", "pekka", "pekka", "pekka"];
      battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
      battle.players.red.elixir = scenario.endsWith("mirror") ? 4 : 3;
      if (scenario.endsWith("mirror")) battle.players.red.lastPlayed = "miner";
    }
  } else if (scenario.startsWith("ai-miner-")) {
    for (const tower of battle.entities.filter(e => e.team === "blue" && !e.king)) tower.active = true;
    battle.players.red.hand = ["miner", "knight", "golem", "three-musketeers"];
    battle.players.red.queue = ["golem", "three-musketeers", "knight", "archers"];
    battle.players.red.elixir = 6;
    if (scenario.endsWith("collector")) unit("elixir-collector", "blue", 1.5, 30.5);
    else if (scenario.endsWith("king")) {
      const tower = battle.entities.find(e => e.team === "blue" && e.lane === "left")!;
      (battle as unknown as { hurt: (body: Entity, damage: number) => void }).hurt(tower, tower.hp);
      Object.assign(battle.entities.find(e => e.team === "blue" && e.king)!, { hp: 1000, active: true });
    } else if (scenario.endsWith("pressure")) {
      battle.players.red.hand[3] = "musketeer";
      for (const body of unit("baby-dragon", "blue", 4, 10)) Object.assign(body, { active: false, speed: 0 });
    } else {
      battle.entities.find(e => e.team === "blue" && e.lane === "right")!.hp = 1000;
      if (scenario.endsWith("mirror")) {
        battle.players.red.hand[0] = "mirror";
        battle.players.red.lastPlayed = "miner";
      } else if (scenario.endsWith("blast")) cast("poison", "blue", 14.5, 25.5);
    }
  } else if (scenario.startsWith("ai-siege-")) {
    const card = scenario.includes("mortar") ? "mortar" : "x-bow";
    battle.players.red.hand = [card, "knight", "golem", "three-musketeers"];
    battle.players.red.queue = ["knight", "musketeer", "archers", "golem"];
    battle.players.red.elixir = scenario.endsWith("saving") || scenario.endsWith("pressure") ? 6 : CARD_MAP[card].cost + 2;
    if (scenario.endsWith("-finish")) {
      // First normal AI decision is before the 75th simulation step.
      battle.tick = 180 * 30 - 74 - (card === "mortar" ? 202 : 130);
      battle.players.red.hand = [card, "rage", "freeze", "clone"];
      battle.players.red.queue = ["rage", "freeze", "clone", card];
      battle.entities.find(e => e.team === "blue" && e.lane === "right")!.hp = CARD_MAP[card].damage;
    } else if (scenario.endsWith("weak")) battle.entities.find(e => e.team === "blue" && e.lane === "right")!.hp = 1000;
    else if (scenario.endsWith("king")) {
      const tower = battle.entities.find(e => e.team === "blue" && e.lane === "left")!;
      (battle as unknown as { hurt: (body: Entity, damage: number) => void }).hurt(tower, tower.hp);
    } else if (scenario.endsWith("pressure")) {
      battle.players.red.hand[3] = "musketeer";
      for (const entity of unit("baby-dragon", "blue", 4, 10)) Object.assign(entity, { active: false, speed: 0 });
    } else if (scenario.endsWith("screen")) {
      battle.players.red.hand = [card, "knight", "pekka", "mirror"];
      for (const entity of unit("cannon", "blue", 9, 18)) entity.active = false;
    } else if (scenario.endsWith("blast")) {
      battle.entities.find(e => e.team === "blue" && e.lane === "left")!.hp = 1000;
      cast("rocket", "blue", 3.5, 14);
    }
  } else if (scenario.startsWith("ai-spawner-")) {
    const card = scenario.endsWith("goblin") ? "goblin-hut"
      : scenario.endsWith("furnace") || scenario.endsWith("blast") ? "furnace" : "barbarian-hut";
    battle.players.red.hand = [card, "knight", "golem", "three-musketeers"];
    battle.players.red.queue = ["knight", "golem", "musketeer", "arrows"];
    battle.players.red.elixir = scenario.endsWith("barbarian") ? 9 : scenario.endsWith("goblin") ? 7 : 6;
    if (scenario.endsWith("pressure")) {
      for (const entity of unit("knight", "blue", 4, 10))
        Object.assign(entity, { active: false, speed: 0 });
    } else if (scenario.endsWith("blast")) cast("rocket", "blue", 9, 10);
    else if (scenario.endsWith("late")) {
      battle.tick = 153 * 30;
      // Keep this late-hut check free of a second, faster army investment.
      battle.players.red.hand[3] = "mirror";
    }
  } else if (scenario.startsWith("ai-collector-")) {
    // Leave the AI with support spells that require a push. Heal Spirit
    // can start its own push, obscuring both saving and collection.
    battle.players.red.hand = ["elixir-collector", "rage", "freeze", "clone"];
    battle.players.red.queue = ["rage", "freeze", "clone", "elixir-collector"];
    battle.players.red.elixir = 8;
    if (scenario.endsWith("pressure")) {
      for (const entity of unit("knight", "blue", 4, 10))
        Object.assign(entity, { active: false, speed: 0 });
      battle.players.red.hand = ["elixir-collector", "knight", "golem", "giant"];
    } else if (scenario.endsWith("blast")) {
      cast("rocket", "blue", 1.5, 1.5);
    } else if (scenario.endsWith("late")) battle.tick = 3600;
  } else if (["ai-rage", "ai-freeze", "ai-poison", "ai-heal", "ai-clone"].includes(scenario)) {
    const card = scenario.slice(3) as "rage" | "freeze" | "poison" | "heal" | "clone";
    if (card === "rage") {
      for (const e of unit("giant", "red", 4, 20)) {
        e.active = false;
        e.speed = 0;
      }
    } else if (card === "freeze") {
      for (const e of unit("balloon", "red", 4, 23)) {
        e.active = false;
        e.speed = 0;
      }
      for (const e of unit("wizard", "blue", 4, 22)) {
        e.active = false;
        e.speed = 0;
      }
    } else if (card === "heal" || card === "clone") {
      for (const [i, id] of (card === "heal"
        ? ["musketeer", "musketeer"] as const
        : ["giant", "witch"] as const).entries())
        for (const e of unit(id, "red", 4 + i, 20)) {
          e.active = false;
          e.speed = 0;
          e.deploy = 3;
          if (card === "heal") e.hp = e.maxHp * 0.2;
        }
    } else {
      for (const id of ["wizard", "witch"] as const)
        for (const e of unit(id, "blue", id === "wizard" ? 4 : 5, 23)) {
          e.active = false;
          e.speed = 0;
        }
    }
    battle.players.red.hand = [card, "pekka", "pekka", "pekka"];
    battle.players.red.queue[0] = card;
    battle.players.red.elixir = card === "rage" ? 2
      : card === "heal" || card === "clone" ? 3 : 10;
  } else if (scenario.startsWith("ai-defense-balloon")) {
    unit("balloon", "blue", 14, 14.2);
    if (scenario.endsWith("blocked"))
      for (const e of unit("tesla", "red", 9, 10)) {
        e.active = false;
        e.burrow = { exposure: 0, idle: 0, phase: "hidden" };
      }
    battle.players.red.hand = ["cannon", "giant", "hog-rider", "prince"];
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = 3;
    // The fixture's red Tesla setup is not an AI decision.
    battle.actions = battle.actions.filter((a) => a.team !== "red");
  } else if (scenario.startsWith("ai-defense-moving-")) {
    unit("hog-rider", "blue", scenario.endsWith("left") ? 4 : 14, 17.1);
    battle.players.red.hand = [
      "mini-pekka",
      "giant",
      "pekka",
      "three-musketeers",
    ];
    battle.players.red.queue = ["prince", "wizard", "witch", "balloon"];
    battle.players.red.elixir = 4;
  } else if (scenario.startsWith("ai-defense-")) {
    if (
      scenario === "ai-defense-ground-swarm" ||
      scenario === "ai-defense-air-swarm" ||
      scenario.startsWith("ai-defense-fallback-")
    ) {
      const card =
        scenario === "ai-defense-ground-swarm"
          ? "skeleton-army"
          : "minion-horde";
      for (const e of unit(card, "blue", 4, 8)) e.active = false;
      for (const e of unit("hog-rider", "blue", 14, 8)) e.active = false;
    } else if (scenario === "ai-defense-lane") {
      for (const e of unit("skeletons", "blue", 4, 1)) {
        e.hp = 1;
        e.active = false;
      }
      for (const e of unit("hog-rider", "blue", 14, 8)) e.active = false;
      battle.entities.find((e) => e.team === "red" && e.lane === "right")!.hp =
        100;
    } else {
      // Approach the King without starting inside its native footprint.
      for (const e of unit("knight", "blue", 9, 6)) e.active = false;
    }
    battle.players.red.hand =
      scenario === "ai-defense-ground-swarm"
        ? ["mini-pekka", "valkyrie", "giant", "hog-rider"]
        : scenario === "ai-defense-air-swarm"
          ? ["mini-pekka", "baby-dragon", "musketeer", "giant"]
          : ["mini-pekka", "knight", "giant", "hog-rider"];
    battle.players.red.elixir = 4;
    if (scenario.startsWith("ai-defense-fallback-")) {
      battle.players.red.hand = scenario.endsWith("unaffordable")
        ? ["knight", "musketeer", "giant", "hog-rider"]
        : ["knight", "mini-pekka", "giant", "hog-rider"];
      battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
      battle.players.red.elixir = 3;
    }
  } else if (scenario.startsWith("ai-lightning-pull-")) {
    const king = battle.entities.find((e) => e.team === "red" && e.king)!;
    Object.assign(king, { hp: 350, active: true, cooldown: 3 });
    const inward = scenario.endsWith("in"), race = scenario.endsWith("race");
    if (race) battle.entities.find((e) => e.team === "blue" && e.king)!.hp = 48;
    for (const [x, hp, card] of [[8, 900, "knight"], [10, 800, "knight"], [13.25 + (inward ? 0.3 : -0.3), 250, "giant"]] as const)
      for (const e of unit(card, "red", x, king.y)) Object.assign(e, { hp, active: false });
    for (const e of unit("lumberjack", "blue", king.x, king.y + 2)) Object.assign(e, { hp: 200, deploy: 2.3 });
    battle.players.red.hand = race ? ["rocket", "freeze", "pekka", "pekka"] : ["freeze", "pekka", "pekka", "pekka"];
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = race ? 6 : 4;
    battle.actions = [];
  } else if (scenario.startsWith("ai-lightning-windup-")) {
    const king = battle.entities.find((e) => e.team === "red" && e.king)!;
    Object.assign(king, { hp: 300, active: true, cooldown: 3 });
    for (const x of [8.5, 9.5])
      for (const e of unit(scenario.endsWith("shield") ? "dark-prince" : "lumberjack", "blue", x, 4.5))
        Object.assign(e, { hp: 200, deploy: 2.3 });
    battle.players.red.hand = ["lightning", "freeze", "pekka", "pekka"];
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = 10;
  } else if (scenario.startsWith("ai-lightning-defense-")) {
    battle.entities = battle.entities.filter((e) => !(e.team === "red" && e.kind === "tower" && !e.king));
    battle.players.blue.crowns = 2;
    const king = battle.entities.find((e) => e.team === "red" && e.king)!;
    Object.assign(king, { hp: 260, active: true, cooldown: 3 });
    for (const [x, hp, card] of [[8, 900, "knight"], [10, 800, "knight"], [10, 250, "giant"]] as const)
      for (const e of unit(card, "red", x, king.y))
        Object.assign(e, { hp, active: false });
    for (const e of unit("lumberjack", "blue", king.x, king.y + 2))
      Object.assign(e, { deploy: 2.3 });
    battle.players.red.hand = [scenario.endsWith("freeze") ? "freeze" : "tornado", "pekka", "pekka", "pekka"];
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = 4;
    battle.actions = [];
  } else if (scenario.startsWith("ai-approach-")) {
    const card = scenario.endsWith("balloon") ? "balloon" : "hog-rider";
    const target = battle.entities.find(e => e.team === "red" && !e.king && e.lane === "left")!;
    const y = scenario === "ai-approach-arrows-hog" ? 11 : card === "balloon" ? 20 : 15;
    for (const e of unit(card, "blue", 3.5, y))
      Object.assign(e, { hp: card === "balloon" ? Math.min(CARD_MAP.rocket.damage, e.maxHp * 0.8) : CARD_MAP.fireball.damage, deploy: 2.4, target: target.id });
    battle.players.red.hand = [card === "balloon" ? "rocket" : "fireball", "three-musketeers", "three-musketeers", "three-musketeers"];
    battle.players.red.queue = ["three-musketeers", "three-musketeers", "three-musketeers", "three-musketeers"];
    battle.actions = [];
  } else if (scenario === "ai-pulled-log-legal") {
    battle.play("blue", battle.players.blue.hand.indexOf("wizard"), 9, 22);
  } else if (scenario.startsWith("ai-pulled-aim-")) {
    const rest: CardId = scenario.includes("doomed") ? "three-musketeers" : "pekka";
    for (const y of [19, 20, 21])
      for (const e of unit("wizard", "blue", 5, y))
        Object.assign(e, { hp: scenario.includes("doomed") ? (scenario.endsWith("rocket") ? 150 : 200) : 500, active: false });
    battle.players.red.hand = [scenario.includes("-log") ? "log" : scenario.endsWith("rocket") ? "rocket" : "fireball", rest, rest, rest];
    battle.players.red.queue = [rest, rest, rest, rest];
    battle.actions = [];
  } else if (scenario.startsWith("ai-pulled-reserve-")) {
    const inward = scenario.endsWith("in");
    for (const y of [19, 20, 21])
      for (const e of unit("wizard", "blue", inward ? 9 : 5, y))
        Object.assign(e, { hp: 500, active: false });
    battle.players.red.hand = ["zap", "pekka", "pekka", "pekka"];
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = 2;
    battle.actions = [];
  } else if (scenario.startsWith("ai-health-")) {
    const king = battle.entities.find((e) => e.team === "red" && e.king)!;
    Object.assign(king, { hp: 300, active: true, cooldown: 3 });
    const shield = scenario === "ai-health-shield";
    for (const x of [8.5, 9.5])
      for (const e of unit(shield ? "dark-prince" : "lumberjack", "blue", x, 4.5))
        Object.assign(e, { hp: 200, deploy: 2.3 });
    battle.players.red.hand = [shield ? "arrows" : scenario === "ai-health-late" ? "rocket" : "fireball", "freeze", "pekka", "pekka"];
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = shield ? 7 : scenario === "ai-health-late" ? 10 : 8;
  } else if (scenario.startsWith("ai-combined-")) {
    const king = battle.entities.find((e) => e.team === "red" && e.king)!;
    Object.assign(king, { hp: 300, active: true, cooldown: 3 });
    battle.entities.find((e) => e.team === "blue" && e.king)!.hp = 48;
    const split = scenario === "ai-combined-split";
    if (split) {
      battle.entities = battle.entities.filter((e) => !(e.team === "red" && !e.king));
      battle.players.blue.crowns = 2;
    }
    for (const x of split ? [4, 14] : [8.5, 9.5])
      for (const e of unit(split ? "musketeer" : "lumberjack", "blue", x, split ? 7 : 4.5))
        Object.assign(e, { hp: 200, deploy: split ? 2.4 : 2.3 });
    battle.players.red.hand = ["rocket", scenario === "ai-combined-tornado" ? "tornado" : "freeze", "pekka", "pekka"];
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = 6;
  } else if (scenario.startsWith("ai-tornado-lightning-")) {
    const king = battle.entities.find((e) => e.team === "blue" && e.king)!;
    king.hp = 250;
    const preserve = scenario.endsWith("preserve");
    if (preserve)
      for (const [card, x, y] of [["wizard", 12.2, 27.5], ["witch", 12.2, 31.3], ["musketeer", 11, 29.5]] as const)
        for (const e of unit(card, "blue", x, y)) Object.assign(e, { hp: 100, active: false });
    for (const [card, x, hp] of [["knight", 8, 900], ["knight", 10, 800], ["giant", preserve ? 13.4 : 13, 400]] as const)
      for (const e of unit(card, "blue", x, king.y)) Object.assign(e, { hp, active: false });
    battle.players.red.hand = ["tornado", "pekka", "pekka", "pekka"];
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
    battle.actions = [];
  } else if (scenario.startsWith("ai-tornado-")) {
    if (scenario === "ai-tornado-air") {
      for (const e of unit("minions", "blue", 4, 10)) Object.assign(e, { hp: 160, active: false });
      battle.players.red.hand = ["tornado", "pekka", "pekka", "pekka"];
      battle.players.red.elixir = 3;
    } else {
      const king = battle.entities.find((e) => e.team === "red" && e.king)!;
      Object.assign(king, { hp: 100, active: true, cooldown: 3 });
      for (const e of unit("lumberjack", "blue", king.x, king.y + 2))
        Object.assign(e, { hp: 200, deploy: 2.3 });
      const race = scenario === "ai-tornado-race";
      if (race) battle.entities.find((e) => e.team === "blue" && e.king)!.hp = 48;
      battle.players.red.hand = race ? ["rocket", "tornado", "pekka", "pekka"] : ["tornado", "pekka", "pekka", "pekka"];
      battle.players.red.elixir = race ? 6 : 3;
    }
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
  } else if (scenario.startsWith("ai-log-")) {
    if (scenario === "ai-log-king") {
      battle.entities.find((e) => e.team === "blue" && e.king)!.hp = 35;
      battle.players.red.hand = ["mirror", "log", "pekka", "pekka"];
      battle.players.red.lastPlayed = "log";
      battle.players.red.elixir = 3;
    } else {
      for (const e of unit(scenario === "ai-log-air" ? "minions" : "goblins", "blue", 4, 10))
        Object.assign(e, { active: false, speed: 0 });
      battle.players.red.hand = ["log", "pekka", "pekka", "pekka"];
      battle.players.red.elixir = 2;
    }
    battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
  } else if (scenario === "ai-lightning-combo") {
    const king = battle.entities.find((e) => e.team === "blue" && e.king)!;
    king.hp = 80;
    for (const card of ["wizard", "witch", "musketeer"] as CardId[])
      for (const e of unit(card, "blue", king.x, king.y))
        Object.assign(e, { hp: 100, active: false, speed: 0 });
    battle.players.red.hand = ["lightning", "pekka", "pekka", "pekka"];
    battle.players.red.queue = ["zap", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = 10;
  } else if (scenario === "ai-lightning-health") {
    const king = battle.entities.find((e) => e.team === "blue" && e.king)!;
    king.hp = 400;
    for (let i = 0; i < 3; i++)
      for (const e of unit("giant", "blue", king.x, king.y))
        Object.assign(e, { hp: 600, active: false, speed: 0 });
    cast("fireball", "red", king.x, king.y);
    battle.players.red.hand = ["lightning", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = 6;
  } else if (scenario === "ai-lightning-followup") {
    battle.entities.find((e) => e.team === "blue" && !e.king)!.hp = 100;
    for (const [card, x, y] of [["witch", 3, 25], ["wizard", 5, 25]] as [CardId, number, number][])
      for (const e of unit(card, "blue", x, y)) Object.assign(e, { active: false, speed: 0 });
    battle.players.red.hand = ["lightning", "pekka", "pekka", "pekka"];
    battle.players.red.queue = ["fireball", "pekka", "pekka", "pekka"];
    battle.players.red.elixir = 10;
  } else if (scenario === "ai-lightning" || scenario === "ai-lightning-king") {
    if (scenario === "ai-lightning") {
      for (const [card, x, y] of [["wizard", 4, 9], ["witch", 6, 9], ["musketeer", 5, 11]] as [CardId, number, number][])
        for (const e of unit(card, "blue", x, y)) Object.assign(e, { active: false, speed: 0 });
    } else {
      battle.entities.find((e) => e.team === "blue" && e.king)!.hp = 250;
      battle.entities.find((e) => e.team === "red" && e.king)!.hp = 100;
    }
    battle.players.red.hand = scenario === "ai-lightning" ? ["lightning", "pekka", "pekka", "pekka"] : ["mirror", "lightning", "pekka", "pekka"];
    battle.players.red.lastPlayed = "lightning";
    battle.players.red.elixir = scenario === "ai-lightning" ? 6 : 7;
  } else if (scenario === "ai-regulation" || scenario === "ai-regulation-tie") {
    battle.tick = 5295;
    battle.entities.find((e) => e.team === "red" && e.king)!.hp = 100;
    battle.entities.find((e) => e.team === "blue" && e.king)!.hp = 300;
    battle.entities.find((e) => e.team === "blue" && !e.king)!.hp = 48;
    if (scenario === "ai-regulation-tie") {
      const removed = battle.entities.find((e) => e.team === "red" && !e.king)!;
      battle.entities = battle.entities.filter((e) => e.id !== removed.id);
      battle.players.blue.crowns = 1;
    }
    battle.players.red.hand = ["rocket", "zap", "pekka", "pekka"];
    battle.players.red.elixir = 6;
  } else if (
    scenario === "ai-overtime" ||
    scenario === "ai-tiebreaker" ||
    scenario === "ai-overtime-reserved"
  ) {
    const king = battle.entities.find((e) => e.team === "red" && e.king)!;
    const enemyKing = battle.entities.find((e) => e.team === "blue" && e.king)!;
    const princess = battle.entities.find((e) => e.team === "blue" && !e.king)!;
    if (scenario !== "ai-tiebreaker") {
      const reserved = scenario === "ai-overtime-reserved";
      battle.tick = 6000;
      king.hp = 100;
      enemyKing.hp = reserved ? 48 : 300;
      princess.hp = 48;
      const target = reserved ? princess : king;
      cast("rocket", reserved ? "red" : "blue", target.x, target.y);
      const incoming = battle.projectiles.at(-1)!;
      incoming.remaining = reserved ? 2.6 : 3;
      incoming.elapsed = incoming.duration - incoming.remaining;
      incoming.flight = {
        x:
          incoming.x +
          ((incoming.tx - incoming.x) * incoming.elapsed) / incoming.duration,
        y:
          incoming.y +
          ((incoming.ty - incoming.y) * incoming.elapsed) / incoming.duration,
      };
      battle.players.red.hand = reserved
        ? ["zap", "pekka", "pekka", "pekka"]
        : ["rocket", "zap", "pekka", "pekka"];
      battle.players.red.elixir = reserved ? 2 : 6;
    } else {
      battle.tick = 8919;
      king.hp = 80;
      princess.hp = 100;
      battle.players.red.hand = ["zap", "pekka", "pekka", "pekka"];
      battle.players.red.elixir = 2;
    }
  } else if (scenario === "ai-launched-poison" || scenario === "ai-launched-zap") {
    const king = battle.entities.find((e) => e.team === "red" && e.king)!;
    const enemyKing = battle.entities.find((e) => e.team === "blue" && e.king)!;
    king.hp = 100;
    enemyKing.hp = scenario === "ai-launched-poison" ? 20 : 48;
    cast("rocket", "blue", king.x, king.y);
    const incoming = battle.projectiles.at(-1)!;
    // Start with a physically consistent shot already partway along its path.
    const remaining = scenario === "ai-launched-poison" ? 3.85 : 2.8;
    incoming.elapsed = incoming.duration - remaining;
    incoming.remaining = remaining;
    incoming.flight = {
      x: incoming.x + (incoming.tx - incoming.x) * incoming.elapsed / incoming.duration,
      y: incoming.y + (incoming.ty - incoming.y) * incoming.elapsed / incoming.duration,
    };
    if (scenario === "ai-launched-zap") cast("rocket", "red", enemyKing.x, enemyKing.y);
    battle.players.red.hand = scenario === "ai-launched-poison"
      ? ["arrows", "poison", "pekka", "pekka"] : ["zap", "arrows", "pekka", "pekka"];
    battle.players.red.elixir = scenario === "ai-launched-poison" ? 4 : 3;
  } else if (scenario === "ai-spells" || scenario === "ai-spells-mirror") {
    // Let the ordinary AI timer choose its cast; no private think call here.
    const tower = battle.entities.find((e) => e.team === "blue" && !e.king)!;
    tower.hp = 100;
    const mirrored = scenario === "ai-spells-mirror";
    battle.players.red.hand = mirrored
      ? ["mirror", "fireball", "pekka", "pekka"]
      : ["rocket", "fireball", "pekka", "giant"];
    battle.players.red.elixir = mirrored ? 5 : 10;
    if (mirrored) battle.players.red.lastPlayed = "fireball";
  } else if (scenario === "rocket") {
    cast("rocket", "blue", 4, 10);
    cast("rocket", "red", 14, 22);
  } else if (scenario === "fireball") {
    cast("fireball", "blue", 4, 13);
    cast("fireball", "red", 14, 19);
  } else if (scenario === "rocket-trail") {
    cast("rocket", "blue", 4, 13);
  } else if (scenario === "lightning") {
    for (const card of ["giant", "knight", "minions"] as CardId[])
      for (const entity of unit(card, "red", 4, 12)) entity.active = false;
    cast("lightning", "blue", 4, 12);
  } else if (scenario === "log") {
    for (const entity of unit("giant", "red", 4, 13)) {
      entity.active = false;
      entity.hp = entity.maxHp = 10000;
    }
    cast("log", "blue", 4, 22);
  } else if (scenario === "tornado") {
    for (const card of ["giant", "minions"] as CardId[])
      for (const entity of unit(card, "red", 7, 11)) {
        entity.active = false;
        entity.hp = entity.maxHp = 10000;
      }
  } else if (scenario === "goblin-barrel") {
    cast("goblin-barrel", "blue", 4, 9);
  } else if (scenario === "graveyard") {
    for (const tower of battle.entities) tower.hp = tower.maxHp = 100000;
    cast("graveyard", "blue", 5, 13);
    cast("graveyard", "red", 13, 19);
  } else if (scenario === "clone") {
    for (const card of ["knight", "minions"] as CardId[])
      for (const entity of unit(card, "blue", card === "knight" ? 4 : 6, 22))
        entity.active = false;
    for (const entity of unit("knight", "red", 8, 22)) entity.active = false;
    unit("cannon", "blue", 5, 22);
    cast("clone", "blue", 5, 22);
  } else if (scenario === "spell-impacts") {
    cast("zap", "blue", 4, 13);
    cast("arrows", "red", 14, 19);
  } else if (scenario === "miner") {
    cast("miner", "blue", 4, 8);
  } else if (scenario === "bowler") {
    const attacker = unit("bowler", "blue", 4, 21)[0];
    attacker.speed = 0;
    for (const [card, y] of [["knight", 18], ["knight", 16], ["minions", 17]] as [CardId, number][]) {
      for (const target of unit(card, "red", 4, y)) {
        target.active = false;
        target.speed = 0;
        target.damage = 0;
        target.hp = target.maxHp = 10000;
      }
    }
  } else if (scenario === "dark-prince") {
    const attacker = unit("dark-prince", "blue", 4, 21)[0];
    attacker.speed = 0;
    attacker.move = 3;
    attacker.chargeDistance = chargeRange(attacker.card, battle.rulesVersion);
    for (const [card, x, y] of [
      ["knight", 4, 19.9], ["knight", 4.85, 19.9], ["minions", 5, 19.8],
    ] as [CardId, number, number][]) {
      for (const target of unit(card, "red", x, y)) {
        target.active = false;
        target.speed = 0;
        target.damage = 0;
        target.hp = target.maxHp = 10000;
      }
    }
  } else if (scenario === "guards") {
    for (const guard of unit("guards", "blue", 9, 21)) {
      guard.active = false;
      guard.speed = guard.damage = 0;
    }
  } else if (scenario === "battle-ram") {
    const attacker = unit("battle-ram", "blue", 4, 23)[0];
    attacker.cooldown = 0;
    for (const target of unit("knight", "red", 4, 20)) {
      target.active = false;
      target.speed = target.damage = 0;
      target.hp = target.maxHp = 10000;
    }
    for (const target of unit("cannon", "red", 4, 17.5)) {
      target.active = false;
      target.damage = 0;
      target.hp = target.maxHp = 10000;
      target.lifetime = undefined;
    }
  } else if (scenario === "ice-wizard") {
    const attacker = unit("ice-wizard", "blue", 4, 21)[0];
    attacker.speed = attacker.cooldown = 0;
    const target = unit("knight", "red", 4, 18.5)[0];
    target.active = false;
    target.speed = target.damage = 0;
    target.hp = target.maxHp = 10000;
  } else if (scenario === "executioner") {
    const attacker = unit("executioner", "blue", 4, 21)[0];
    attacker.speed = attacker.cooldown = 0;
    for (const [card, y] of [["knight", 18], ["minions", 16.5]] as [CardId, number][]) {
      for (const [index, target] of unit(card, "red", 4, y).entries()) {
        target.x = index ? 14 : 4;
        target.y = y;
        target.active = false;
        target.speed = target.damage = 0;
        target.hp = target.maxHp = 10000;
      }
    }
  } else if (scenario === "projectile-muzzle") {
    const chosen = (document.querySelector("#attack-card") as HTMLSelectElement).value;
    const card = ["musketeer", "cannon", "princess", "baby-dragon", "king-tower", "executioner", "bowler"].includes(chosen) ? chosen : "musketeer";
    for (const team of ["blue", "red"] as const) {
      const attacker = card === "king-tower" ? battle.entities.find(e=>e.team === team && e.king)!
        : unit(card as CardId, team, team === "blue" ? 4 : 14, team === "blue" ? 22 : 10)[0];
      Object.assign(attacker, { active: true, activation: 0, speed: 0, cooldown: 0, deploy: 0, lifetime: undefined });
      const enemy = team === "blue" ? "red" : "blue";
      const victim = unit("cannon", enemy, team === "blue" ? 7 : 11, team === "blue" ? 10 : 22)[0];
      const reach = new URL(location.href).searchParams.get("rangeDistance") === "near" ? 2 : attackReach(attacker, victim) - 0.05;
      Object.assign(victim, { x: attacker.x + (team === "blue" ? 1 : -1) * reach * 0.6,
        y: attacker.y + (team === "blue" ? -1 : 1) * reach * 0.8,
        active: false, deploy: 0, hp: 1e6, maxHp: 1e6, lifetime: undefined });
      attacker.target = victim.id;
      attackClockTargets.set(attacker.id, victim.id);
    }
  } else if (scenario === "target-loss") {
    const chosen = (document.querySelector("#attack-card") as HTMLSelectElement).value as CardId;
    const card = ["valkyrie", "bomber", "princess", "bowler", "executioner", "mortar", "bomb-tower", "musketeer"].includes(chosen) ? chosen : "bomber";
    for (const team of ["blue", "red"] as const) {
      const x = team === "blue" ? 4 : 14, y = team === "blue" ? 22 : 10;
      const attacker = unit(card, team, x, y)[0];
      Object.assign(attacker, { speed: 0, cooldown: 0, lifetime: undefined });
      const target = unit("knight", team === "blue" ? "red" : "blue", x, y)[0];
      Object.assign(target, { active: false, hp: 1e6, maxHp: 1e6, speed: 0 });
      target.y = attacker.y + (team === "blue" ? -1 : 1) * (attackReach(attacker, target) - 0.01);
      attacker.target = target.id;
      attackClockTargets.set(attacker.id, target.id);
    }
  } else if (scenario === "pending-range") {
    const card = (document.querySelector("#attack-card") as HTMLSelectElement).value as CardId;
    for (const team of ["blue", "red"] as const) {
      const x = team === "blue" ? 4 : 14, y = team === "blue" ? 22 : 10;
      const children = unit(card, team, x, y), attacker = children[0];
      for (const body of children.slice(1)) body.hp = 0;
      Object.assign(attacker, { speed: 0, cooldown: 0 });
      if (card === "sparky") attacker.sparkyCharge = specialAttacks(battle.rulesVersion).sparky.load;
      const target = unit(card === "sparky" ? "cannon" : "knight", team === "blue" ? "red" : "blue", x, y)[0];
      Object.assign(target, { active: false, hp: 1e6, maxHp: 1e6, speed: 0, lifetime: undefined });
      target.y = y + (team === "blue" ? -1 : 1) * (attackReach(attacker, target) - 0.01);
      attackClockTargets.set(attacker.id, target.id);
    }
  } else if (scenario === "sparky-preload") {
    for (const team of ["blue", "red"] as const)
      for (const [index, mode] of ["normal", "rage", "slow", "both"].entries()) {
        const attacker = unit("sparky", team, 2 + index * 4, team === "blue" ? 24 : 8)[0];
        Object.assign(attacker, { speed: 0, cooldown: 4.5 });
        if (mode === "rage" || mode === "both") attacker.rage = { remaining: 100 };
        if (mode === "slow" || mode === "both") attacker.slow = { remaining: 100 };
        clockModes.set(attacker.id, mode);
      }
  } else if (scenario === "sparky") {
    const attacker = unit("sparky", "blue", 4, 21)[0];
    attacker.speed = 0;
    attacker.cooldown = specialAttacks(battle.rulesVersion).sparky.load;
    for (const [card, x] of [["knight", 4], ["knight", 4.8], ["minions", 4.5]] as [CardId, number][]) {
      for (const [index, target] of unit(card, "red", x, 18).entries()) {
        target.x = index ? 14 : x;
        target.active = false;
        target.speed = target.damage = 0;
        target.hp = target.maxHp = 10000;
      }
    }
  } else if (scenario === "lumberjack") {
    const attacker = unit("lumberjack", "blue", 4, 21)[0];
    attacker.hp = 1;
    attacker.active = false;
    attacker.speed = 0;
    for (const [card, team, x] of [
      ["knight", "blue", 5],
      ["minions", "blue", 6],
      ["knight", "red", 9],
    ] as [CardId, Team, number][]) {
      for (const target of unit(card, team, x, 21)) {
        target.active = false;
        target.speed = target.damage = 0;
        target.hp = target.maxHp = 10000;
      }
    }
    cast("fireball", "red", 4, 21);
  } else if (scenario === "bats") {
    for (const bat of unit("bats", "blue", 4, 21)) {
      bat.speed = 0;
      bat.cooldown = 0;
    }
    for (const [index, target] of unit("minions", "red", 4, 19).entries()) {
      target.x = index ? 14 : 4;
      target.active = false;
      target.speed = target.damage = 0;
      target.hp = target.maxHp = 10000;
    }
  } else if (scenario === "summon-witch") {
    unit("witch", "blue", 4, 21)[0].speed = 0;
  } else if (scenario === "night-witch") {
    const witch = unit("night-witch", "blue", 4, 21)[0];
    witch.speed = 0;
    for (const target of unit("knight", "red", 4, 17.5)) {
      target.active = false;
      target.speed = target.damage = 0;
      target.hp = target.maxHp = 10000;
    }
  } else if (scenario === "bandit") {
    unit("bandit", "blue", 4, 21);
    for (const target of unit("knight", "red", 4, 16)) {
      target.active = false;
      target.speed = target.damage = 0;
      target.hp = target.maxHp = 10000;
    }
  } else if (scenario === "golem") {
    const golem = unit("golem", "blue", 4, 21)[0];
    golem.speed = 0;
    golem.age = 3;
    for (const [card, x] of [["knight", 4], ["minions", 4.5]] as [CardId, number][]) {
      for (const target of unit(card, "red", x, 20)) {
        target.active = false;
        target.speed = target.damage = 0;
        target.hp = target.maxHp = 10000;
      }
    }
  } else if (scenario === "ice-golem") {
    const golem = unit("ice-golem", "blue", 9, 21)[0];
    golem.speed = 0;
    golem.active = false;
    for (const [card, x] of [["knight", 9], ["minions", 9.7]] as [CardId, number][]) {
      for (const target of unit(card, "red", x, 20)) {
        target.active = false;
        target.speed = target.damage = 0;
        target.hp = target.maxHp = 10000;
      }
    }
  } else if (scenario === "giant-skeleton" || scenario === "bomb-tower") {
    const carrier = unit(scenario, "blue", 9, 21)[0];
    carrier.speed = 0;
    carrier.active = false;
    for (const [card, x] of [["knight", 9], ["minions", 9.7]] as [CardId, number][]) {
      for (const target of unit(card, "red", x, 20)) {
        target.active = false;
        target.speed = target.damage = 0;
        target.hp = target.maxHp = 10000;
      }
    }
  } else if (scenario === "lava-hound") {
    const hound = unit("lava-hound", "blue", 4, 12)[0];
    hound.speed = 0;
    for (const target of unit("cannon", "red", 4, 9.5)) {
      target.active = false;
      target.damage = 0;
      target.hp = target.maxHp = 10000;
      target.lifetime = undefined;
    }
    for (const target of unit("minions", "red", 7, 12.5)) {
      target.active = false;
      target.speed = target.damage = 0;
      target.hp = target.maxHp = 10000;
    }
  } else if (scenario === "electro-bolts") {
    const mode = (document.querySelector("#electro-mode") as HTMLSelectElement).value;
    for (const team of ["blue", "red"] as const) {
      const x = team === "blue" ? 4 : 14, y = team === "blue" ? 23 : 9;
      const front = team === "blue" ? -1 : 1, enemy = team === "blue" ? "red" : "blue";
      const attacker = unit("electro-wizard", team, x, y)[0];
      Object.assign(attacker, { speed: 0, age: 3 });
      const primary = unit("knight", enemy, x, y + front * 2)[0];
      Object.assign(primary, { active: false, hp: 1e6, maxHp: 1e6, age: 3 });
      attacker.target = primary.id;
      let other: Entity | undefined;
      if (mode !== "lone") {
        other = unit(mode === "split" ? "giant" : "knight", enemy,
          mode === "split" ? x + (team === "blue" ? 2.5 : -2.5) : x,
          mode === "split" ? y : y - front * 5.501)[0];
        Object.assign(other, { active: false, hp: 1e6, maxHp: 1e6, age: 3 });
      }
      electroTargets.set(attacker.id, { primary: primary.id, other: other?.id });
    }
  } else if (scenario === "minimum-range") {
    const large = (document.querySelector("#minimum-target") as HTMLSelectElement).value === "large";
    for (const team of ["blue", "red"] as const) {
      const x = team === "blue" ? 4 : 14, y = team === "blue" ? 23 : 9;
      const attacker = unit("mortar", team, x, y)[0];
      const target = unit(large ? "goblin-hut" : "knight", team === "blue" ? "red" : "blue", x, y)[0];
      Object.assign(target, { active: false, hp: 1e6, maxHp: 1e6, lifetime: undefined });
      target.x = attacker.x;
      target.y = attacker.y + (team === "blue" ? -1 : 1) * (large ? 4.3 : 4.55);
      minimumTargets.set(attacker.id, target.id);
    }
  } else if (scenario === "sight-range") {
    const card = (document.querySelector("#attack-card") as HTMLSelectElement).value as CardId;
    for (const team of ["blue", "red"] as const) {
      const x = team === "blue" ? 4 : 14, y = team === "blue" ? 23 : 9;
      const attacker = unit(card, team, x, y)[0];
      const target = unit("knight", team === "blue" ? "red" : "blue", x, y)[0];
      Object.assign(target, { active: false, hp: 1e6, maxHp: 1e6 });
      target.x = attacker.x;
      target.y = attacker.y + (team === "blue" ? -1 : 1) *
        (acquisitionSight({ ...attacker, sightRange: undefined }) + target.radius + attacker.radius / 2);
      attacker.speed = 0;
      attacker.target = null;
      clockModes.set(attacker.id, "sight");
      sightTargets.set(attacker.id, target.id);
    }
  } else if (scenario === "attack-range") {
    const card = (document.querySelector("#attack-card") as HTMLSelectElement).value as CardId;
    for (const team of ["blue", "red"] as const) {
      const x = team === "blue" ? 4 : 14, y = team === "blue" ? 23 : 9;
      const attacker = unit(card, team, x, y)[0];
      const target = unit("cannon", team === "blue" ? "red" : "blue", x, y)[0];
      Object.assign(target, { active: false, hp: 1e6, maxHp: 1e6, lifetime: undefined });
      target.x = attacker.x;
      target.y = attacker.y + (team === "blue" ? -1 : 1) *
        (attacker.range + target.radius + attacker.radius * 0.675);
      attacker.speed = 0;
      attacker.target = target.id;
      clockModes.set(attacker.id, "range");
    }
  } else if (scenario === "barrel-formation") {
    const team: Team = new URL(location.href).searchParams.get("team") === "red" ? "red" : "blue";
    const target = battle.entities.find((body) => body.team !== team && body.lane === "left")!;
    const previous = new Set(battle.entities.map((body) => body.id));
    cast("goblin-barrel", team, target.x, target.y);
    for (let tick = 0; tick < 240 && battle.projectiles.some((shot) => shot.style === "goblin-barrel"); tick++) battle.step();
    const children = battle.entities.filter((body) => !previous.has(body.id) && body.card === "goblins");
    barrelSpawnIds = children.map((body) => body.id);
    for (const body of children) body.active = false;
  } else if (scenario === "distant-targets") {
    distantStage = 0;
    const team: Team = new URL(location.href).searchParams.get("team") === "blue" ? "blue" : "red";
    const enemy = team === "blue" ? "red" : "blue", direction = team === "red" ? 1 : -1;
    const actor = unit("hog-rider", team, 2, 16 - direction * 4)[0];
    Object.assign(actor, { speed: 0, age: 3 });
    const cannon = unit("cannon", enemy, 9, actor.y + direction * 6)[0];
    Object.assign(cannon, { active: false, lifetime: undefined, hp: 1e6, maxHp: 1e6 });
    const princess = battle.entities.find((body) => body.team === enemy && body.lane === "left")!;
    const king = battle.entities.find((body) => body.team === enemy && body.king)!;
    primaryScoreTargets.set(actor.id, { mode: "distant", candidates: [cannon.id, princess.id, king.id] });
  } else if (scenario === "primary-geometry") {
    const team: Team = new URL(location.href).searchParams.get("team") === "blue" ? "blue" : "red";
    const enemy = team === "blue" ? "red" : "blue", direction = team === "red" ? 1 : -1;
    for (const body of battle.entities) Object.assign(body, { x: 60, y: 60 });
    const actor = unit("hog-rider", team, 2, 16)[0];
    Object.assign(actor, { x: 2, y: 16, speed: 0, age: 3 });
    const cannon = unit("cannon", enemy, 9, 16 + direction * 6)[0];
    Object.assign(cannon, { x: 9, y: 16 + direction * 6, active: false, lifetime: undefined, hp: 1e6, maxHp: 1e6 });
    const crown = battle.entities.find((body) => body.team === enemy && body.card === "tower" && !body.king)!;
    Object.assign(crown, { x: 4, y: 16 + direction * 10, hp: 1e6, maxHp: 1e6 });
    primaryScoreTargets.set(actor.id, { mode: "geometry", candidates: [cannon.id, crown.id] });
  } else if (scenario === "primary-score") {
    // Real Barrel impacts create the score fields before controlled positioning.
    const children = new Map<Team, Entity[]>();
    for (const team of ["blue", "red"] as const) {
      const enemy = team === "blue" ? "red" : "blue";
      const ids = new Set(battle.entities.map((entity) => entity.id));
      cast("goblin-barrel", enemy, 14, team === "blue" ? 24 : 8);
      for (let tick = 0; tick < 240 && battle.projectiles.some((shot) => shot.style === "goblin-barrel"); tick++) battle.step();
      const goblins = battle.entities.filter((entity) => !ids.has(entity.id) && entity.card === "goblins");
      for (const entity of goblins) Object.assign(entity, { active: false, hp: 1e6, maxHp: 1e6 });
      children.set(team, goblins);
    }
    for (const team of ["blue", "red"] as const) {
      const enemy = team === "blue" ? "red" : "blue", y = team === "blue" ? 24 : 8;
      const knight = unit("knight", team, 4, y)[0];
      const closer = unit("knight", enemy, 4, y + (team === "blue" ? -2.1 : 2.1))[0];
      const larger = unit("giant", enemy, 6.2, y)[0];
      Object.assign(knight, { x: 4, y, age: 3 });
      Object.assign(closer, { x: 4, y: y + (team === "blue" ? -2.1 : 2.1) });
      Object.assign(larger, { x: 6.2, y });
      for (const entity of [closer, larger]) Object.assign(entity, { active: false, hp: 1e6, maxHp: 1e6 });
      primaryScoreTargets.set(knight.id, { mode: "center", candidates: [closer.id, larger.id] });
      const cannon = unit("cannon", team, 14, y)[0];
      Object.assign(cannon, { x: 14, y, age: 3 });
      const goblins = children.get(team)!;
      for (const [index, child] of goblins.entries()) Object.assign(child, {
        x: index === 0 ? 12 : index === 1 ? 14 : 16,
        y: index === 1 ? y + (team === "blue" ? -2 : 2) : y,
        deploy: 0, speed: 0, active: false, age: 3,
      });
      primaryScoreTargets.set(cannon.id, { mode: "barrel", candidates: goblins.map((child) => child.id) });
    }
  } else if (scenario === "attack-clock") {
    // A source Mortar windup has 0.9 s left when these modifiers are applied.
    for (const team of ["blue", "red"] as const)
      for (const [index, mode] of ["normal", "rage", "slow", "both"].entries()) {
        const x = 2 + index * 4.6, y = team === "blue" ? 24 : 8;
        const attacker = unit("mortar", team, x, y)[0];
        const target = unit("giant", team === "blue" ? "red" : "blue", x, y + (team === "blue" ? -6 : 6))[0];
        Object.assign(target, { active: false, hp: 1e6, maxHp: 1e6 });
        Object.assign(attacker, { target: target.id, age: 3, cooldown: 100,
          pendingAttack: { target: target.id, remaining: 0.9, damage: attacker.damage } });
        if (mode === "rage" || mode === "both") attacker.rage = { remaining: 100 };
        if (mode === "slow" || mode === "both") attacker.slow = { remaining: 100 };
        clockModes.set(attacker.id, mode);
        attackClockTargets.set(attacker.id, target.id);
      }
  } else if (scenario === "inferno-tank") {
    for (const [index, beamHits] of [0, 4, 9, 49].entries()) {
      const x = index % 2 ? 11 : 2;
      const y = index < 2 ? 12 : 20;
      const attacker = unit("inferno-dragon", "blue", x, y)[0];
      Object.assign(attacker, { evolved: true, beamHits, tankUntil: 7 });
      const target = unit("giant", "red", x + 3.5, y)[0];
      target.active = false;
      target.hp = target.maxHp = 100000;
    }
  } else if (scenario === "inferno-clock") {
    const selected = (document.querySelector("#attack-card") as HTMLSelectElement).value;
    const card = selected === "inferno-tower" ? "inferno-tower" : "inferno-dragon";
    for (const team of ["blue", "red"] as const)
      for (const [index, mode] of ["normal", "rage", "slow", "both"].entries()) {
        const x = 2 + index * 4.6, y = team === "blue" ? 23 : 9;
        const attacker = unit(card, team, x, y)[0];
        const target = unit("giant", team === "blue" ? "red" : "blue", x, y + (team === "blue" ? -2 : 2))[0];
        target.active = false;
        target.hp = target.maxHp = 1e6;
        if (mode === "rage" || mode === "both") attacker.rage = { remaining: 100 };
        if (mode === "slow" || mode === "both") attacker.slow = { remaining: 100 };
        clockModes.set(attacker.id, mode);
      }
  } else if (scenario === "attack-impacts") {
    const attacker = (
      document.querySelector("#attack-card") as HTMLSelectElement
    ).value as CardId;
    unit(attacker, "blue", 9, 21);
    const points = attacker === "electro-wizard" ? [8, 10] : [9];
    for (const x of points)
      for (const target of unit(
        attacker === "balloon" || attacker === "giant" ? "cannon" : "giant",
        "red",
        x,
        18,
      )) {
        target.active = false;
        target.hp = target.maxHp = 10000;
      }
    if (attacker === "ice-spirit" || attacker === "fire-spirits")
      for (const target of unit("minions", "red", 9.8, 18)) {
        target.active = false;
        target.speed = target.damage = 0;
        target.hp = target.maxHp = 10000;
      }
  } else if (scenario === "elixir-collector") {
    unit("elixir-collector", "blue", 9, 22);
  } else if (scenario === "goblin-hut") {
    unit("goblin-hut", "blue", 9, 22);
    Object.assign(unit("giant", "red", 9, 17)[0], { speed: 0, active: false });
  } else if (scenario === "tombstone") {
    unit("tombstone", "blue", 9, 22);
  } else if (scenario === "furnace") {
    unit("furnace", "blue", 9, 22);
  } else if (scenario === "barbarian-hut") {
    unit("barbarian-hut", "blue", 9, 22);
  } else if (scenario === "footsteps") {
    for (const [card, x] of [
      ["knight", 4],
      ["prince", 14],
    ] as [CardId, number][]) {
      unit(card, "blue", x, 23);
      for (const target of unit("giant", "red", x, 10)) {
        target.active = false;
        target.hp = target.maxHp = 10000;
      }
    }
  } else if (scenario === "hog-jump" || scenario === "prince-jump") {
    const princes = scenario === "prince-jump";
    unit(princes ? "prince" : "hog-rider", "blue", 7, princes ? 20.5 : 21);
    unit(princes ? "dark-prince" : "hog-rider", "red", 11, princes ? 11.5 : 11);
    for (const [team, x, y] of [
      ["red", 7, 11],
      ["blue", 11, 21],
    ] as [Team, number, number][]) {
      for (const target of unit("cannon", team, x, y)) {
        target.active = false;
        target.hp = target.maxHp = 10000;
      }
    }
  } else if (scenario === "ground-deployment") {
    groupGuestPhase = 0;
    const selector = document.querySelector("#death-card") as HTMLSelectElement;
    if (!["guards", "goblins", "skeleton-army", "minions", "bats"].includes(selector.value)) selector.value = "guards";
  } else if (scenario === "group-formation") {
    groupGuestPhase = 0;
    const selector = document.querySelector("#death-card") as HTMLSelectElement;
    if (!Object.hasOwn(physicalGroups.cards, selector.value)) selector.value = "archers";
  } else if (scenario === "army-formation") {
    armyGuestPhase = 0;
    (document.querySelector("#death-card") as HTMLSelectElement).value = "skeleton-army";
  } else if (scenario === "deployment") {
    // Spawn through the normal engine after setBattle, so lifecycle events
    // are fresh rather than treated as history by the renderer.
  } else if (scenario === "freeze") {
    for (const [team, y] of [
      ["red", 12],
      ["blue", 20],
    ] as [Team, number][]) {
      for (const entity of unit("knight", team, 9, y)) entity.active = false;
      for (const entity of unit("tesla", team, 11.2, y)) entity.active = false;
    }
  } else if (scenario === "poison" || scenario === "rage") {
    for (const [team, y] of [
      ["red", 12],
      ["blue", 20],
    ] as [Team, number][]) {
      for (const entity of unit("knight", team, 9, y)) entity.active = false;
      for (const entity of unit("tesla", team, 11.2, y)) {
        entity.active = false;
        entity.lifetime = undefined;
        if (entity.burrow) {
          entity.burrow.phase = "exposed";
          entity.burrow.exposure = 1;
        }
      }
    }
  } else if (scenario === "sprite-cache") {
    const cards = ["knight", "goblins", "minions", "pekka", "musketeer", "mini-pekka", "giant", "valkyrie"] as const;
    for (const team of ["blue", "red"] as const)
      cards.forEach((card, index) => {
        const y = (team === "blue" ? 20 : 12) + (index >= 4 ? (team === "blue" ? 4 : -4) : 0);
        for (const entity of unit(card, team, 3 + (index % 4) * 4, y)) entity.active = false;
      });
  } else if (scenario === "animation-clock") {
    for (const team of ["blue", "red"] as const)
      for (const [index, mode] of ["normal", "rage", "slow", "both"].entries())
        for (const card of ["knight", "mega-minion"] as const) {
          const y = (team === "blue" ? 20 : 12) +
            (card === "mega-minion" ? (team === "blue" ? 2 : -2) : 0);
          for (const entity of unit(card, team, 3 + index * 4, y)) {
            entity.active = false;
            if (mode === "rage" || mode === "both") entity.rage = { remaining: 30 };
            if (mode === "slow" || mode === "both") entity.slow = { remaining: 30 };
            clockModes.set(entity.id, mode);
          }
        }
  } else if (scenario === "rage-troops") {
    for (const [team, y] of [
      ["blue", 20],
      ["red", 12],
    ] as [Team, number][]) {
      for (const entity of unit("knight", team, 9, y)) entity.active = false;
      for (const entity of unit("witch", team, 11, y)) entity.active = false;
    }
  } else if (scenario === "ranged") {
    for (const [id, x, y] of [
      ["archers", 3, 23],
      ["spear-goblins", 7, 23],
      ["bomber", 11, 23],
      ["wizard", 15, 23],
    ] as [CardId, number, number][]) {
      unit(id, "blue", x, y);
      for (const e of unit("giant", "red", x, y - 4)) e.active = false;
    }
  } else if (scenario === "death") {
    const card = (document.querySelector("#death-card") as HTMLSelectElement)
      .value as CardId;
    for (const [team, y] of [
      ["red", 12],
      ["blue", 20],
    ] as [Team, number][])
      for (const x of card === "skeleton-army" ? [4, 14] : [9]) {
        victims.push({ team, x, y });
        for (const e of unit(card, team, x, y)) {
          e.active = false;
          e.hp = 1;
        }
      }
  } else if (scenario === "princess") {
    for (const e of battle.entities) if (!e.king) e.active = true;
    for (const [team, y] of [
      ["blue", 9],
      ["red", 23],
    ] as [Team, number][])
      for (const x of [5, 13])
        for (const e of unit("giant", team, x, y)) {
          e.active = false;
          e.hp = e.maxHp = 10000;
        }
  } else if (scenario === "tower-layout") {
    // Keep only the six actual Crown bodies for layout/rebuild checks.
  } else if (scenario === "king") {
    for (const [team, x, y] of [
      ["blue", 12, 7],
      ["red", 6, 25],
    ] as [Team, number, number][])
      for (const e of unit("knight", team, x, y)) {
        e.active = false;
        e.hp = e.maxHp = 10000;
      }
  } else if (scenario === "burrow") {
    unit("tesla", "blue", 6, 21);
    unit("tesla", "red", 12, 11);
    unit("cannon", "blue", 3, 22);
    unit("cannon", "red", 15, 10);
  } else if (scenario === "tesla") {
    unit("tesla", "blue", 6, 21);
    unit("minions", "red", 6, 17.6);
    unit("knight", "red", 13, 19);
    cast("zap", "blue", 13, 19);
  } else {
    unit("knight", "blue", 4, 21);
    unit("knight", "red", 4, 19.9);
    unit("prince", "blue", 14, 21);
    unit("valkyrie", "red", 14, 19.9);
  }
  arena.setBattle(battle, "roster");
}
document.querySelector("#guest-ruins")!.addEventListener("click", () => {
  if (sceneSelect.value === "ground-deployment") {
    const version = groupGuestPhase === 1 ? 35 : 36;
    const card = (document.querySelector("#death-card") as HTMLSelectElement).value as CardId;
    const host = new Battle({ replay: { ...battle.exportReplay(), version, actions: [], duration: 0 } });
    for (const body of host.entities) body.active = false;
    if (groupGuestPhase === 0) {
      host.players.red.elixir = 10; host.players.red.hand[0] = card;
      host.play("red", 0, 14, 14.2);
      for (const body of host.entities) if (body.kind === "troop") body.active = false;
    } else host.entities = [];
    applySnapshot(battle, snapshot(host), "red");
    groupGuestPhase++; arena.setBattle(battle, "roster");
    arena.showPlacement(card, { x: 4, y: 17.8 });
    return;
  }
  if (sceneSelect.value === "group-formation") {
    const version = groupGuestPhase === 0 ? 35 : 34;
    const card = (document.querySelector("#death-card") as HTMLSelectElement).value as CardId;
    const host = new Battle({ replay: { ...battle.exportReplay(), version, actions: [], duration: 0 } });
    for (const body of host.entities) body.active = false;
    if (groupGuestPhase === 0) {
      host.players.red.elixir = 10;
      host.players.red.hand[0] = card;
      host.play("red", 0, 14, 10);
      for (const body of host.entities) if (body.kind === "troop") body.active = false;
    } else host.entities = [];
    applySnapshot(battle, snapshot(host), "red");
    groupGuestPhase++;
    arena.setBattle(battle, "roster");
    arena.showPlacement(card, { x: 4, y: 22 });
    return;
  }
  if (sceneSelect.value === "army-formation") {
    const originalVersion = Number(new URL(location.href).searchParams.get("rules") ?? 34);
    const version = armyGuestPhase === 0 ? originalVersion : originalVersion === 34 ? 33 : 34;
    const host = new Battle({ replay: { ...battle.exportReplay(), version: version as 33 | 34, actions: [], duration: 0 } });
    for (const body of host.entities) body.active = false;
    if (armyGuestPhase === 0) {
      host.players.red.elixir = 10;
      host.players.red.hand[0] = "skeleton-army";
      host.play("red", 0, 9, 10);
      for (const body of host.entities) if (body.kind === "troop") body.active = false;
    } else host.entities = [];
    applySnapshot(battle, snapshot(host), "red");
    armyGuestPhase++;
    arena.setBattle(battle, "roster");
    arena.showPlacement("skeleton-army", { x: 9, y: 22 });
    return;
  }
  const version = guestLayoutToggle ? battle.rulesVersion : battle.rulesVersion === 31 ? 30 : 31;
  guestLayoutToggle = !guestLayoutToggle;
  const host = new Battle({ replay: { ...battle.exportReplay(), version, actions: [], duration: 0 } });
  host.entities = [];
  host.winner = "draw";
  applySnapshot(battle, snapshot(host), "red");
});
document.querySelector("#scenario")!.addEventListener("change", setup);
document.querySelector("#break-shield")!.addEventListener("click", () =>
  cast("fireball", "red",
    (document.querySelector("#scenario") as HTMLSelectElement).value === "guards" ? 9 : 4,
    21));
document.querySelector("#death-card")!.addEventListener("change", setup);
document.querySelector("#attack-card")!.addEventListener("change", setup);
document.querySelector("#minimum-target")!.addEventListener("change", setup);
document.querySelector("#defeat")!.addEventListener("click", () => {
  for (const v of victims)
    cast("zap", v.team === "red" ? "blue" : "red", v.x, v.y);
});
const previewEvolved = new URL(location.href).searchParams.get("form") === "evo";
document.querySelector("#preview-formation")!.addEventListener("click", () => {
  const card = (document.querySelector("#death-card") as HTMLSelectElement).value as CardId;
  arena.showPlacement(card, sceneSelect.value === "ground-deployment" ? { x: 4, y: 17.8 } : { x: 9, y: 22 },
    true, "", false, null, previewEvolved);
});
document.querySelector("#preview-invalid")!.addEventListener("click", () => {
  const card = (document.querySelector("#death-card") as HTMLSelectElement).value as CardId;
  arena.showPlacement(card, { x: 9, y: 22 }, false, "Not enough elixir", false, null, previewEvolved);
});
document.querySelector("#open-deployment")!.addEventListener("click", () => {
  for (const body of battle.entities) if (body.kind === "tower" && !body.king && body.team === "red" && body.x < 9) body.hp = 0;
  arena.setBattle(battle, "roster");
  const card = (document.querySelector("#death-card") as HTMLSelectElement).value as CardId;
  arena.showPlacement(card, { x: 4, y: 17.8 });
});
document.querySelector("#preview-hide")!.addEventListener("click", () => arena.showPlacement(null, null));
document.querySelector("#spawn")!.addEventListener("click", () => {
  arena.showPlacement(null, null);
  const card = (document.querySelector("#death-card") as HTMLSelectElement)
    .value as CardId;
  cast(card, "blue", sceneSelect.value === "ground-deployment" ? 4 : 9, sceneSelect.value === "ground-deployment" ? 17.8 : 22);
  cast(card, "red", sceneSelect.value === "ground-deployment" ? 4 : 9, sceneSelect.value === "ground-deployment" ? 14.2 : 10);
  for (const e of battle.entities) if (e.kind !== "tower") e.active = false;
});
document.querySelector("#freeze-cast")!.addEventListener("click", () => {
  cast("freeze", "blue", 9, 12);
  cast("freeze", "red", 9, 20);
});
document.querySelector("#rage-cast")!.addEventListener("click", () => {
  cast("rage", "blue", 9, 20);
  cast("rage", "red", 9, 12);
});
document.querySelector("#rage-towers")!.addEventListener("click", () => {
  for (const tower of battle.entities.filter(
    (e) => e.kind === "tower" && !e.king && e.lane === "left",
  ))
    cast("rage", tower.team, tower.x, tower.y);
});
document.querySelector("#poison-cast")!.addEventListener("click", () => {
  cast("poison", "blue", 9, 12);
  cast("poison", "red", 9, 20);
});
document.querySelector("#tornado-cast")!.addEventListener("click", () => {
  cast("tornado", "blue", 9, 14);
});
document.querySelector("#poison-towers")!.addEventListener("click", () => {
  for (const tower of battle.entities.filter(
    (entity) =>
      entity.kind === "tower" && !entity.king && entity.lane === "left",
  ))
    cast("poison", tower.team === "blue" ? "red" : "blue", tower.x, tower.y);
});
document.querySelector("#freeze-towers")!.addEventListener("click", () => {
  for (const tower of battle.entities.filter(
    (entity) =>
      entity.kind === "tower" && !entity.king && entity.lane === "left",
  ))
    cast("freeze", tower.team === "blue" ? "red" : "blue", tower.x, tower.y);
});
document.querySelector("#reset")!.addEventListener("click", setup);
document.querySelector("#electro-mode")!.addEventListener("change", setup);
document.querySelector("#warm-sprite-cache")!.addEventListener("click", () => {
  const library = (arena as any).sprites;
  for (const id of [
    "inferno-dragon",
    "electro-wizard",
    "sparky",
    "ice-wizard",
    "golem",
    "executioner",
    "battle-ram",
    "princess",
    "night-witch",
    "ice-golem",
    "royal-giant",
    "wizard",
    "golemite",
    "miner",
    "ice-spirit",
  ]) {
    const asset = library.assets.get(id);
    if (asset) for (let frame = 0; frame < asset.data.frames.length; frame++) spriteGeometry(asset, frame);
  }
});
document.querySelector("#preload-in")!.addEventListener("click", () => {
  for (const actor of battle.entities.filter(e=>e.card === "sparky" && clockModes.has(e.id))) {
    const target = unit("knight", actor.team === "blue" ? "red" : "blue", actor.x, actor.y + (actor.team === "blue" ? -3 : 3))[0];
    Object.assign(target, { active: false, speed: 0, damage: 0, hp: 1e6, maxHp: 1e6 });
    attackClockTargets.set(actor.id, target.id);
  }
});
document.querySelector("#clock-clear")!.addEventListener("click", () => {
  for (const entity of battle.entities) {
    entity.rage = undefined;
    entity.slow = undefined;
  }
});
document.querySelector("#clock-freeze")!.addEventListener("click", () => {
  for (const team of ["blue", "red"] as const)
    for (const x of [3, 7, 11, 15])
      cast("freeze", team === "blue" ? "red" : "blue", x, team === "blue" ? 21 : 11);
});
document.querySelector("#lose-target")!.addEventListener("click", () => {
  for (const [id, targetId] of attackClockTargets) {
    const actor = battle.entities.find(e=>e.id === id)!;
    const target = battle.entities.find(e=>e.id === targetId);
    if (!target || target.hp <= 0) continue;
    lostPoints.set(id, { x: target.x, y: target.y });
    (battle as any).hurt(target, target.hp);
    const witness = unit("knight", actor.team === "blue" ? "red" : "blue", actor.x, actor.y)[0];
    Object.assign(witness, { active: false, hp: 1e6, maxHp: 1e6, speed: 0 });
    witness.y = actor.y + (actor.team === "blue" ? -1 : 1) * (attackReach(actor, witness) + 0.3);
    lostWitnesses.set(id, witness.id);
  }
});
document.querySelector("#range-out")!.addEventListener("click", () => {
  if (sceneSelect.value === "pending-range") {
    const offset = Number(new URL(location.href).searchParams.get("offset") ?? "0.5");
    for (const [id, targetId] of attackClockTargets) {
      const actor = battle.entities.find(e=>e.id === id)!;
      const target = battle.entities.find(e=>e.id === targetId)!;
      target.x = actor.x;
      target.y = actor.y + (actor.team === "blue" ? -1 : 1) * (attackReach(actor, target) + offset);
      if (actor.card === "sparky") {
        const defender = unit("knight", actor.team === "blue" ? "red" : "blue", actor.x + 1, actor.y + (actor.team === "blue" ? -2 : 2))[0];
        defender.active = false;
      }
    }
    return;
  }
  if (sceneSelect.value === "barrel-formation") {
    for (const body of battle.entities.filter((body) => barrelSpawnIds.includes(body.id)))
      Object.assign(body, { active: true, deploy: 0, cooldown: 0, speed: 0 });
    return;
  }
  if (sceneSelect.value === "distant-targets") {
    for (const actor of battle.entities.filter((body) => primaryScoreTargets.has(body.id))) {
      const ids = primaryScoreTargets.get(actor.id)!.candidates;
      if (distantStage === 0) battle.entities.find((body) => body.id === ids[1])!.hp = 0;
      else Object.assign(battle.entities.find((body) => body.id === ids[0])!, {
        x: actor.x, y: actor.y + (actor.team === "red" ? 1.5 : -1.5),
      });
    }
    distantStage++;
    return;
  }
  if (sceneSelect.value === "primary-geometry") {
    for (const actor of battle.entities.filter((body) => primaryScoreTargets.has(body.id))) {
      const target = battle.entities.find((body) => body.id === actor.target);
      if (target) Object.assign(target, { x: actor.x, y: actor.y + (actor.team === "red" ? 1 : -1) });
    }
    return;
  }
  for (const attacker of battle.entities.filter((entity) => clockModes.has(entity.id))) {
    const target = battle.entities.find((entity) => entity.id === (sightTargets.get(attacker.id) ?? attacker.target));
    if (target) target.y = attacker.y + (attacker.team === "blue" ? -1 : 1) *
      ((sightTargets.has(attacker.id) ? acquisitionSight(attacker) + target.radius : attackReach(attacker, target)) + 0.01);
  }
});
document.querySelector("#wake")!.addEventListener("click", () => {
  for (const king of battle.entities.filter((e) => e.king))
    cast("zap", king.team === "blue" ? "red" : "blue", king.x, king.y);
});
document.querySelector("#princess")!.addEventListener("click", () => {
  for (const tower of battle.entities.filter(
    (e) => e.kind === "tower" && !e.king && e.lane === "left",
  )) {
    tower.hp = 1;
    cast("zap", tower.team === "blue" ? "red" : "blue", tower.x, tower.y);
  }
});
document.querySelector("#destroy-king")!.addEventListener("click", () => {
  const king = battle.entities.find((e) => e.king && e.team === "red");
  if (king) {
    king.hp = 1;
    cast("zap", "blue", king.x, king.y);
  }
});
document.querySelector("#destroy-both-kings")!.addEventListener("click", () => {
  for (const king of battle.entities.filter((e) => e.king)) {
    king.hp = 1;
    cast("zap", king.team === "blue" ? "red" : "blue", king.x, king.y);
  }
});
document
  .querySelector("#rebuild")!
  .addEventListener("click", () => arena.setBattle(battle, "roster"));
document.querySelector("#attackers")!.addEventListener("click", () => {
  const attackers = battle.entities.filter(
    (e) => e.kind === "troop" && e.hp > 0,
  );
  if (attackers.length) for (const e of attackers) e.hp = 0;
  else
    for (const [team, x, y] of [
      ["red", 6, 18.5],
      ["blue", 12, 13.5],
    ] as [Team, number, number][]) {
      for (const e of unit("knight", team, x, y)) {
        e.active = false;
        e.hp = e.maxHp = 10000;
      }
    }
});
function advance(ticks: number) {
  for (let i = 0; i < ticks; i++) {
    if (battle.winner) extraVisualTime += STEP;
    else {
      if (sceneSelect.value.startsWith("ai-health-") && battle.tick === 72)
        battle.play("red", 0, 9, 4.5);
      if (sceneSelect.value.startsWith("ai-approach-") && battle.tick === 73) {
        const balloon = sceneSelect.value.endsWith("balloon");
        const arrows = sceneSelect.value === "ai-approach-arrows-hog";
        cast("rage", "blue", 3.5, balloon ? 20 : arrows ? 11 : 15);
        if (arrows) cast("arrows", "red", 3.5, 15);
        if (sceneSelect.value === "ai-approach-crown-hog") {
          const target = battle.entities.find(e => e.team === "red" && !e.king && e.lane === "left")!;
          const hog = battle.entities.find(e => e.card === "hog-rider")!;
          Object.assign(target, {
            active: true, target: hog.id, cooldown: 1,
            pendingAttack: { target: hog.id, remaining: STEP, damage: target.damage },
          });
        }
        battle.players.red.hand = [balloon ? "rocket" : "fireball", "three-musketeers", "three-musketeers", "three-musketeers"];
        battle.players.red.queue = ["three-musketeers", "three-musketeers", "three-musketeers", "three-musketeers"];
        battle.players.red.elixir = balloon ? 6 : 4;
      }
      if (sceneSelect.value.startsWith("ai-pulled-aim-") && battle.tick === 73) {
        cast("tornado", "red", 10, 20);
        const card = sceneSelect.value.includes("-log") ? "log" : sceneSelect.value.endsWith("rocket") ? "rocket" : "fireball";
        const rest: CardId = sceneSelect.value.includes("doomed") ? "three-musketeers" : "pekka";
        battle.players.red.hand = [card, rest, rest, rest];
        battle.players.red.queue = [rest, rest, rest, rest];
        battle.players.red.elixir = card === "rocket" ? 6 : 4;
        if (card === "log") {
          const mirror = sceneSelect.value.endsWith("mirror");
          battle.players.red.hand[0] = mirror ? "mirror" : "log";
          battle.players.red.lastPlayed = mirror ? "log" : "tornado";
          battle.players.red.elixir = mirror ? 3 : 2;
          if (sceneSelect.value.endsWith("short"))
            Object.assign(battle.areas.at(-1)!, { duration: 0.1, remaining: 0.1 });
        }
      }
      if (sceneSelect.value === "ai-pulled-log-legal" && battle.tick === 73)
        battle.play("red", battle.players.red.hand.indexOf("tornado"), 13.5, 20);
      if (sceneSelect.value.startsWith("ai-pulled-reserve-") && battle.tick === 73) {
        cast("tornado", "red", sceneSelect.value.endsWith("in") ? 5 : 10, 20);
        cast("fireball", "red", 5, 20);
        battle.players.red.hand = ["zap", "pekka", "pekka", "pekka"];
        battle.players.red.queue = ["pekka", "pekka", "pekka", "pekka"];
        battle.players.red.elixir = 2;
      }
      if (sceneSelect.value.startsWith("ai-tornado-lightning-") && battle.tick === 46) {
        const king = battle.entities.find((e) => e.team === "blue" && e.king)!;
        cast("lightning", "red", king.x, king.y);
        battle.players.red.hand = ["tornado", "pekka", "pekka", "pekka"];
      }
      if (sceneSelect.value.startsWith("ai-lightning-pull-") && (battle.tick === 46 || battle.tick === 73)) {
        const king = battle.entities.find((e) => e.team === "red" && e.king)!;
        const lightning = battle.tick === 46;
        cast(lightning ? "lightning" : "tornado", "blue", lightning || sceneSelect.value.endsWith("in") ? king.x : 17, king.y);
      }
      if (sceneSelect.value.startsWith("ai-lightning-windup-") &&
          battle.tick === (sceneSelect.value.endsWith("late") ? 70 : 60))
        battle.play("red", 0, 9, 4.5);
      if (sceneSelect.value.startsWith("ai-lightning-defense-") && battle.tick === 46) {
        const king = battle.entities.find((e) => e.team === "red" && e.king)!;
        cast("lightning", "blue", king.x, king.y);
      }
      const muzzleBefore = sceneSelect.value === "projectile-muzzle" ? [...attackClockTargets].map(([id,victim])=>{
        const actor = battle.entities.find(e=>e.id === id)!, target = battle.entities.find(e=>e.id === victim)!;
        return { id, actor: { x: actor.x, y: actor.y, z: entityVisualHeight(actor, battle.rulesVersion) }, goal: { x: target.x, y: target.y } };
      }) : [];
      battle.step();
      for (const before of muzzleBefore) {
        const shots = battle.projectiles.filter(p=>p.source === before.id);
        if (shots.length && !muzzleReleases.has(before.id)) muzzleReleases.set(before.id, { ...before, tick: battle.tick,
          shots: shots.map(p=>({ id: p.id, x:p.x, y:p.y, tx:p.tx, ty:p.ty, fromHeight:p.fromHeight, duration:p.duration, damage:p.damage, decorative:!!p.decorative })) });
      }
      if (sceneSelect.value === "pending-range" || sceneSelect.value === "attack-clock" || sceneSelect.value === "sparky-preload")
        for (const id of attackClockTargets.keys())
          if (!attackClockReleases.has(id) && battle.projectiles.some((shot) => shot.source === id))
            attackClockReleases.set(id, battle.tick);
    }
  }
}
document.querySelector("#step")!.addEventListener("click", () => advance(3));
document.querySelector("#tick")!.addEventListener("click", () => advance(1));
document.querySelector("#second")!.addEventListener("click", () => advance(30));
document.querySelector("#five")!.addEventListener("click", () => advance(150));
document.querySelector("#kill-tombstone")!.addEventListener("click", () => {
  const stone = battle.entities.find((e) => e.team === "blue" && e.card === "tombstone" && e.hp > 0);
  if (!stone) return;
  (battle as unknown as { hurt: (entity: Entity, amount: number) => void })
    .hurt(stone, stone.hp);
});
document.querySelector("#kill-night-witch")!.addEventListener("click", () => {
  const witch = battle.entities.find((e) => e.team === "blue" && e.card === "night-witch" && e.hp > 0);
  if (!witch) return;
  witch.hp = 1;
  cast("fireball", "red", witch.x, witch.y);
});
document.querySelector("#kill-golem")!.addEventListener("click", () => {
  const golem = battle.entities.find((e) => e.team === "blue" && e.card === "golem" && e.hp > 0);
  if (!golem) return;
  golem.hp = 1;
  cast("fireball", "red", golem.x, golem.y);
});
document.querySelector("#kill-ice-golem")!.addEventListener("click", () => {
  const golem = battle.entities.find((e) => e.team === "blue" && e.card === "ice-golem" && e.hp > 0);
  if (!golem) return;
  golem.hp = 1;
  (battle as unknown as { hurt: (entity: typeof golem, amount: number) => void })
    .hurt(golem, 1);
});
document.querySelector("#kill-giant-skeleton")!.addEventListener("click", () => {
  const skeleton = battle.entities.find((e) => e.team === "blue" && e.card === sceneSelect.value && e.hp > 0);
  if (!skeleton) return;
  skeleton.hp = 1;
  (battle as unknown as { hurt: (entity: typeof skeleton, amount: number) => void })
    .hurt(skeleton, 1);
});
document.querySelector("#kill-lava-hound")!.addEventListener("click", () => {
  const hound = battle.entities.find((e) => e.team === "blue" && e.card === "lava-hound" && e.hp > 0);
  if (!hound) return;
  hound.hp = 1;
  cast("fireball", "red", hound.x, hound.y);
});
document.querySelector("#play")!.addEventListener("click", () => {
  playing = !playing;
  document.querySelector("#play")!.textContent = playing ? "Pause" : "Play";
});
setup();
function render(now: number) {
  const delta = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (playing) {
    elapsed += delta;
    while (elapsed >= STEP) {
      advance(1);
      elapsed -= STEP;
    }
  }
  arena.render(
    Math.max(0, battle.time - renderedTime) + extraVisualTime,
    battle.time,
  );
  extraVisualTime = 0;
  renderedTime = battle.time;
  document.querySelector("#status")!.textContent =
    `${battle.time.toFixed(1)}s · ${battle.projectiles.length} shots · ${arena.loadedEffects} effects · ${arena.loadedBuildings} buildings loaded · ${arena.nativeTowerPrincesses} native Princesses · ${arena.nativePrincessTowers} layered towers`;
  document.querySelector("#buildings")!.textContent = battle.entities
    .filter((e) => e.burrow)
    .map(
      (e) =>
        `${e.team}: ${e.burrow!.phase} ${Math.round(e.burrow!.exposure * 100)}%`,
    )
    .join(" · ");
  document.querySelector("#particles")!.textContent =
    `${arena.particleCount} particles`;
  document.querySelector("#kings")!.textContent = battle.entities
    .filter((e) => e.king)
    .map(
      (e) =>
        `${e.team}: ${!e.active ? "asleep" : e.activation ? `waking ${e.activation.toFixed(1)}s` : "active"}`,
    )
    .join(" · ");
  document.querySelector("#king-hits")!.textContent =
    `${battle.events.filter((e) => e.type === "hit" && e.card === undefined).length} tower hits`;
  const destruction = arena.destructionState;
  if (sceneSelect.value === "tower-layout")
    (document.querySelector("#destruction") as HTMLElement).dataset.towerLayout = JSON.stringify({
      version: battle.rulesVersion, policy: !!battle.nativeTowerLayout, tick: battle.tick,
      crowns: battle.entities.filter((body) => body.card === "tower").map((body) => {
        const visual = (arena as any).units.get(body.id);
        return { id: body.id, team: body.team, king: body.king, lane: body.lane,
          x: body.x, y: body.y, hp: body.hp, native: !!visual?.building,
          worldX: visual?.object.position.x, worldZ: visual?.object.position.z };
      }),
      ruins: [...(arena as any).rubble.entries()].map(([key, mesh]: [string, any]) => ({ key, x: mesh.position.x + 9, y: mesh.position.z + 16 })),
      clips: destruction.clips,
      deaths: battle.events.filter((event) => event.type === "death" && event.card === "tower").map(({ team, x, y }) => ({ team, x, y })),
    });
  if (sceneSelect.value === "sprite-cache") {
    const visuals = [...(arena as any).units.values()] as any[];
    const geometry = new Set<any>();
    for (const visual of visuals)
      for (const sprite of [visual.sprite, visual.archer]) {
        if (!sprite) continue;
        geometry.add(sprite.mesh.geometry);
        const initial = Object.values(sprite.asset.data.clips)[0] as { frames: number[] };
        const first = sprite.asset.geometry.get(initial.frames[0]);
        if (first) geometry.add(first);
      }
    (document.querySelector("#destruction") as HTMLElement).dataset.spriteCache = JSON.stringify({
      ...arena.spriteGeometryCache,
      loaded: arena.loadedAnimations,
      ready: !(arena as any).loadingAssets,
      sceneBytes: [...geometry].reduce((sum, entry) => sum + (entry.userData.spriteFrameBytes ?? 0), 0),
      tick: battle.tick, actions: battle.actions.length,
      bodies: battle.entities.map((entity) => ({ id: entity.id, card: entity.card, x: entity.x, y: entity.y, hp: entity.hp })),
    });
  }
  if (sceneSelect.value === "animation-clock")
    (document.querySelector("#destruction") as HTMLElement).dataset.animationClock = JSON.stringify({
      time: battle.time,
      bodies: battle.entities.filter((entity) => clockModes.has(entity.id)).map((entity) => {
        const visual = (arena as any).units.get(entity.id);
        return { id: entity.id, card: entity.card, team: entity.team,
          mode: clockModes.get(entity.id), age: entity.age, stun: entity.stun,
          clock: entity.animationTime, frame: visual?.sprite?.lastFrame,
          height: visual?.object.position.y,
          native: !!visual?.sprite,
        };
      }),
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.state =
    JSON.stringify(destruction);
  (document.querySelector("#destruction") as HTMLElement).dataset.impactSprites =
    JSON.stringify(arena.impactSpriteState);
  (document.querySelector("#destruction") as HTMLElement).dataset.infernoBeams =
    JSON.stringify(arena.infernoBeamState);
  (document.querySelector("#destruction") as HTMLElement).dataset.infernoClock =
    JSON.stringify({ version: battle.rulesVersion, time: battle.time,
      bodies: battle.entities.filter((entity) => clockModes.has(entity.id) && entity.card.startsWith("inferno-"))
        .map((entity) => ({ id: entity.id, card: entity.card, team: entity.team,
          mode: clockModes.get(entity.id), lock: entity.inferno })) });
  if (sceneSelect.value === "barrel-formation")
    (document.querySelector("#destruction") as HTMLElement).dataset.barrelFormation = JSON.stringify({
      version: battle.rulesVersion, tick: battle.tick,
      children: battle.entities.filter((body) => barrelSpawnIds.includes(body.id)).map((body) => {
        const visual = (arena as any).units.get(body.id);
        return { id: body.id, team: body.team, x: body.x, y: body.y, hp: body.hp,
          lane: body.nativeLane, bias: body.targetScoreBias, deploy: body.deploy,
          native: !!visual?.sprite, worldX: visual?.object.position.x, worldZ: visual?.object.position.z };
      }),
      target: (() => {
        const team = battle.entities.find((body) => barrelSpawnIds.includes(body.id))?.team;
        const target = battle.entities.find((body) => body.team !== team && body.lane === "left")!;
        return { id: target.id, hp: target.hp, x: target.x, y: target.y };
      })(),
    });
  if (sceneSelect.value === "distant-targets")
    (document.querySelector("#destruction") as HTMLElement).dataset.distantTargets = JSON.stringify({
      version: battle.rulesVersion, tick: battle.tick, stage: distantStage,
      bodies: battle.entities.filter((body) => primaryScoreTargets.has(body.id)).map((body) => ({
        id: body.id, team: body.team, target: body.target, lane: body.nativeLane,
        policy: !!body.nativeDistantTargets, native: !!(arena as any).units.get(body.id)?.sprite,
        candidates: primaryScoreTargets.get(body.id)!.candidates.map((id) => {
          const victim = battle.entities.find((entry) => entry.id === id);
          return { id, hp: victim?.hp ?? 0, native: !!(arena as any).units.get(id)?.building };
        }),
      })),
    });
  if (["primary-score", "primary-geometry"].includes(sceneSelect.value))
    (document.querySelector("#destruction") as HTMLElement).dataset.primaryScore =
      JSON.stringify({ version: battle.rulesVersion, tick: battle.tick, time: battle.time,
        bodies: battle.entities.filter((entity) => primaryScoreTargets.has(entity.id)).map((entity) => {
          const control = primaryScoreTargets.get(entity.id)!;
          const visual = (arena as any).units.get(entity.id);
          return { id: entity.id, team: entity.team, mode: control.mode, target: entity.target,
            policy: sceneSelect.value === "primary-geometry" ? !!entity.nativePrimaryGeometry : !!entity.nativePrimaryScore, native: !!(visual?.sprite || visual?.building),
            candidates: control.candidates.map((id) => {
              const victim = battle.entities.find((body) => body.id === id)!;
              return { id, hp: victim.hp, bias: victim.targetScoreBias };
            }) };
        }) });
  if (sceneSelect.value === "projectile-muzzle")
    (document.querySelector("#destruction") as HTMLElement).dataset.muzzle = JSON.stringify({
      version: battle.rulesVersion, tick: battle.tick, time: battle.time,
      bodies: [...attackClockTargets].map(([id,victimId])=>{
        const actor=battle.entities.find(e=>e.id === id)!, victim=battle.entities.find(e=>e.id === victimId)!;
        const visual=(arena as any).units.get(id);
        return { id, card: actor.king ? "king-tower" : actor.card, team:actor.team, policy:!!actor.nativeProjectileMuzzle, volley:!!actor.nativeProjectileVolley, rangePolicy:!!actor.nativeProjectileRange, stepPolicy:!!actor.nativeProjectileStep,
          native:!!(visual?.sprite || visual?.building), release:muzzleReleases.get(id), victimHp:victim.hp,
          shots:battle.projectiles.filter(p=>p.source === id).map(p=>({ id:p.id,x:p.x,y:p.y,flight:p.flight,elapsed:p.elapsed,remaining:p.remaining,duration:p.duration,height:arena.projectileState.find(v=>v.id === p.id)?.position[1],native:arena.projectileState.some(v=>v.id === p.id && v.sprites.length>0) })) };
      }),
    });
  if (sceneSelect.value === "target-loss")
    (document.querySelector("#destruction") as HTMLElement).dataset.targetLoss = JSON.stringify({
      version: battle.rulesVersion, tick: battle.tick, time: battle.time,
      bodies: [...attackClockTargets].map(([id, victimId]) => {
        const actor = battle.entities.find(e=>e.id === id)!;
        const victim = battle.entities.find(e=>e.id === victimId);
        const witness = battle.entities.find(e=>e.id === lostWitnesses.get(id));
        const visual = (arena as any).units.get(id);
        const shots = battle.projectiles.filter(p=>p.source === id);
        return { id, card: actor.card, team: actor.team, mode: actor.nativeLostAttack,
          remaining: actor.pendingAttack?.remaining, retained: actor.pendingAttack?.lastPoint,
          lostPoint: lostPoints.get(id), victimAlive: !!victim && victim.hp > 0,
          witnessHp: witness?.hp, witnessMaxHp: witness?.maxHp,
          native: !!(visual?.sprite || visual?.building),
          launches: battle.audioEvents.filter(e=>e.actor === id && e.phase === "launch").length,
          hits: battle.events.filter(e=>e.card === actor.card && e.team === actor.team && e.type === "hit").length,
          shots: shots.map(p=>({id:p.id,tx:p.tx,ty:p.ty,target:p.target,homing:p.homing,
            native: arena.projectileState.some(v=>v.id === p.id && v.sprites.length > 0) })),
        };
      }),
    });
  if (sceneSelect.value === "pending-range")
    (document.querySelector("#destruction") as HTMLElement).dataset.pendingRange = JSON.stringify({
      version: battle.rulesVersion, tick: battle.tick, time: battle.time,
      bodies: [...attackClockTargets].map(([id, targetId]) => {
        const actor = battle.entities.find(e=>e.id === id)!;
        const target = battle.entities.find(e=>e.id === targetId)!;
        const visual = (arena as any).units.get(id);
        return { id, card: actor.card, team: actor.team, policy: !!actor.nativePendingRange,
          remaining: actor.pendingAttack?.remaining, target: actor.pendingAttack?.target, aim: actor.target, victim: targetId,
          gap: Math.hypot(actor.x-target.x, actor.y-target.y), reach: attackReach(actor, target),
          hp: target.hp, releaseTick: attackClockReleases.get(id), native: !!(visual?.sprite || visual?.building) };
      }),
      visuals: arena.projectileState,
    });
  if (sceneSelect.value === "sparky-preload")
    (document.querySelector("#destruction") as HTMLElement).dataset.preload = JSON.stringify({
      version: battle.rulesVersion, tick: battle.tick, time: battle.time,
      bodies: battle.entities.filter(e=>e.card === "sparky" && clockModes.has(e.id)).map(entity=>({
        id: entity.id, team: entity.team, mode: clockModes.get(entity.id),
        charge: entity.sparkyCharge, cooldown: entity.cooldown, policy: !!entity.nativeSparkyPreload,
        releaseTick: attackClockReleases.get(entity.id), native: !!(arena as any).units.get(entity.id)?.sprite,
        targetHp: battle.entities.find(e=>e.id === attackClockTargets.get(entity.id))?.hp,
        cues: battle.audioEvents.filter(e=>e.actor === entity.id && e.profile === "sparky" && e.phase.startsWith("load-")).map(e=>e.phase),
      })),
      visuals: arena.projectileState.filter(shot=>shot.sprites.some(sprite=>sprite.name === "zapMachine_projectile")),
    });
  if (sceneSelect.value === "attack-clock")
    (document.querySelector("#destruction") as HTMLElement).dataset.attackClock =
      JSON.stringify({ version: battle.rulesVersion, tick: battle.tick, time: battle.time,
        bodies: battle.entities.filter((entity) => attackClockTargets.has(entity.id)).map((entity) => {
          const target = battle.entities.find((entry) => entry.id === attackClockTargets.get(entity.id))!;
          return { id: entity.id, team: entity.team, mode: clockModes.get(entity.id),
            policy: !!entity.nativeAttackClock, remaining: entity.pendingAttack?.remaining,
            cooldown: entity.cooldown, releaseTick: attackClockReleases.get(entity.id),
            targetHp: target.hp, damage: entity.damage,
            native: !!(arena as any).units.get(entity.id)?.building };
        }) });
  if (sceneSelect.value === "attack-range")
    (document.querySelector("#destruction") as HTMLElement).dataset.attackRange =
      JSON.stringify({ version: battle.rulesVersion, time: battle.time,
        bodies: battle.entities.filter((entity) => clockModes.has(entity.id)).map((entity) => {
          const target = battle.entities.find((entry) => entry.id === entity.target);
          const visual = (arena as any).units.get(entity.id);
          return { id: entity.id, card: entity.card, team: entity.team,
            reach: target ? attackReach(entity, target) : null,
            gap: target ? Math.hypot(entity.x - target.x, entity.y - target.y) : null,
            targetHp: target?.hp,
            lock: entity.inferno, pending: entity.pendingAttack,
            native: !!(visual?.sprite || visual?.building),
            hits: battle.events.filter((event) => event.type === "hit" && event.team === entity.team && event.card === entity.card).length,
          };
        }) });
  if (sceneSelect.value === "sight-range")
    (document.querySelector("#destruction") as HTMLElement).dataset.sightRange =
      JSON.stringify({ version: battle.rulesVersion, time: battle.time,
        bodies: battle.entities.filter((entity) => sightTargets.has(entity.id)).map((entity) => {
          const target = battle.entities.find((entry) => entry.id === sightTargets.get(entity.id))!;
          const visual = (arena as any).units.get(entity.id);
          return { id: entity.id, card: entity.card, team: entity.team,
            sight: acquisitionSight(entity) + target.radius,
            gap: Math.hypot(entity.x - target.x, entity.y - target.y),
            noticed: entity.target === target.id, targetHp: target.hp,
            lock: entity.inferno, pending: entity.pendingAttack,
            native: !!(visual?.sprite || visual?.building),
          };
        }) });
  if (sceneSelect.value === "electro-bolts")
    (document.querySelector("#destruction") as HTMLElement).dataset.electroBolts =
      JSON.stringify({ version: battle.rulesVersion, time: battle.time,
        mode: (document.querySelector("#electro-mode") as HTMLSelectElement).value,
        beams: arena.impactSpriteState.filter((sprite) => sprite.name === "electro_wiz_beam").length,
        bodies: battle.entities.filter((entity) => electroTargets.has(entity.id)).map((entity) => {
          const targets = electroTargets.get(entity.id)!;
          const primary = battle.entities.find((body) => body.id === targets.primary)!;
          const other = battle.entities.find((body) => body.id === targets.other);
          return { id: entity.id, team: entity.team, damage: entity.damage, policy: !!entity.nativeExtraTargets,
            primaryHp: primary.hp, otherHp: other?.hp,
            hits: battle.events.filter((event) => event.type === "hit" && event.card === "electro-wizard" && event.team === entity.team).length,
            native: !!(arena as any).units.get(entity.id)?.sprite };
        }) });
  if (sceneSelect.value === "minimum-range")
    (document.querySelector("#destruction") as HTMLElement).dataset.minimumRange =
      JSON.stringify({ version: battle.rulesVersion, time: battle.time,
        mode: (document.querySelector("#minimum-target") as HTMLSelectElement).value,
        bodies: battle.entities.filter((entity) => minimumTargets.has(entity.id)).map((entity) => {
          const target = battle.entities.find((entry) => entry.id === minimumTargets.get(entity.id))!;
          const visual = (arena as any).units.get(entity.id);
          return { id: entity.id, team: entity.team, targetCard: target.card, targetRadius: target.radius,
            minimum: minimumAttackDistance(entity, target, mortarRules.minimumRange),
            gap: Math.hypot(entity.x - target.x, entity.y - target.y),
            targetHp: target.hp, pending: entity.pendingAttack,
            native: !!visual?.building,
            shots: battle.projectiles.filter((shot) => shot.source === entity.id).length,
          };
        }) });
  const collector = battle.entities.find((entity) => entity.card === "elixir-collector");
  (document.querySelector("#destruction") as HTMLElement).dataset.collector =
    JSON.stringify({
      elixir: battle.players.blue.elixir,
      frame: collector ? (arena as any).units.get(collector.id)?.building?.frame : null,
      timer: collector?.spawnTimer ?? null,
      collections: battle.audioEvents.filter((event) => event.phase === "collect").length,
    });
  const hut = battle.entities.find((entity) => entity.card === "goblin-hut");
  (document.querySelector("#destruction") as HTMLElement).dataset.goblinHut =
    JSON.stringify({
      frame: hut ? (arena as any).units.get(hut.id)?.building?.frame : null,
      timer: hut?.spawnTimer ?? null,
      spears: battle.entities.filter((entity) =>
        entity.card === "spear-goblins" && entity.team === "blue" && entity.hp > 0
      ).length,
    });
  const stone = battle.entities.find((entity) => entity.card === "tombstone" && entity.hp > 0);
  (document.querySelector("#destruction") as HTMLElement).dataset.tombstone =
    JSON.stringify({
      frame: stone ? (arena as any).units.get(stone.id)?.building?.frame : null,
      timer: stone?.spawnTimer ?? null,
      skeletons: battle.entities.filter((entity) =>
        entity.card === "skeletons" && entity.team === "blue" && entity.hp > 0
      ).length,
      deaths: battle.events.filter((event) =>
        event.type === "death" && event.card === "tombstone"
      ).length,
    });
  const furnace = battle.entities.find((entity) => entity.card === "furnace" && entity.hp > 0);
  (document.querySelector("#destruction") as HTMLElement).dataset.furnace =
    JSON.stringify({
      frame: furnace ? (arena as any).units.get(furnace.id)?.building?.frame : null,
      timer: furnace?.spawnTimer ?? null,
      burst: furnace?.spawnBurst ?? null,
      index: furnace?.spawnIndex ?? null,
      spirits: battle.entities.filter((entity) =>
        entity.card === "fire-spirits" && entity.team === "blue" && entity.hp > 0
      ).length,
    });
  const barbarianHut = battle.entities.find((entity) =>
    entity.card === "barbarian-hut" && entity.hp > 0
  );
  (document.querySelector("#destruction") as HTMLElement).dataset.barbarianHut =
    JSON.stringify({
      frame: barbarianHut ? (arena as any).units.get(barbarianHut.id)?.building?.frame : null,
      timer: barbarianHut?.spawnTimer ?? null,
      burst: barbarianHut?.spawnBurst ?? null,
      index: barbarianHut?.spawnIndex ?? null,
      barbarians: battle.entities.filter((entity) =>
        entity.card === "barbarians" && entity.team === "blue" && entity.hp > 0
      ).length,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.miner =
    JSON.stringify({
      trails: arena.minerTrailState,
      traveling: battle.projectiles.filter((p) => p.style === "miner-travel").length,
      units: battle.entities.filter((e) => e.card === "miner" && e.hp > 0).length,
      arrivals: battle.events.filter((e) => e.type === "deploy" && e.card === "miner").length,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.bowler =
    JSON.stringify({
      shots: battle.projectiles.filter((p) => p.style === "bowler").length,
      hits: battle.events.filter((event) => event.type === "hit" && event.card === "bowler" && event.value).length,
      enemies: battle.entities.filter((e) => e.team === "red" && ["knight", "minions"].includes(e.card))
        .map((e) => ({ card: e.card, x: e.x, y: e.y, hp: e.hp })),
      visuals: arena.projectileState.filter((shot) => shot.sprites.some((sprite) => sprite.name === "bowler_projectile")),
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.iceSpirit =
    JSON.stringify({
      alive: battle.entities.some((e) =>
        e.team === "blue" && e.card === "ice-spirit" && e.hp > 0),
      shots: battle.projectiles.filter((p) => p.style === "ice-spirit")
        .map((p) => ({ id: p.id, x: p.flight?.x, y: p.flight?.y })),
      hits: battle.events.filter((e) =>
        e.type === "hit" && e.card === "ice-spirit").length,
      targets: battle.entities.filter((e) =>
        e.team === "red" && ["giant", "minions"].includes(e.card))
        .map((e) => ({ card: e.card, hp: e.hp, stun: e.stun, air: e.air })),
      cold: arena.coldFilterState,
      visuals: arena.projectileState.filter((p) =>
        p.sprites.some((sprite) => sprite.name === "projectile_icespirit")),
      particles: arena.particleCount,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.fireSpirits =
    JSON.stringify({
      alive: battle.entities.filter((e) =>
        e.team === "blue" && e.card === "fire-spirits" && e.hp > 0).length,
      shots: battle.projectiles.filter((p) => p.style === "fire-spirits")
        .map((p) => ({ id: p.id, x: p.flight?.x, y: p.flight?.y })),
      hits: battle.events.filter((e) =>
        e.type === "hit" && e.card === "fire-spirits").length,
      targets: battle.entities.filter((e) =>
        e.team === "red" && ["giant", "minions"].includes(e.card))
        .map((e) => ({ card: e.card, hp: e.hp, air: e.air })),
      visuals: arena.projectileState.filter((p) =>
        p.sprites.some((sprite) => sprite.name === "projectile_firespirit")),
      particles: arena.particleCount,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.battleRam =
    JSON.stringify({
      chargeCues,
      rams: battle.entities.filter((e) => e.card === "battle-ram")
        .map((e) => ({ x: e.x, y: e.y, move: e.move,
          chargeDistance: e.chargeDistance, hp: e.hp })),
      barbarians: battle.entities.filter((e) => e.team === "blue" && e.card === "barbarians")
        .map((e) => ({ x: e.x, y: e.y, deploy: e.deploy })),
      cannon: battle.entities.find((e) => e.team === "red" && e.card === "cannon")?.hp,
      knight: battle.entities.find((e) => e.team === "red" && e.card === "knight")?.hp,
      hits: battle.events.filter((event) => event.type === "hit" && event.card === "battle-ram" && event.value).length,
      deaths: battle.events.filter((event) => event.type === "death" && event.card === "battle-ram").length,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.executioner =
    JSON.stringify({
      shots: battle.projectiles.filter((p) => p.style === "executioner")
        .map((p) => ({ id: p.id, returning: p.returning, x: p.flight?.x, y: p.flight?.y })),
      hits: battle.events.filter((event) => event.type === "hit" && event.card === "executioner" && event.value).length,
      enemies: battle.entities.filter((e) => e.team === "red" && ["knight", "minions"].includes(e.card))
        .map((e) => ({ card: e.card, x: e.x, hp: e.hp })),
      visuals: arena.projectileState.filter((shot) => shot.sprites.some((sprite) => sprite.name === "executioner_projectile")),
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.sparky =
    JSON.stringify({
      charge: battle.entities.find((e) => e.team === "blue" && e.card === "sparky")?.sparkyCharge,
      shots: battle.projectiles.filter((p) => p.style === "sparky")
        .map((p) => ({ id: p.id, x: p.flight?.x, y: p.flight?.y })),
      hits: battle.events.filter((event) => event.type === "hit" && event.card === "sparky").length,
      enemies: battle.entities.filter((e) => e.team === "red" && ["knight", "minions"].includes(e.card))
        .map((e) => ({ card: e.card, x: e.x, hp: e.hp })),
      loadCues: battle.audioEvents.filter((event) => event.profile === "sparky" && event.phase.startsWith("load-"))
        .map((event) => event.phase),
      visuals: arena.projectileState.filter((shot) => shot.sprites.some((sprite) => sprite.name === "zapMachine_projectile")),
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.lumberjack =
    JSON.stringify({
      alive: battle.entities.some((e) => e.card === "lumberjack" && e.hp > 0),
      bottles: battle.projectiles.filter((p) => p.style === "rage-bottle")
        .map((p) => ({ id: p.id, remaining: p.remaining })),
      visuals: arena.projectileState.filter((shot) => shot.sprites.some((sprite) => sprite.name === "rage_bottle_fall")),
      areas: arena.rageAreaState,
      friends: battle.entities.filter((e) => e.team === "blue" && ["knight", "minions"].includes(e.card))
        .map((e) => ({ card: e.card, x: e.x, y: e.y, radius: e.radius, raged: !!e.rage && e.rage.remaining > 0 })),
      enemies: battle.entities.filter((e) => e.team === "red" && e.card === "knight")
        .map((e) => ({ card: e.card, raged: !!e.rage && e.rage.remaining > 0 })),
      impacts: battle.events.filter((e) => e.effect === "bottle:lumberjack").length,
      impactEvents: battle.events.filter((e) => e.effect === "bottle:lumberjack").map((e) => ({ id: e.id, time: e.time })),
      lumberjacks: battle.entities.filter((e) => e.card === "lumberjack").map((e) => ({ id: e.id, team: e.team, hp: e.hp })),
      rawAreas: battle.areas.filter((a) => a.card === "rage").map((a) => ({ id: a.id, team: a.team, remaining: a.remaining })),
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.bats =
    JSON.stringify({
      units: battle.entities.filter((e) => e.team === "blue" && e.card === "bats")
        .map((e) => ({ id: e.id, air: e.air, hp: e.hp })),
      wiggle: arena.batWiggleState,
      airTargets: battle.entities.filter((e) => e.team === "red" && e.card === "minions")
        .map((e) => ({ x: e.x, hp: e.hp })),
      hits: battle.events.filter((e) => e.type === "hit" && e.card === "bats" && e.value).length,
    });
  const summoningWitch = battle.entities.find(e => e.card === "witch" && e.team === "blue" && e.hp > 0);
  (document.querySelector("#destruction") as HTMLElement).dataset.witchWave = JSON.stringify({
    time: battle.time, timer: summoningWitch?.spawnTimer, index: summoningWitch?.spawnIndex,
    children: battle.entities.filter(e => e.card === "skeletons" && e.team === "blue" && e.hp > 0)
      .map(e => ({ id: e.id, x: e.x, y: e.y, deploy: e.deploy, native: !!(arena as any).units.get(e.id)?.sprite })),
    births: battle.audioEvents.filter(e => e.profile === "skeletons" && e.phase === "spawn").map(e => e.time),
    cues: battle.audioEvents.filter(e => e.profile === "witch" && e.phase === "summon").length,
  });
  (document.querySelector("#destruction") as HTMLElement).dataset.nightWitch =
    JSON.stringify({
      alive: battle.entities.some((e) => e.team === "blue" && e.card === "night-witch" && e.hp > 0),
      bats: battle.entities.filter((e) => e.team === "blue" && e.card === "bats" && e.hp > 0)
        .map((e) => ({ id: e.id, x: e.x, y: e.y, deploy: e.deploy })),
      summons: battle.events.filter((e) => e.effect === "summon:night-witch").length,
      summonCues: battle.audioEvents.filter((e) => e.profile === "night-witch" && e.phase === "summon").length,
      deathCues: battle.audioEvents.filter((e) => e.profile === "night-witch" && e.phase === "death-spawn").length,
      particles: arena.particleCount,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.bandit =
    JSON.stringify({
      unit: battle.entities.find((e) => e.card === "bandit" && e.team === "blue"),
      target: battle.entities.find((e) => e.card === "knight" && e.team === "red"),
      start: battle.events.filter((e) => e.effect === "dash-start:bandit" || e.effect === "dash-launch:bandit").length,
      charge: battle.events.filter((e) => e.effect === "dash-charge:bandit").length,
      end: battle.events.filter((e) => e.effect === "dash-end:bandit").length,
      special: battle.events.filter((e) => e.effect === "hit-special:bandit").length,
      normal: battle.events.filter((e) => e.type === "hit" && e.card === "bandit" && !e.effect).length,
      cues: battle.audioEvents.filter((e) => e.profile === "bandit" &&
        e.phase.startsWith("dash-")).map((e) => e.phase),
      filter: arena.banditFilterState,
      trail: arena.banditTrailState,
      particles: arena.particleCount,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.golem =
    JSON.stringify({
      alive: battle.entities.some((e) => e.team === "blue" && e.card === "golem" && e.hp > 0),
      children: battle.entities.filter((e) => e.team === "blue" && e.card === "golemite" && e.hp > 0)
        .map((e) => ({ x: e.x, y: e.y, deploy: e.deploy, hp: e.hp })),
      targets: battle.entities.filter((e) => e.team === "red" &&
        (e.card === "knight" || e.card === "minions"))
        .map((e) => ({ card: e.card, hp: e.hp, x: e.x, y: e.y })),
      deaths: battle.events.filter((e) => e.type === "death" && e.card === "golem").length,
      childCues: battle.audioEvents.filter((e) => e.phase === "spawn" && e.profile === "golemite").length,
      fireflies: Object.entries(arena.destructionState.clips)
        .filter(([clip]) => clip.startsWith("Golem_firefly_")),
      particles: arena.particleCount,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.iceGolem =
    JSON.stringify({
      alive: battle.entities.some((e) => e.team === "blue" && e.card === "ice-golem" && e.hp > 0),
      deaths: battle.events.filter((e) => e.type === "death" && e.card === "ice-golem").length,
      area: battle.areas.find((area) => area.card === "ice-golem")?.remaining ?? 0,
      targets: battle.entities.filter((e) => e.team === "red" &&
        ["knight", "minions"].includes(e.card))
        .map((e) => ({ card: e.card, hp: e.hp, air: e.air, slow: e.slow?.remaining ?? 0 })),
      cold: arena.coldFilterState,
      clips: arena.destructionState.clips,
      particles: arena.particleCount,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.giantSkeleton =
    JSON.stringify({
      alive: battle.entities.some((e) => e.team === "blue" && e.card === sceneSelect.value && e.hp > 0),
      bombs: battle.projectiles.filter((p) => p.style === "giant-skeleton-bomb")
        .map((p) => ({ id: p.id, remaining: p.remaining })),
      visuals: arena.projectileState.filter((p) =>
        p.sprites.some((sprite) => sprite.name === "giant_skeleton_bomb_blue")),
      targets: battle.entities.filter((e) => e.team === "red" &&
        ["knight", "minions"].includes(e.card))
        .map((e) => ({ card: e.card, hp: e.hp, air: e.air, x: e.x, y: e.y })),
      hits: battle.events.filter((e) => e.type === "hit" &&
        e.effect === "giant-skeleton-bomb").length,
      impactAudio: battle.audioEvents.filter((e) =>
        e.phase === "death-impact" && e.profile === "giant-skeleton").length,
      clips: arena.destructionState.clips,
      particles: arena.particleCount,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.lavaHound =
    JSON.stringify({
      alive: battle.entities.some((e) => e.team === "blue" && e.card === "lava-hound" && e.hp > 0),
      height: (() => {
        const hound = battle.entities.find((e) => e.team === "blue" && e.card === "lava-hound" && e.hp > 0);
        return hound ? unitPlanes(hound.id)?.height : null;
      })(),
      ground: (() => {
        const hound = battle.entities.find((e) => e.team === "blue" && e.card === "lava-hound" && e.hp > 0);
        return hound ? unitPlanes(hound.id) : null;
      })(),
      pups: battle.entities.filter((e) => e.team === "blue" && e.card === "lava-pup" && e.hp > 0)
        .map((e) => ({ x: e.x, y: e.y, hp: e.hp, air: e.air, deploy: e.deploy,
          ...unitPlanes(e.id) })),
      coals: battle.projectiles.filter((p) => p.style === "lava-hound" || p.style === "lava-pup")
        .map((p) => ({ style: p.style, damage: p.damage, air: p.air })),
      deaths: battle.events.filter((e) => e.type === "death" && e.card === "lava-hound").length,
      pupCues: battle.audioEvents.filter((e) => e.phase === "spawn" && e.profile === "lava-pup").length,
      particles: arena.particleCount,
      clips: arena.destructionState.clips,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.darkPrince =
    JSON.stringify({
      units: arena.darkPrinceState,
      hits: battle.events.filter((event) => event.type === "hit" && event.card === "dark-prince" && event.value).length,
      shieldBreaks: battle.events.filter((event) => event.effect === "shield:dark-prince").length,
      enemyHealth: battle.entities.filter((e) => e.team === "red" && ["knight", "minions"].includes(e.card))
        .map((e) => ({ card: e.card, hp: e.hp })),
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.guards =
    JSON.stringify({
      units: arena.guardsState,
      shieldBreaks: battle.events.filter((event) => event.effect === "shield:guards").length,
      shieldAudio: battle.audioEvents.filter((event) => event.phase === "shield-lost" && event.profile === "guards").length,
      particles: arena.particleCount,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.projectiles =
    JSON.stringify(arena.projectileState);
  (document.querySelector("#destruction") as HTMLElement).dataset.iceWizard =
    JSON.stringify({
      caster: battle.entities.filter((e) => e.card === "ice-wizard" && e.hp > 0).length,
      targetHp: battle.entities.find((e) => e.team === "red" && e.card === "knight")?.hp,
      hits: battle.events.filter((event) => event.type === "hit" && event.card === "ice-wizard" && event.value).length,
      visuals: arena.projectileState.filter((shot) =>
        shot.sprites.some((sprite) => sprite.name === "ice_wizard_projectile")),
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.tornadoAreas =
    JSON.stringify(arena.tornadoAreaState);
  (
    document.querySelector("#destruction") as HTMLElement
  ).dataset.graveyardAreas = JSON.stringify(arena.graveyardAreaState);
  (
    document.querySelector("#destruction") as HTMLElement
  ).dataset.graveyardBirths = JSON.stringify(
    battle.events
      .filter((event) => event.effect === "graveyard-appear")
      .map((event) => ({ team: event.team, x: event.x, y: event.y })),
  );
  (document.querySelector("#destruction") as HTMLElement).dataset.cloneAreas =
    JSON.stringify(arena.cloneAreaState);
  (document.querySelector("#destruction") as HTMLElement).dataset.cloneFilter =
    JSON.stringify(arena.cloneFilterState);
  (
    document.querySelector("#destruction") as HTMLElement
  ).dataset.cloneEntities = JSON.stringify(
    battle.entities
      .filter((entity) => entity.clone)
      .map((entity) => ({ id: entity.id, card: entity.card, hp: entity.hp })),
  );
  (
    document.querySelector("#destruction") as HTMLElement
  ).dataset.tornadoEntities = JSON.stringify(
    battle.entities
      .filter((entity) => entity.card === "giant" || entity.card === "minions")
      .map((entity) => ({
        id: entity.id,
        card: entity.card,
        x: entity.x,
        y: entity.y,
        hp: entity.hp,
      })),
  );
  (
    document.querySelector("#destruction") as HTMLElement
  ).dataset.barrelGoblins = JSON.stringify(
    battle.entities
      .filter((entity) => entity.card === "goblins" && entity.team === "blue")
      .map((entity) => ({
        id: entity.id,
        x: entity.x,
        y: entity.y,
        deploy: entity.deploy,
      })),
  );
  (document.querySelector("#destruction") as HTMLElement).dataset.chargeCues =
    String(chargeCues);
  (document.querySelector("#destruction") as HTMLElement).dataset.chargeFilter =
    JSON.stringify(arena.chargeFilterState);
  (document.querySelector("#destruction") as HTMLElement).dataset.deployFilter =
    JSON.stringify(arena.deployFilterState);
  if (["deployment", "army-formation", "group-formation", "ground-deployment"].includes(sceneSelect.value))
    (document.querySelector("#destruction") as HTMLElement).dataset.deploymentTiming =
      JSON.stringify(battle.entities.filter((e) => e.kind === "troop").map((e) => ({
        id: e.id, card: e.card, team: e.team, age: e.age, deploy: e.deploy,
        x: e.x, y: e.y,
        delay: e.deployVisualDelay ?? 0,
        native: !!(arena as any).units.get(e.id)?.sprite,
      })));
  if (["deployment", "army-formation", "group-formation", "ground-deployment"].includes(sceneSelect.value)) {
    const preview = (arena as any).deployment;
    const indicator = (arena as any).blindSpot;
    const boundary = indicator.object.children[1];
    (document.querySelector("#destruction") as HTMLElement).dataset.placementRange = JSON.stringify({
      placement: arena.placementState,
      cursorVisible: (arena as any).cursor.visible,
      visible: indicator.object.visible && (arena as any).cursor.visible,
      inner: boundary.geometry.parameters.innerRadius * indicator.object.scale.x,
      outer: boundary.geometry.parameters.outerRadius * indicator.object.scale.x,
      color: boundary.material.color.getHex(),
    });
    (document.querySelector("#destruction") as HTMLElement).dataset.formation = JSON.stringify({
      rulesVersion: battle.rulesVersion,
      nativeGround: !!battle.nativeGroundDeployment, nativeArmy: !!battle.nativeArmyFormation, nativeGroups: !!battle.nativeGroupFormation, armyMirrored: !!battle.nativeArmyViewMirrored, armyGuestPhase, groupGuestPhase,
      visible: preview.object.visible,
      preview: preview.units.map((u: any) => ({ x: u.object.position.x + 9, y: u.object.position.z + 16,
        card: u.state.card, native: !!u.sprite })),
      bodies: battle.entities.filter((e) => e.kind === "troop").map((e) => ({
        id: e.id, card: e.card, team: e.team, x: e.x, y: e.y,
        native: !!(arena as any).units.get(e.id)?.sprite,
        visualX: (arena as any).units.get(e.id)?.object.position.x + 9,
        visualY: (arena as any).units.get(e.id)?.object.position.z + 16,
      })),
    });
  }
  (document.querySelector("#destruction") as HTMLElement).dataset.coldFilter =
    JSON.stringify(arena.coldFilterState);
  const rageNode = document.querySelector("#destruction") as HTMLElement;
  rageNode.dataset.rageFilter = JSON.stringify(arena.rageFilterState);
  rageNode.dataset.rageStructures = JSON.stringify(arena.rageStructureState);
  rageNode.dataset.rageAreas = JSON.stringify(arena.rageAreaState);
  rageNode.dataset.rageEntities = JSON.stringify(
    battle.entities
      .filter((e) => e.card === "knight")
      .map((e) => ({ team: e.team, hp: e.hp, rage: e.rage })),
  );
  (document.querySelector("#destruction") as HTMLElement).dataset.poisonFilter =
    JSON.stringify(arena.poisonFilterState);
  (
    document.querySelector("#destruction") as HTMLElement
  ).dataset.coldStructures = JSON.stringify(arena.coldStructureState);
  (
    document.querySelector("#destruction") as HTMLElement
  ).dataset.poisonStructures = JSON.stringify(arena.poisonStructureState);
  (document.querySelector("#destruction") as HTMLElement).dataset.freezeAreas =
    JSON.stringify(arena.freezeAreaState);
  (document.querySelector("#destruction") as HTMLElement).dataset.poisonAreas =
    JSON.stringify(arena.poisonAreaState);
  (
    document.querySelector("#destruction") as HTMLElement
  ).dataset.poisonEntities = JSON.stringify(
    battle.entities
      .filter((entity) => entity.card === "knight")
      .map((entity) => ({
        team: entity.team,
        hp: entity.hp,
        poison: entity.poison,
      })),
  );
  (document.querySelector("#destruction") as HTMLElement).dataset.hogJump =
    JSON.stringify(
      battle.entities
        .filter((e) => e.card === "hog-rider" || e.card === "prince" || e.card === "dark-prince")
        .map((e) => ({
          card: e.card, x: e.x, team: e.team,
          y: e.y,
          height: (arena as any).units.get(e.id)?.sprite?.mesh.position.y ?? 0,
        })),
    );
  (document.querySelector("#destruction") as HTMLElement).dataset.aiAreas =
    JSON.stringify({
      scene: (document.querySelector("#scenario") as HTMLSelectElement).value,
      actions: battle.actions.filter(
        (a) =>
          a.team === "red" && ["rage", "freeze", "poison", "heal", "clone"].includes(a.card),
      ),
      areas: battle.areas,
      kings: battle.entities.filter((e) => e.king)
        .map((e) => ({ team: e.team, hp: e.hp })),
      winner: battle.winner,
      time: battle.time,
      reason: battle.reason,
      phase: battle.phase,
      crowns: { blue: battle.players.blue.crowns, red: battle.players.red.crowns },
      entities: battle.entities
        .filter((e) => e.kind !== "tower")
        .map((e) => ({
          team: e.team,
          card: e.card,
          stun: e.stun,
          rage: e.rage,
          poison: e.poison,
          heal: e.heal,
          clone: e.clone,
          hp: e.hp,
          maxHp: e.maxHp,
          x: e.x,
          y: e.y,
          radius: e.radius,
          deploy: e.deploy,
        })),
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.aiSpells =
    JSON.stringify({
      actions: battle.actions.filter(
        (a) =>
          a.team === "red" &&
          ["rocket", "fireball", "arrows", "zap", "mirror"].includes(a.card),
      ),
      towers: battle.entities
        .filter((e) => e.team === "blue" && e.kind === "tower")
        .map((e) => ({ id: e.id, hp: e.hp, x: e.x, y: e.y, radius: e.radius })),
      crowns: battle.players.red.crowns,
      elixir: battle.players.red.elixir,
      hand: battle.players.red.hand,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.aiDefense =
    JSON.stringify({
      winner: battle.winner,
      scene: (document.querySelector("#scenario") as HTMLSelectElement).value,
      time: battle.time,
      actions: battle.actions.filter((a) => a.team === "red"),
      priority: (
        document.querySelector("#scenario") as HTMLSelectElement
      ).value.startsWith("ai-defense-")
        ? defensiveThreats("red", battle.entities).map((e) => e.id)
        : [],
      defenders: battle.entities
        .filter((e) => e.team === "red" && e.kind === "troop" && e.hp > 0)
        .map((e) => ({
          id: e.id,
          card: e.card,
          x: e.x,
          y: e.y,
          target: e.target,
          native: !!(arena as any).units.get(e.id)?.sprite,
        })),
      targets: battle.entities
        .filter((e) => e.team === "blue" && e.kind === "troop" && e.hp > 0)
        .map((e) => ({
          id: e.id,
          card: e.card,
          x: e.x,
          y: e.y,
          target: e.target,
          hp: e.hp,
          maxHp: e.maxHp,
        })),
      buildings: battle.entities
        .filter((e) => e.team === "red" && e.kind === "building")
        .map((e) => ({
          id: e.id,
          card: e.card,
          x: e.x,
          y: e.y,
          hp: e.hp,
          maxHp: e.maxHp,
          target: e.target,
          native: !!(arena as any).units.get(e.id)?.building,
        })),
      balloonHits: battle.events.filter(
        (e) => e.type === "hit" && e.card === "balloon",
      ),
      guardHits: battle.events.filter(
        (e) => e.type === "hit" && e.card === "mini-pekka",
      ),
      hogHits: battle.events.filter(
        (e) => e.type === "hit" && e.card === "hog-rider",
      ),
      elixir: battle.players.red.elixir,
      enemyCrowns: battle.entities.filter(e => e.team === "blue" && e.kind === "tower")
        .map(e => ({ id: e.id, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp, king: !!e.king, lane: e.lane })),
      siegeHits: battle.events.filter(event => event.type === "hit" && (event.card === "x-bow" || event.card === "mortar")),
      minerHits: battle.events.filter(event => event.type === "hit" && event.card === "miner"),
      logHits: battle.events.filter(event => event.type === "hit" && event.card === "log" && event.value! > 0),
      graveyardHits: battle.events.filter(event => event.type === "hit" && event.card === "skeletons" && event.team === "red"),
      enemyKingActive: battle.entities.some(e => e.team === "blue" && e.king && e.active),
      armyBodies: battle.entities.filter(e => e.team === "red" && e.hp > 0 && ["golem", "lava-hound", "three-musketeers"].includes(e.card))
        .map(e => ({ id: e.id, card: e.card, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp,
          deploy: e.deploy, target: e.target, native: !!(arena as any).units.get(e.id)?.sprite })),
      armyHits: battle.events.filter(e => e.type === "hit" && e.team === "red" && ["golem", "lava-hound", "three-musketeers"].includes(e.card ?? "")),
      hostileRockets: battle.projectiles.filter(p => p.team === "blue" && p.style === "rocket").length,
      barrelHits: battle.events.filter(event => event.type === "hit" && event.card === "goblins" && event.team === "red"),
      barrelChildren: battle.entities.filter(e => e.card === "goblins" && e.team === "red")
        .map(e => ({ id: e.id, x: e.x, y: e.y, hp: e.hp, deploy: e.deploy, target: e.target,
          native: !!(arena as any).units.get(e.id)?.sprite })),
      enemyBuildings: battle.entities.filter(e => e.team === "blue" && e.kind === "building")
        .map(e => ({ id: e.id, card: e.card, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp })),
      towers: battle.entities
        .filter((e) => e.team === "red" && e.kind === "tower")
        .map((e) => ({ hp: e.hp, maxHp: e.maxHp, lane: e.lane, king: e.king })),
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.rockets =
    JSON.stringify({
      shots: arena.projectileState,
      impacts: battle.events.filter(
        (e) => e.type === "hit" && e.card === "rocket",
      ).length,
    });
  (document.querySelector("#destruction") as HTMLElement).dataset.impacts =
    String(
      battle.events.filter((e) => e.type === "hit" && e.card === "fireball")
        .length,
    );
  (document.querySelector("#destruction") as HTMLElement).dataset.shake =
    JSON.stringify(arena.shakeState);
  (document.querySelector("#destruction") as HTMLElement).dataset.spellImpacts =
    JSON.stringify({
      zap: battle.events.filter((e) => e.type === "hit" && e.card === "zap")
        .length,
      arrows: battle.events.filter(
        (e) => e.type === "hit" && e.card === "arrows",
      ).length,
      arrowSprites: arena.projectileState
        .filter((p) => p.sprites[0]?.name.includes("arrow_basic"))
        .map((p) => p.sprites.length),
    });
  (
    document.querySelector("#destruction") as HTMLElement
  ).dataset.attackImpacts = JSON.stringify(
    battle.events
      .filter((e) => e.type === "hit")
      .reduce((counts: Record<string, number>, event) => {
        const card = event.card ?? "tower";
        counts[card] = (counts[card] ?? 0) + 1;
        return counts;
      }, {}),
  );
  document.querySelector("#destruction")!.textContent =
    `${destruction.rubble} ruins · ${destruction.particles} debris · ${destruction.time.toFixed(1)}s visual`;
  document.querySelector("#result-state")!.textContent = battle.winner
    ? `${battle.winner} · ${battle.reason}`
    : "Battle in progress";
  document.querySelector("#death-stats")!.textContent =
    `${battle.events.filter((e) => e.type === "death" && e.card !== "tower").length} deaths · ${destruction.particles} native particles · ${destruction.ground} ground · ${destruction.draws} draws`;
  for (const team of ["blue", "red"] as const)
    document.querySelector(`#crown-${team}`)!.textContent =
      `♛ ${battle.players[team].crowns}`;
  const flights = document.querySelector<HTMLElement>("#crown-flights")!;
  flights.textContent = `${arena.crownState.length} flying crowns`;
  flights.dataset.poses = JSON.stringify(arena.crownState);
  requestAnimationFrame(render);
}
requestAnimationFrame(render);
