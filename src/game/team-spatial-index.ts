import type { Entity } from "./battle-core";

// A display-only battle never steps. Share zero-length placeholders until
// simulation starts, and build the sorted columns only for dense targeting.
const emptyPosition = new Float64Array(0);
const emptyFlags = new Uint8Array(0);
const emptySlot = new Int32Array(0);
const emptyColumn = new Int8Array(0);

export class TeamSpatialIndex {
  minX = Infinity;
  minY = Infinity;
  maxX = -Infinity;
  maxY = -Infinity;
  maxRadius = 0;
  x = emptyPosition;
  y = emptyPosition;
  radius = emptyPosition;
  flags = emptyFlags;
  colBuilt = false;
  colOccCount = 0;
  colStart = emptySlot;
  colOcc = emptyColumn;
  colLowerBound = emptyColumn;
  colX = emptyPosition;
  colY = emptyPosition;
  colR = emptyPosition;
  colFlags = emptyFlags;
  colSlot = emptySlot;
  slotPos = emptySlot;
  colIdx = emptyColumn;

  grow(minSize: number, preserve = false) {
    let capacity = this.x.length || 32;
    while (capacity < minSize) capacity *= 2;
    const x = new Float64Array(capacity);
    const y = new Float64Array(capacity);
    const radius = new Float64Array(capacity);
    const flags = new Uint8Array(capacity);
    // Mid-tick spawns preserve earlier slots. A fresh tick rewrites them all.
    if (preserve) {
      x.set(this.x);
      y.set(this.y);
      radius.set(this.radius);
      flags.set(this.flags);
    }
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.flags = flags;
    this.colBuilt = false;
  }

  append(slot: number, entity: Entity, flags: number) {
    if (slot >= this.x.length) this.grow(slot + 1, true);
    this.x[slot] = entity.x;
    this.y[slot] = entity.y;
    this.radius[slot] = entity.radius;
    this.flags[slot] = flags;
    if (entity.radius > this.maxRadius) this.maxRadius = entity.radius;
    if (entity.hp > 0) {
      if (entity.x < this.minX) this.minX = entity.x;
      if (entity.x > this.maxX) this.maxX = entity.x;
      if (entity.y < this.minY) this.minY = entity.y;
      if (entity.y > this.maxY) this.maxY = entity.y;
      this.colBuilt = false;
    } else if (this.colBuilt) {
      this.slotPos[slot] = -1;
      this.colIdx[slot] = -1;
    }
  }

  markDead(slot: number) {
    this.flags[slot] |= 4;
    if (!this.colBuilt) return;
    const pos = this.slotPos[slot];
    if (pos >= 0) {
      this.colFlags[pos] |= 4;
      this.slotPos[slot] = -1;
    }
  }

