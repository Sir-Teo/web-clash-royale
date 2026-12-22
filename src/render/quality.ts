/** Schedule against a stable timeline instead of drifting with each RAF. */
export class FramePacer {
  private next = 0;
  private fps = 0;

  reset(now: number) {
    this.next = now;
    this.fps = 0;
  }

  ready(now: number, fps: number): boolean {
    const interval = 1000 / fps;
    if (fps !== this.fps) {
      this.fps = fps;
      this.next = now;
    }
    if (now + 1.5 < this.next) return false;
    this.next =
      now - this.next >= interval ? now + interval : this.next + interval;
    return true;
  }
}

// Two device pixels per CSS pixel on a phone match the detail in its 1024px
// sheets. Tablets already reach that detail at a lower ratio, so an area limit
// spends their fill rate and memory no further.
const DETAIL_RATIO = 2;
const TOUCH_PIXELS = 2_200_000;
const PATIENCE = 10;

/** Presentation budgets; simulation and authored animation clocks stay independent. */
export class RenderQuality {
  private highFrameRate: boolean;
  get targetFps() { return this.highFrameRate ? 60 : 30; }

  setHighFrameRate(enabled: boolean) {
    if (enabled === this.highFrameRate) return;
    this.highFrameRate = enabled;
    this.slow = this.fast = this.cooldown = 0;
    this.ceiling = Infinity;
    this.patience = PATIENCE;
  }

  private densityLimit!: number;
  private areaLimit = Infinity;
  get maximumRatio() { return Math.min(this.densityLimit, this.areaLimit); }
  minimumRatio!: number;
  readonly textureLimit: number;
  private slow = 0;
  private fast = 0;
  private cooldown = 0;
  // The ratio that last proved too slow, and the good seconds before retrying it.
  private ceiling = Infinity;
  private patience = PATIENCE;

  constructor(
    readonly mobile: boolean,
    deviceRatio: number,
  ) {
    this.highFrameRate = !mobile;
    this.limitDensity(deviceRatio);
    this.textureLimit = mobile ? 1024 : Infinity;
  }

  private limitDensity(deviceRatio: number) {
    const ratio =
      Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1;
    this.densityLimit = Math.min(ratio, DETAIL_RATIO);
    this.minimumRatio = Math.min(this.densityLimit, this.mobile ? 0.65 : 0.625);
  }

  /** Returns the ratio to use after a page zoom or a move to another display. */
  setDeviceRatio(deviceRatio: number, current: number) {
    const full = current >= this.maximumRatio;
    this.limitDensity(deviceRatio);
    return full ? this.maximumRatio : Math.min(current, this.maximumRatio);
  }

  /** Returns the ratio to use for a canvas of this size in CSS pixels. */
  resize(width: number, height: number, current: number) {
    const full = current >= this.maximumRatio;
    if (this.mobile)
      this.areaLimit = Math.max(1, Math.sqrt(TOUCH_PIXELS / (width * height)));
    return full ? this.maximumRatio : Math.min(current, this.maximumRatio);
  }

  private reduce(current: number, next: number) {
    this.patience = current >= this.ceiling ? Math.min(80, this.patience * 2) : PATIENCE;
    this.ceiling = current;
    this.slow = this.fast = 0;
    this.cooldown = 2;
    return Math.max(this.minimumRatio, next);
  }

  sample(fps: number, active: boolean, current: number): number {
    if (!active || !Number.isFinite(fps) || fps <= 0) {
      this.slow = this.fast = this.cooldown = 0;
      return current;
    }
    // Recover quickly from an overloaded phone, including during a cooldown.
    // Halving the ratio removes three quarters of the pixels. A loading hitch
    // then costs less sharpness than dropping straight to the minimum.
    if (fps < this.targetFps * 0.55 && current > this.minimumRatio)
      return this.reduce(current, current / 2);
    if (this.cooldown > 0) {
      this.cooldown--;
      return current;
    }
    this.slow = fps < this.targetFps * 0.85 ? this.slow + 1 : 0;
    this.fast = fps >= this.targetFps * 0.95 ? this.fast + 1 : 0;
    if (this.slow >= 2 && current > this.minimumRatio)
      return this.reduce(current, current - (current > 1 ? 0.5 : 0.25));
    if (current < this.maximumRatio) {
      const next = Math.min(this.maximumRatio, current + 0.25);
      // Climb quickly to where the device last kept up. Trying the ratio that
      // failed takes longer after each failure, so the image does not pulse.
      if (this.fast >= (next < this.ceiling ? 3 : this.patience)) {
        this.slow = this.fast = 0;
        this.cooldown = 1;
        return next;
      }
    }
    // Holding the ratio that failed shows that the slowdown was temporary.
    if (current >= this.ceiling && this.fast >= 20) {
      this.ceiling = Infinity;
      this.patience = PATIENCE;
    }
    return current;
  }
}
