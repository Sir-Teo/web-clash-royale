import extra from "./apk-extra-profiles.json" with { type: "json" };
import type { Entity } from "./battle-core";
import body from "./apk-body-settings.json" with { type: "json" };

const emptyCoordinates = new Float64Array(0);
const emptyMask = new Uint32Array(0);
const emptyCells = new Int8Array(0);
const mass: Readonly<Record<string, number>> = Object.assign(Object.create(null), body.mass,
  Object.fromEntries(Object.entries(extra.bodies).map(([id, b]) => [id, b.mass])));

const cell = (n: number) => n <= 0 ? 0 : n >= 31 ? 31 : n | 0;
const boundX = (x: number) => x < 0.5 ? 0.5 : x > 17.5 ? 17.5 : x;
const boundY = (y: number) => y < 0.6 ? 0.6 : y > 31.4 ? 31.4 : y;

// Keep the existing total overlap correction. Split it by inverse mass
// before clamping, so a heavy body yields less. This is a browser solver,
// independent of resistance to projectile knockback.
function resolveContact(
  a: Entity, b: Entity, dx: number, dy: number, min: number, d: number, weighted: boolean,
  ms: Uint8Array, i: number, j: number,
) {
  const push = (min - d) * 0.18;
  if (d <= 0.001) {
    const axis = (a.id ^ b.id) & 1;
    dx = axis * push;
    dy = (1 - axis) * push;
  } else if (weighted) {
    const scale = push / d;
    dx *= scale;
    dy *= scale;
  } else {
    dx = (dx / d) * push;
    dy = (dy / d) * push;
  }
  let shareA = 1, shareB = 1;
  if (weighted) {
    const ma = ms[i] ||= mass[a.card];
    const mb = ms[j] ||= mass[b.card];
    const factor = 2 / (ma + mb);
    shareA = mb * factor;
    shareB = ma * factor;
  }
  a.x = boundX(a.x + dx * shareA);
  a.y = boundY(a.y + dy * shareA);
  b.x = boundX(b.x - dx * shareB);
  b.y = boundY(b.y - dy * shareB);
}

/** Reuse the same scratch space for ground and air, in entity order. */
export class TroopSeparation {
  private sepX = emptyCoordinates;
  private sepY = emptyCoordinates;
  private sepR = emptyCoordinates;
  private masses = new Uint8Array(0);
  private sepXMask = emptyMask;
  private sepYMask = emptyMask;
  private sepCellX = emptyCells;
  private sepCellY = emptyCells;

