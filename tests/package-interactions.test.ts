import { it, expect } from "vitest";
import { Battle } from "../src/game/engine";
import { abilities, type Champion } from "../src/game/champions";
import interaction from "../src/game/apk-interactions.json";
import { stageCard } from "./fixtures/hand";
function step(b: Battle, n: number) {
  for (let i = 0; i < n; i++) b.step();
}
function deployed(id: Champion | "knight") {
  const b = new Battle({ ai: false, seed: 42 });
  b.players.blue.elixir = 10;
  expect(b.play("blue", stageCard(b, "blue", id), 3.5, 21.5).ok).toBe(true);
  step(b, 60);
  b.players.blue.elixir = 10;
  return { b, unit: b.entities.find((e) => e.card === id)! };
}
it.each(Object.keys(abilities) as Champion[])(
  "allows %s during Freeze but not ordinary stun, charging exactly once",
  (id) => {
    const { b, unit } = deployed(id);
    const caster =
      id === "goblinstein"
        ? b.entities.find((e) => e.id === unit.partnerId)!
        : unit;
    caster.stun = 0.3;
    expect(b.activateAbility("blue", id).ok).toBe(false);
    caster.stun = 0;
    b.players.red.elixir = 10;
    expect(
      b.play("red", stageCard(b, "red", "freeze"), caster.x, caster.y).ok,
    ).toBe(true);
    b.step();
    expect(caster.stun).toBeGreaterThan(0);
    expect(b.activateAbility("blue", id).ok).toBe(true);
    expect(b.activateAbility("blue", id).ok).toBe(false);
    expect(b.players.blue.elixir).toBe(10 - interaction.casts[id].cost);
    const delay = interaction.casts[id].trigger;
    if (delay) {
      expect(unit.triggerTick).toBe(b.tick + Math.ceil((delay * 30) / 1000));
      step(b, Math.ceil((delay * 30) / 1000));
      expect(unit.triggerTick).toBeUndefined();
    }
  },
);
it("changes only ground movement under Earthquake", () => {
  const normal = deployed("knight"),
    slowed = deployed("knight");
  const { b, unit } = slowed;
  b.play("red", stageCard(b, "red", "earthquake"), unit.x, unit.y);
  const y = unit.y;
  step(normal.b, 15);
  step(b, 15);
  expect(unit.slow).toBeUndefined();
  expect(y - unit.y).toBeCloseTo((y - normal.unit.y) / 2, 5);
});
it("delays Boss Bandit's warp and moves six tiles back", () => {
  const { b, unit } = deployed("boss-bandit");
  unit.x = 6.5; // Avoid the Princess tower collision boundary.
  const y = unit.y;
  b.activateAbility("blue", "boss-bandit");
  step(b, 26);
  expect(unit.y).toBeCloseTo(y);
  b.step();
  expect(unit.y).toBeCloseTo(y + 6);
});
it("reflects a projectile passing the Monk toward a different target", () => {
  const { b, unit } = deployed("monk");
  b.activateAbility("blue", "monk");
  step(b, 21);
  const y = unit.y;
  b.projectiles.push({
    id: 999,
    team: "red",
    style: "fireball",
    x: unit.x,
    y: y - 2,
    tx: unit.x,
    ty: y + 2,
    target: null,
    damage: 400,
    remaining: 0.4,
    duration: 0.4,
    splash: 2,
    air: true,
    stun: 0,
    source: 0,
    speed: 10,
    flight: { x: unit.x, y: y - 2 },
  });
  step(b, 2);
  expect(b.projectiles[0]).toMatchObject({
    team: "blue",
    reflected: true,
    ty: y - 2,
  });
  expect(unit.y).toBeCloseTo(y);
});

