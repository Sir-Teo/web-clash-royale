import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildChargeMarkerModule,
  buildCollectionModule,
  buildCombatAudioModule,
  buildCombatDataModule,
  buildDeathAudioModule,
  buildDestructionModule,
  buildFilterTimelineModule,
  buildPlacementBoundsModule,
  buildScreenShakeModule,
} from "../scripts/lib/pack-data";

function evalDefaultExport<T>(code: string): T {
  const transformed = code.replace(/export default\s+/, "return ");
  return new Function(transformed)() as T;
}

describe("compact game data packer", () => {
  it("preserves every collection reward, price and mastery task", () => {
    const raw = JSON.parse(readFileSync("src/game/apk-collection.json", "utf8"));
    const code = buildCollectionModule(raw);
    // Compare generated JS to the ordinary JSON.parse module, including string escaping.
    const uncompressed = `export default JSON.parse(${JSON.stringify(JSON.stringify(raw))});`;
    expect(code.length).toBeLessThan(uncompressed.length * 0.75);
    expect(evalDefaultExport(code)).toStrictEqual(raw);
  });

  it("preserves every runtime field of combat-audio-data.json", () => {
    const raw = JSON.parse(
      readFileSync("src/game/combat-audio-data.json", "utf8"),
    );
    const unpacked = evalDefaultExport<typeof raw>(buildCombatAudioModule(raw));
    expect(Object.keys(unpacked.sounds).sort()).toEqual(
      Object.keys(raw.sounds).sort(),
    );
    for (const [name, list] of Object.entries<any[]>(raw.sounds)) {
      expect(unpacked.sounds[name]).toEqual(
        list.map((s) => ({
          file: s.file,
          volume: s.volume,
          pitch: s.pitch,
          startDelay: s.startDelay,
          maximum: s.maximum,
          repeat: s.repeat,
        })),
      );
    }
    for (const [profile, def] of Object.entries<Record<string, any>>(
      raw.profiles,
    )) {
      for (const [phase, entry] of Object.entries<any>(def)) {
        if (phase === "source" || !entry || typeof entry !== "object") continue;
        const c = entry.components ?? [];
        const e = entry.enemyComponents ?? [];
        if (c.length === 0 && e.length === 0) continue;
        expect(unpacked.profiles[profile][phase].components).toEqual(c);
        expect(unpacked.profiles[profile][phase].enemyComponents).toEqual(e);
      }
    }
  });

  it("preserves every runtime field of death-audio-data.json", () => {
    const raw = JSON.parse(
      readFileSync("src/game/death-audio-data.json", "utf8"),
    );
    const unpacked = evalDefaultExport<typeof raw>(buildDeathAudioModule(raw));
    expect(Object.keys(unpacked.sounds).sort()).toEqual(
      Object.keys(raw.sounds).sort(),
    );
    for (const [name, s] of Object.entries<any>(raw.sounds)) {
      expect(unpacked.sounds[name]).toEqual({
        files: s.files,
        volume: s.volume,
        pitch: s.pitch,
        startDelay: s.startDelay,
        maximum: s.maximum,
      });
    }
    for (const [effect, entry] of Object.entries<any>(raw.effects)) {
      const c = entry.components ?? [];
      const e = entry.enemyComponents ?? [];
      if (c.length === 0 && e.length === 0) continue;
      expect(unpacked.effects[effect].components).toEqual(c);
      expect(unpacked.effects[effect].enemyComponents).toEqual(e);
    }
  });

  it("preserves every runtime field of combat-data.json", () => {
    const raw = JSON.parse(readFileSync("src/game/combat-data.json", "utf8"));
    const code = buildCombatDataModule(raw);
    expect(code.length).toBeLessThan(4500);
    const unpacked = evalDefaultExport<typeof raw>(code);
    expect(unpacked).toEqual(raw);
  });

  it("preserves every runtime field of destruction-data.json", () => {
    const raw = JSON.parse(
      readFileSync("src/render/destruction-data.json", "utf8"),
    );
    const unpacked = evalDefaultExport<typeof raw>(buildDestructionModule(raw));
    expect(Object.keys(unpacked.emitters).sort()).toEqual(
      Object.keys(raw.emitters).sort(),
    );
    for (const [name, emitter] of Object.entries<any>(raw.emitters)) {
      expect(unpacked.emitters[name]).toEqual({
        count: emitter.count,
        emissionLife: emitter.emissionLife,
        interval: emitter.interval,
        life: emitter.life,
        angle: emitter.angle,
        radius: emitter.radius,
        speed: emitter.speed,
        height: emitter.height,
        verticalSpeed: emitter.verticalSpeed,
        tailDelayMs: emitter.tailDelayMs,
        gravity: emitter.gravity,
        startScale: emitter.startScale,
        endScale: emitter.endScale,
        fadeIn: emitter.fadeIn,
        fadeOut: emitter.fadeOut,
        inertia: emitter.inertia,
        rotate: Boolean(emitter.rotate),
        loop: Boolean(emitter.loop),
        clips: emitter.clips,
      });
    }
    const sections = [
      "effects",
      "impacts",
      "trails",
      "launches",
      "movements",
      "continuities",
      "charges",
      "landings",
      "deployments",
    ] as const;
    for (const section of sections) {
      expect(Object.keys(unpacked[section]).sort()).toEqual(
        Object.keys(raw[section]).sort(),
      );
      for (const [key, def] of Object.entries<any>(raw[section])) {
        const expectedComponents = (def.components ?? []).map((c: any) => ({
          emitter: c.emitter,
          delay: c.delay,
          scale: c.scale,
          layer: c.layer,
          ground: Boolean(c.ground),
        }));
        const expectedEnemy = (def.enemyComponents ?? def.components ?? []).map(
          (c: any) => ({
            emitter: c.emitter,
            delay: c.delay,
            scale: c.scale,
            layer: c.layer,
            ground: Boolean(c.ground),
          }),
        );
        expect(unpacked[section][key].components).toEqual(expectedComponents);
        expect(unpacked[section][key].enemyComponents).toEqual(expectedEnemy);
        if (def.cycle !== undefined)
          expect(unpacked[section][key].cycle).toBe(def.cycle);
      }
    }
  });

  it("preserves every frame and color of compacted filter timeline JSONs", () => {
    for (const file of [
      "src/render/deploy-filter-data.json",
      "src/render/bandit-filter-data.json",
      "src/render/bat-wiggle-data.json",
      "src/render/clone-filter-data.json",
      "src/render/poison-filter-data.json",
      "src/render/charge-filter-data.json",
      "src/render/rage-filter-data.json",
      "src/render/cold-filter-data.json",
    ]) {
      const raw = JSON.parse(readFileSync(file, "utf8"));
      const strip = (v: any): any =>
        Array.isArray(v)
          ? v.map(strip)
          : v && typeof v === "object"
            ? Object.fromEntries(
                Object.entries(v)
                  .filter(
                    ([k]) =>
                      k !== "sources" &&
                      k !== "sourceFile" &&
                      k !== "sourceFiles" &&
                      k !== "notes" &&
                      k !== "note",
                  )
                  .map(([k, val]) => [k, strip(val)]),
              )
            : v;
      const unpacked = evalDefaultExport<typeof raw>(
        buildFilterTimelineModule(raw),
      );
      expect({ ...unpacked }).toEqual(strip(raw));
    }
  });

  it("preserves every runtime field of charge-marker-data.json", () => {
    const raw = JSON.parse(
      readFileSync("src/render/charge-marker-data.json", "utf8"),
    );
    const code = buildChargeMarkerModule(raw);
    expect(code.length).toBeLessThan(3500);
    const unpacked = evalDefaultExport<typeof raw>(code);
    expect({ ...unpacked }).toEqual(raw);
  });

  it("preserves every runtime field of screen-shake-data.json", () => {
    const raw = JSON.parse(
      readFileSync("src/render/screen-shake-data.json", "utf8"),
    );
    const code = buildScreenShakeModule(raw);
    expect(code.length).toBeLessThan(2500);
    const unpacked = evalDefaultExport<typeof raw>(code);
    expect(unpacked.radiusFactor).toBe(raw.radiusFactor);
    expect(unpacked.angleFactor).toBe(raw.angleFactor);
    expect(Object.keys(unpacked.profiles).sort()).toEqual(
      Object.keys(raw.profiles).sort(),
    );
    for (const [profile, phases] of Object.entries<Record<string, any>>(
      raw.profiles,
    )) {
      for (const [phase, entry] of Object.entries<any>(phases)) {
        expect(unpacked.profiles[profile][phase].components).toEqual(
          entry.components,
        );
        expect(unpacked.profiles[profile][phase].enemyComponents).toEqual(
          entry.enemyComponents,
        );
      }
    }
  });

  it("preserves every runtime field of placement-bounds-data.json", () => {
    const raw = JSON.parse(
      readFileSync("src/game/placement-bounds-data.json", "utf8"),
    );
    const code = buildPlacementBoundsModule(raw);
    expect(code.length).toBeLessThan(2500);
    const unpacked = evalDefaultExport<typeof raw>(code);
    expect({ ...unpacked }).toEqual(raw);
  });
});
