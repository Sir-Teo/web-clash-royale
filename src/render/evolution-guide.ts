import * as T from "three";
import type { Point } from "../game/battle-core";
import { CARD_MAP, type Card } from "../game/cards";
import {
  barrage,
  barrageTargets,
  closeAxe,
  hunterNet,
  levelPulse,
  rageSpear,
  relocation,
  powerShot,
  sniper,
} from "../game/evolution-aim";
import { CARD_EFFECT_RULES } from "../game/match-pacing";

export function aimGuide(
  card: Card,
  points: readonly Point[],
  version: number,
) {
  if (!points.length || version < CARD_EFFECT_RULES) return;
  const first = points[0];
  switch (card.id) {
    case "elite-barbarians":
      return {
        kind: "spear",
        points,
        inner: rageSpear.minimum,
        outer: rageSpear.range,
        label: `Spears at ${rageSpear.minimum}–${rageSpear.range} tiles`,
      } as const;
    case "hunter":
      return {
        kind: "net",
        points,
        inner: 0,
        outer: hunterNet.range,
        label: `Net within ${hunterNet.range} tiles`,
      } as const;
    case "electro-giant":
      return {
        kind: "pulse",
        points,
        inner: 0,
        outer: levelPulse.range,
        label: `Level pulse · ${levelPulse.range} tiles`,
      } as const;
    case "goblin-drill":
      return {
        kind: "drill",
        points,
        inner: 0,
        outer: relocation.range,
        label: `Moves near towers · ${relocation.range} tiles`,
      } as const;
    case "archers":
      return {
        kind: "band",
        points,
        inner: powerShot.threshold,
        outer: powerShot.range(card.range),
        label: `Power Shot from ${powerShot.threshold} tiles`,
      } as const;
    case "executioner":
      return {
        kind: "close",
        points,
        inner: 0,
        outer: closeAxe.range,
        label: `Close hits within ${closeAxe.range} tiles`,
      } as const;
    case "cannon":
      return {
        kind: "barrage",
        points: barrageTargets(first.y, "blue"),
        inner: 0,
        outer: barrage.radius,
        label: `${barrage.shells.length} barrage shells`,
      } as const;
    case "musketeer":
      return {
        kind: "lane",
        x: first.x,
        start: first.y - sniper.minimum,
        end: Math.max(0, first.y - sniper.maximum),
        halfWidth: sniper.halfWidth,
        label: `${sniper.rounds} sniper shots past ${sniper.minimum} tiles`,
      } as const;
  }
}

// All guides live on the arena floor. One batch per layer, even for the
// nine-shell barrage. The formation array is retained while aim is stationary.
export class EvolutionGuide {
  readonly object = new T.Group();
  private matrix = new T.Matrix4();
  private points?: readonly Point[];
  private card?: Card;
  private version = 0;
  private fill = this.layer(new T.CircleGeometry(1, 48), 0.16);
  private band = this.layer(
    new T.RingGeometry(
      powerShot.threshold / powerShot.range(CARD_MAP.archers.range),
      1,
      64,
    ),
    0.17,
  );
  private spears = this.layer(
    new T.RingGeometry(rageSpear.minimum / rageSpear.range, 1, 64),
    0.17,
  );
  private edge = this.layer(new T.RingGeometry(0.955, 1, 64), 0.87);
  private marks = this.layer(new T.PlaneGeometry(), 0.93);
  private lane = this.layer(new T.PlaneGeometry(), 0.18);
  private guide?: ReturnType<typeof aimGuide>;
  // Put the label above the closest row of circles. The sniper lane
  // leaves room immediately above the troop for the usual label.
  labelY?: number;

  constructor() {
    this.object.visible = false;
    this.object.rotation.x = -Math.PI / 2;
    this.object.position.set(-9, 0.26, -16);
  }

  private layer(geometry: T.BufferGeometry, opacity: number) {
    const material = new T.MeshBasicMaterial({
      color: 0xffdf77,
      transparent: true,
      opacity,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      toneMapped: false,
    });
    const mesh = new T.InstancedMesh(
      geometry,
      material,
      Math.max(2 * barrage.shells.length, 3 + Math.ceil(sniper.maximum / 2)),
    );
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.object.add(mesh);
    return mesh;
  }

  private add(layer: T.InstancedMesh, x: number, y: number, w: number, h = w) {
    this.matrix.makeScale(w, h, 1).setPosition(x, -y, 0);
    layer.setMatrixAt(layer.count++, this.matrix);
    layer.instanceMatrix.needsUpdate = true;
  }

  show(card?: Card, points?: readonly Point[], version = 0) {
    if (
      points === this.points &&
      this.card === card &&
      this.version === version
    )
      return this.guide;
    this.card = card;
    this.version = version;
    this.points = points;
    const guide = (this.guide =
      card && points ? aimGuide(card, points, version) : undefined);
    this.labelY =
      guide && guide.kind !== "lane"
        ? Math.max(...guide.points.map((p) => p.y)) - guide.outer - 0.55
        : undefined;
    this.object.visible = !!guide;
    if (!guide) return;
    for (const mesh of [
      this.fill,
      this.band,
      this.spears,
      this.edge,
      this.marks,
      this.lane,
    ])
      mesh.count = 0;
    if (guide.kind === "lane") {
      const { x, start, end, halfWidth } = guide;
      const center = (start + end) / 2,
        length = start - end;
      this.add(this.lane, x, center, halfWidth * 2, length);
      for (const sign of [-1, 1])
        this.add(this.marks, x + sign * halfWidth, center, 0.13, length);
      this.add(this.marks, x, start, halfWidth * 2, 0.12);
      for (let y = start - 1; y > end + 0.4; y -= 2)
        this.add(this.marks, x, y, 0.12, 0.66);
    } else {
      const layer =
        guide.kind === "spear"
          ? this.spears
          : guide.inner
            ? this.band
            : this.fill;
      for (const { x, y } of guide.points) {
        this.add(layer, x, y, guide.outer);
        this.add(this.edge, x, y, guide.outer);
        if (guide.inner) this.add(this.edge, x, y, guide.inner);
        if (guide.kind === "barrage") {
          this.add(this.marks, x, y, 0.7, 0.14);
          this.add(this.marks, x, y, 0.14, 0.7);
        }
      }
    }
    return guide;
  }

  dispose() {
    for (const mesh of [
      this.fill,
      this.band,
      this.spears,
      this.edge,
      this.marks,
      this.lane,
    ]) {
      mesh.material.dispose();
      mesh.dispose();
    }
    this.object.clear();
  }
}