  // Distances are bounded by the arena. Retain Math.hypot rounding in old replays.
  resolve(
    group: Entity[],
    len: number,
    nativeArmy: true | undefined,
    weighted: boolean,
  ) {
    if (len > this.sepX.length) {
      let cap = this.sepX.length || 16;
      while (cap < len) cap *= 2;
      this.sepX = new Float64Array(cap);
      this.sepY = new Float64Array(cap);
      this.sepR = new Float64Array(cap);
      this.masses = new Uint8Array(cap);
    }
    const xs = this.sepX;
    const ys = this.sepY;
    const rs = this.sepR;
    const ms = this.masses;
    // Zero marks an unread mass. Resolve only on contact, at most once per body.
    let maxR = 0;
    let minR = Infinity;
    if (len >= 20) {
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      for (let i = 0; i < len; i++) {
        const e = group[i];
        const x = e.x;
        const y = e.y;
        const r = e.radius;
        xs[i] = x;
        ys[i] = y;
        rs[i] = r;
        ms[i] = 0;
        if (r > maxR) maxR = r;
        if (r < minR) minR = r;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const words = (len + 31) >>> 5;
      const maskSize = words << 5;
      if (this.sepXMask.length < maskSize) {
        this.sepCellX = new Int8Array(maskSize);
        this.sepCellY = new Int8Array(maskSize);
        this.sepXMask = new Uint32Array(maskSize);
        this.sepYMask = new Uint32Array(maskSize);
      } else {
        this.sepXMask.fill(0, 0, maskSize);
        this.sepYMask.fill(0, 0, maskSize);
      }
      const uniform = minR === maxR;
      const uniformMin = (maxR + maxR) * 0.86;
      const maxPad = uniformMin + 1e-9;
      // Guarantee padX, padY <= 0.99 so every query spans at most 3 adjacent buckets
      // (x0, (x0+x1)>>1, x1) with zero inner bucket loops or occupancy bitmasks.
      const xOrigin = minX - maxPad;
      const yOrigin = minY - maxPad;
      const maxScale = 0.99 / Math.max(maxPad, 0.05);
      const xScale = Math.min(
        31 / Math.max(maxX - minX + maxPad * 2, 0.001),
        maxScale,
      );
      const yScale = Math.min(
        31 / Math.max(maxY - minY + maxPad * 2, 0.001),
        maxScale,
      );
      const xMask = this.sepXMask;
      const yMask = this.sepYMask;
      const cellX = this.sepCellX;
      const cellY = this.sepCellY;
      for (let i = 0; i < len; i++) {
        const cx = cell((xs[i] - xOrigin) * xScale);
        const cy = cell((ys[i] - yOrigin) * yScale);
        cellX[i] = cx;
        cellY[i] = cy;
        const off = (i >>> 5) << 5;
        const bit = 1 << (i & 31);
        xMask[off + cx] |= bit;
        yMask[off + cy] |= bit;
      }
      for (let i = 0; i < len - 1; i++) {
        const ar = rs[i];
        const arMaxMin = uniform ? uniformMin : (ar + maxR) * 0.86;
        const pad = arMaxMin + 1e-9;
        const padX = pad * xScale;
        const padY = pad * yScale;
        let ax = xs[i];
        let ay = ys[i];
        const a = group[i];
        const fax = (ax - xOrigin) * xScale;
        const fay = (ay - yOrigin) * yScale;
        let x0 = cell(fax - padX);
        let x1 = cell(fax + padX);
        let xMid = (x0 + x1) >> 1;
        let y0 = cell(fay - padY);
        let y1 = cell(fay + padY);
        let yMid = (y0 + y1) >> 1;
        const nextI = i + 1;
        const startWord = nextI >>> 5;
        let wordMask = ~0 << (nextI & 31);
        for (let w = startWord; w < words; w++) {
          const off = w << 5;
          const ym =
            (yMask[off + y0] | yMask[off + yMid] | yMask[off + y1]) & wordMask;
          wordMask = -1;
          if (ym === 0) continue;
          let bits =
            ym & (xMask[off + x0] | xMask[off + xMid] | xMask[off + x1]);
          while (bits !== 0) {
            const lowest = bits & -bits;
            const tz = 31 - Math.clz32(lowest);
            bits ^= lowest;
            const j = off + tz;
            const bx = xs[j];
            const dxRaw = ax - bx;
            if (dxRaw >= arMaxMin || dxRaw <= -arMaxMin) continue;
            const by = ys[j];
            const dyRaw = ay - by;
            if (dyRaw >= arMaxMin || dyRaw <= -arMaxMin) continue;
            const min = uniform ? uniformMin : (ar + rs[j]) * 0.86;
            const squared = dxRaw * dxRaw + dyRaw * dyRaw;
            if (squared > min * min * (1 + 1e-12)) continue;
            const d = weighted ? Math.sqrt(squared) : Math.hypot(dxRaw, dyRaw);
            if (d < min && (d > 0.001 || nativeArmy)) {
              const b = group[j];
              resolveContact(a, b, dxRaw, dyRaw, min, d, weighted, ms, i, j);
              ax = a.x;
              ay = a.y;
              xs[j] = b.x;
              ys[j] = b.y;
              const ncxJ = cell((b.x - xOrigin) * xScale);
              const ocxJ = cellX[j];
              if (ncxJ !== ocxJ) {
                xMask[off + ocxJ] ^= lowest;
                xMask[off + ncxJ] |= lowest;
                cellX[j] = ncxJ;
              }
              const ncyJ = cell((b.y - yOrigin) * yScale);
              const ocyJ = cellY[j];
              if (ncyJ !== ocyJ) {
                yMask[off + ocyJ] ^= lowest;
                yMask[off + ncyJ] |= lowest;
                cellY[j] = ncyJ;
              }
              const nfax = (ax - xOrigin) * xScale;
              const nfay = (ay - yOrigin) * yScale;
              const nx0 = cell(nfax - padX);
              const nx1 = cell(nfax + padX);
              const ny0 = cell(nfay - padY);
              const ny1 = cell(nfay + padY);
              if (nx0 !== x0 || nx1 !== x1 || ny0 !== y0 || ny1 !== y1) {
                x0 = nx0;
                x1 = nx1;
                xMid = (nx0 + nx1) >> 1;
                y0 = ny0;
                y1 = ny1;
                yMid = (ny0 + ny1) >> 1;
                bits =
                  tz < 31
                    ? (xMask[off + x0] | xMask[off + xMid] | xMask[off + x1]) &
                      (yMask[off + y0] | yMask[off + yMid] | yMask[off + y1]) &
                      (~0 << (tz + 1))
                    : 0;
              }
            }
          }
        }
      }
      return;
    }
    for (let i = 0; i < len; i++) {
      const e = group[i];
      const r = e.radius;
      xs[i] = e.x;
      ys[i] = e.y;
      rs[i] = r;
      ms[i] = 0;
      if (r > maxR) maxR = r;
      if (r < minR) minR = r;
    }
    const uniform = minR === maxR;
    const uniformMin = (maxR + maxR) * 0.86;
    for (let i = 0; i < len - 1; i++) {
      const ar = rs[i];
      const arMaxMin = uniform ? uniformMin : (ar + maxR) * 0.86;
      let ax = xs[i];
      let ay = ys[i];
      const a = group[i];
      for (let j = i + 1; j < len; j++) {
        const bx = xs[j];
        const dxRaw = ax - bx;
        if (dxRaw >= arMaxMin || dxRaw <= -arMaxMin) continue;
        const by = ys[j];
        const dyRaw = ay - by;
        if (dyRaw >= arMaxMin || dyRaw <= -arMaxMin) continue;
        const min = uniform ? uniformMin : (ar + rs[j]) * 0.86;
        const squared = dxRaw * dxRaw + dyRaw * dyRaw;
        if (squared > min * min * (1 + 1e-12)) continue;
        const d = weighted ? Math.sqrt(squared) : Math.hypot(dxRaw, dyRaw);
        if (d < min && (d > 0.001 || nativeArmy)) {
          const b = group[j];
          resolveContact(a, b, dxRaw, dyRaw, min, d, weighted, ms, i, j);
          ax = a.x;
          ay = a.y;
          xs[j] = b.x;
          ys[j] = b.y;
        }
      }
    }
  }
}