  refresh(entities: Entity[]) {
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      const ex = e.x,
        ey = e.y;
      this.x[i] = ex;
      this.y[i] = ey;
      if (e.hp > 0) {
        if (ex < minX) minX = ex;
        if (ex > maxX) maxX = ex;
        if (ey < minY) minY = ey;
        if (ey > maxY) maxY = ey;
      }
    }
    this.minX = minX;
    this.maxX = maxX;
    this.minY = minY;
    this.maxY = maxY;
    this.colBuilt = false;
  }

  move(slot: number, ex: number, ey: number) {
    this.x[slot] = ex;
    this.y[slot] = ey;
    if (ex < this.minX) this.minX = ex;
    if (ex > this.maxX) this.maxX = ex;
    if (ey < this.minY) this.minY = ey;
    if (ey > this.maxY) this.maxY = ey;
    if (!this.colBuilt) return;
    const pos = this.slotPos[slot];
    if (pos < 0) return;
    const c = ex <= 0 ? 0 : ex >= 18 ? 35 : (ex * 2) | 0;
    if (c !== this.colIdx[slot]) {
      this.colBuilt = false;
      return;
    }
    const colX = this.colX,
      colY = this.colY,
      colR = this.colR,
      colFlags = this.colFlags,
      colSlot = this.colSlot,
      slotPos = this.slotPos;
    const s = this.colStart[c],
      end = this.colStart[c + 1];
    colX[pos] = ex;
    colY[pos] = ey;
    if ((pos > s && colY[pos - 1] > ey) || (pos + 1 < end && colY[pos + 1] < ey)) {
      const r = colR[pos],
        f = colFlags[pos];
      let p = pos;
      while (p > s && colY[p - 1] > ey) {
        const os = colSlot[p - 1];
        colX[p] = colX[p - 1];
        colY[p] = colY[p - 1];
        colR[p] = colR[p - 1];
        colFlags[p] = colFlags[p - 1];
        colSlot[p] = os;
        slotPos[os] = p;
        p--;
      }
      while (p + 1 < end && colY[p + 1] < ey) {
        const os = colSlot[p + 1];
        colX[p] = colX[p + 1];
        colY[p] = colY[p + 1];
        colR[p] = colR[p + 1];
        colFlags[p] = colFlags[p + 1];
        colSlot[p] = os;
        slotPos[os] = p;
        p++;
      }
      colX[p] = ex;
      colY[p] = ey;
      colR[p] = r;
      colFlags[p] = f;
      colSlot[p] = slot;
      slotPos[slot] = p;
    }
  }

  buildColumns(len: number) {
    if (!this.colStart.length) {
      this.colStart = new Int32Array(37);
      this.colOcc = new Int8Array(36);
      this.colLowerBound = new Int8Array(36);
    }
    if (this.colX.length < len) {
      const capacity = this.x.length;
      this.colX = new Float64Array(capacity);
      this.colY = new Float64Array(capacity);
      this.colR = new Float64Array(capacity);
      this.colFlags = new Uint8Array(capacity);
      this.colSlot = new Int32Array(capacity);
      this.slotPos = new Int32Array(capacity);
      this.colIdx = new Int8Array(capacity);
    }
    const xs = this.x;
    const ys = this.y;
    const rs = this.radius;
    const flags = this.flags;
    const colStart = this.colStart;
    const occCols = this.colOcc;
    const lowerBound = this.colLowerBound;
    const colX = this.colX;
    const colY = this.colY;
    const colR = this.colR;
    const colFlags = this.colFlags;
    const colSlot = this.colSlot;
    const slotPos = this.slotPos;
    const colIdx = this.colIdx;
    // Count into the next boundary. After the prefix sum, scattering advances
    // each write cursor to the column end, leaving all 37 offsets in place.
    colStart.fill(0);
    for (let i = 0; i < len; i++) {
      if ((flags[i] & 4) !== 0) {
        colIdx[i] = -1;
        slotPos[i] = -1;
        continue;
      }
      const x = xs[i];
      const c = x <= 0 ? 0 : x >= 18 ? 35 : (x * 2) | 0;
      colIdx[i] = c;
      colStart[c + 1]++;
    }
    let off = 0;
    let occCount = 0;
    for (let c = 0; c < 36; c++) {
      // Index of the first occupied column at or to the right of c.
      lowerBound[c] = occCount;
      const cnt = colStart[c + 1];
      colStart[c + 1] = off;
      if (cnt > 0) {
        occCols[occCount++] = c;
        off += cnt;
      }
    }
    for (let i = 0; i < len; i++) {
      const c = colIdx[i];
      if (c < 0) continue;
      const p = colStart[c + 1]++;
      colX[p] = xs[i];
      colY[p] = ys[i];
      colR[p] = rs[i];
      colFlags[p] = flags[i];
      colSlot[p] = i;
      slotPos[i] = p;
    }
    for (let o = 0; o < occCount; o++) {
      const c = occCols[o];
      const s = colStart[c];
      const e = colStart[c + 1];
      for (let a = s + 1; a < e; a++) {
        const ky = colY[a];
        if (ky >= colY[a - 1]) continue;
        const kx = colX[a],
          kr = colR[a],
          kf = colFlags[a],
          ks = colSlot[a];
        let b = a - 1;
        while (b >= s && colY[b] > ky) {
          const bs = colSlot[b];
          colX[b + 1] = colX[b];
          colY[b + 1] = colY[b];
          colR[b + 1] = colR[b];
          colFlags[b + 1] = colFlags[b];
          colSlot[b + 1] = bs;
          slotPos[bs] = b + 1;
          b--;
        }
        colX[b + 1] = kx;
        colY[b + 1] = ky;
        colR[b + 1] = kr;
        colFlags[b + 1] = kf;
        colSlot[b + 1] = ks;
        slotPos[ks] = b + 1;
      }
    }
    this.colOccCount = occCount;
    this.colBuilt = true;
  }
}