it("holds Golden Knight's paid dash until a target enters range and chains after landing", () => {
  const { b, unit } = deployed("golden-knight");
  expect(b.activateAbility("blue", "golden-knight").ok).toBe(true);
  step(b, 4);
  expect(unit.chain?.visited).toEqual([]);
  b.players.red.elixir = 10;
  for (const id of ["knight", "valkyrie"] as const) {
    expect(b.play("red", stageCard(b, "red", id), 5, 12).ok).toBe(true);
  }
  const [first, second] = b.entities.filter(
    (e) => e.team === "red" && e.kind === "troop",
  );
  for (const [i, v] of [first, second].entries()) {
    v.x = unit.x + 3 + i * 2;
    v.y = unit.y;
    v.deploy = 0;
    v.stun = 5;
  }
  const x = unit.x;
  b.step();
  expect(unit.x).toBeGreaterThan(x);
  expect(unit.x - x).toBeLessThan(0.3);
  expect(first.hp).toBe(first.maxHp);
  for (let i = 0; i < 30 && first.hp === first.maxHp; i++) b.step();
  expect(first.hp).toBe(first.maxHp - 335);
  step(b, 5);
  expect(second.hp).toBe(second.maxHp);
  step(b, 20);
  expect(second.hp).toBe(second.maxHp - 335);
  expect(first.hp).toBe(first.maxHp - 335);
});
it("times Mighty Miner's bomb from the paid trigger and leaves it in the original lane", () => {
  const { b, unit } = deployed("mighty-miner");
  const x = unit.x;
  b.activateAbility("blue", "mighty-miner");
  step(b, 14);
  expect(b.projectiles.some((p) => p.source === unit.id)).toBe(false);
  b.step();
  const bomb = b.projectiles.find((p) => p.source === unit.id)!;
  expect(bomb).toMatchObject({
    damage: 332,
    duration: 1,
    knockback: 1.8,
    splash: 3,
  });
  expect(bomb.tx).toBeCloseTo(x);
  expect(unit.x).toBeCloseTo(18 - x);
  step(b, 31);
  expect(b.projectiles).not.toContain(bomb);
});

for (const team of ["blue","red"] as const) {
  it("deflects only the rolling portion of the "+team+" barrel and reverses its remaining path",()=>{
    const b=new Battle({ai:false,seed:42});
    const opposing=team==="blue"?"red":"blue";
    const forward=team==="blue"?-1:1;
    const start=team==="blue"?22:10;
    const monk=b["spawn"]("monk",opposing,9,start+4*forward,false,0);
    const ally=b["spawn"]("knight",team,9,start+forward,false,0);
    const flyer=b["spawn"]("mega-minion",team,9,start+forward,false,0);
    for(const e of b.entities) {e.speed=0;e.cooldown=100;}
    monk.protectedUntil=4;
    b.players[team].elixir=10;
    expect(b.play(team,stageCard(b,team,"barbarian-barrel"),9,start).ok).toBe(true);
    const barrel=b.areas[0];
    step(b,14);
    expect(barrel.team).toBe(team);
    expect(barrel.y).toBeCloseTo(start+2.8*forward);
    b.step();
    expect(barrel.team).toBe(opposing);
    expect(barrel.roll?.turnY).toBeCloseTo(start+3*forward);
    expect(monk.hp).toBe(monk.maxHp);
    step(b,40);
    expect(b.entities.some(e=>e.card==="barbarians")).toBe(false);
    b.step();
    expect(b.areas).toHaveLength(0);
    const child=b.entities.find(e=>e.card==="barbarians")!;
    expect(child.team).toBe(opposing);
    expect(child.y).toBeCloseTo(start-1.5*forward);
    expect(child.deploy).toBeCloseTo(1);
    expect(ally.maxHp-ally.hp).toBe(215);
    expect(flyer.hp).toBe(flyer.maxHp);
  });
}

it("strips the Hero barrel and cancels its paid queue on deflection",()=>{
  const hero="barbarian-barrel";
  const b=new Battle({hero,ai:false,seed:84});
  const monk=b["spawn"]("monk","red",9,18,false,0);
  monk.speed=0;
  monk.protectedUntil=4;
  b.players.blue.elixir=10;
  b.play("blue",stageCard(b,"blue",hero),9,22);
  step(b,12);
  expect(b.activateAbility("blue",hero).ok).toBe(true);
  const paid=b.players.blue.elixir;
  step(b,3);
  expect(b.players.blue.elixir).toBeGreaterThanOrEqual(paid+1);
  expect(b.precastBarrel("blue")).toBeUndefined();
  step(b,41);
  const child=b.entities.find(e=>e.card==="barbarians")!;
  expect(child).toMatchObject({team:"red",rerolled:true});
  expect(child.hero).toBeUndefined();
  expect(child.queuedBarrel).toBeUndefined();
  step(b,35);
  expect(child.rerollStart).toBeUndefined();
});
