export interface CoverConfig {
  columns: number;
  columnWidth: number;
  surfaceY: number;
}

/**
 * Simulates the water and snow that collect inside dug holes of a heightmap.
 *
 * `floors[c]` is the y of the ground in column c (y grows downward). Water sits
 * on top of snow, snow sits on top of the floor:
 *   snowTop(c)  = floors[c] - snow[c]
 *   waterTop(c) = snowTop(c) - water[c]
 * Columns whose floor is at or above the grass line (surfaceY + 2) are undug.
 * The game owns `floors`; this module never modifies it.
 */
export class GroundCover {
  readonly water: Float32Array;
  readonly snow: Float32Array;

  private readonly cols: number;
  private readonly columnWidth: number;
  private readonly undugY: number;
  private readonly delta: Float32Array;
  private readonly scratchIdx: Int32Array;

  constructor(cfg: CoverConfig) {
    this.cols = cfg.columns;
    this.columnWidth = cfg.columnWidth;
    this.undugY = cfg.surfaceY + 2;
    this.water = new Float32Array(cfg.columns);
    this.snow = new Float32Array(cfg.columns);
    this.delta = new Float32Array(cfg.columns);
    this.scratchIdx = new Int32Array(cfg.columns);
  }

  reset(): void {
    this.water.fill(0);
    this.snow.fill(0);
  }

  isUndug(floors: ArrayLike<number>, c: number): boolean {
    return floors[c] <= this.undugY;
  }

  rain(floors: ArrayLike<number>, rate: number, dtMs: number): void {
    const add = (rate * dtMs) / 1000;
    if (!(add > 0)) return;
    for (let c = 0; c < this.cols; c++) {
      if (floors[c] > this.undugY) this.water[c] += add;
    }
  }

  snowfall(floors: ArrayLike<number>, rate: number, dtMs: number): void {
    const add = (rate * dtMs) / 1000;
    if (!(add > 0)) return;
    for (let c = 0; c < this.cols; c++) {
      const floor = floors[c];
      if (floor <= this.undugY) {
        this.snow[c] = 0;
        continue;
      }
      const cap = floor - this.undugY;
      let next = this.snow[c] + add;
      if (next > cap) next = cap;
      if (next < 0) next = 0;
      this.snow[c] = next;
    }
  }

  flow(floors: ArrayLike<number>, dtMs: number): void {
    let remaining = dtMs;
    if (!(remaining > 0)) return;
    while (remaining > 1e-9) {
      const step = remaining > 16 ? 16 : remaining;
      this.flowStep(floors, step);
      remaining -= step;
    }
  }

  private flowStep(floors: ArrayLike<number>, stepMs: number): void {
    const cols = this.cols;
    const water = this.water;
    const snow = this.snow;
    const delta = this.delta;
    for (let i = 0; i < cols; i++) delta[i] = 0;

    const k = stepMs >= 60 ? 1 : stepMs / 60;

    for (let i = 0; i < cols - 1; i++) {
      const ti = floors[i] - snow[i] - water[i];
      const tj = floors[i + 1] - snow[i + 1] - water[i + 1];
      if (ti < tj) {
        if (water[i] > 0) {
          const diff = tj - ti;
          let move = water[i] < diff * 0.5 ? water[i] : diff * 0.5;
          move *= k;
          if (move > 0) {
            delta[i] -= move;
            delta[i + 1] += move;
          }
        }
      } else if (tj < ti) {
        if (water[i + 1] > 0) {
          const diff = ti - tj;
          let move = water[i + 1] < diff * 0.5 ? water[i + 1] : diff * 0.5;
          move *= k;
          if (move > 0) {
            delta[i + 1] -= move;
            delta[i] += move;
          }
        }
      }
    }

    for (let i = 0; i < cols; i++) {
      let w = water[i] + delta[i];
      if (w < 0) w = 0;
      if (floors[i] <= this.undugY) w = 0;
      water[i] = w;
    }
  }

  evaporate(rate: number, dtMs: number): void {
    const sub = (rate * dtMs) / 1000;
    if (!(sub > 0)) return;
    for (let c = 0; c < this.cols; c++) {
      const w = this.water[c] - sub;
      this.water[c] = w > 0 ? w : 0;
    }
  }

  melt(rate: number, dtMs: number): void {
    const sub = (rate * dtMs) / 1000;
    if (!(sub > 0)) return;
    for (let c = 0; c < this.cols; c++) {
      const s = this.snow[c] - sub;
      this.snow[c] = s > 0 ? s : 0;
    }
  }

  scoopWater(c: number, amount: number, radius: number): number {
    return this.removeDeepest(this.water, c, amount, radius);
  }

  clearSnow(c: number, amount: number, radius: number): number {
    return this.removeDeepest(this.snow, c, amount, radius);
  }

  private removeDeepest(arr: Float32Array, c: number, amount: number, radius: number): number {
    if (!(amount > 0)) return 0;
    const cols = this.cols;
    let lo = c - radius;
    let hi = c + radius;
    if (lo < 0) lo = 0;
    if (hi > cols - 1) hi = cols - 1;
    if (lo > hi) return 0;

    const idx = this.scratchIdx;
    let n = 0;
    for (let i = lo; i <= hi; i++) idx[n++] = i;

    let remaining = amount;
    let removed = 0;
    while (remaining > 1e-9 && n > 0) {
      let best = 0;
      for (let j = 1; j < n; j++) {
        if (arr[idx[j]] > arr[idx[best]]) best = j;
      }
      const bi = idx[best];
      if (arr[bi] <= 0) break;
      const take = arr[bi] < remaining ? arr[bi] : remaining;
      arr[bi] -= take;
      if (arr[bi] < 0) arr[bi] = 0;
      removed += take;
      remaining -= take;
      idx[best] = idx[n - 1];
      n--;
    }
    return removed;
  }

  waterAtX(x: number): number {
    let c = Math.round(x / this.columnWidth);
    if (c < 0) c = 0;
    if (c > this.cols - 1) c = this.cols - 1;
    return this.water[c];
  }

  snowAtX(x: number): number {
    let c = Math.round(x / this.columnWidth);
    if (c < 0) c = 0;
    if (c > this.cols - 1) c = this.cols - 1;
    return this.snow[c];
  }

  topY(floors: ArrayLike<number>, c: number): number {
    return floors[c] - this.snow[c] - this.water[c];
  }

  totalWater(): number {
    let total = 0;
    for (let c = 0; c < this.cols; c++) total += this.water[c];
    return total;
  }

  totalSnow(): number {
    let total = 0;
    for (let c = 0; c < this.cols; c++) total += this.snow[c];
    return total;
  }

  toSave(): { water: number[]; snow: number[] } {
    const water = new Array<number>(this.cols);
    const snow = new Array<number>(this.cols);
    for (let c = 0; c < this.cols; c++) {
      water[c] = Math.round(this.water[c] * 10) / 10;
      snow[c] = Math.round(this.snow[c] * 10) / 10;
    }
    return { water, snow };
  }

  restore(data: unknown): void {
    if (!data || typeof data !== 'object') {
      this.reset();
      return;
    }
    const d = data as { water?: unknown; snow?: unknown };
    const w = d.water;
    const s = d.snow;
    if (
      !Array.isArray(w) ||
      !Array.isArray(s) ||
      w.length !== this.cols ||
      s.length !== this.cols
    ) {
      this.reset();
      return;
    }
    for (let c = 0; c < this.cols; c++) {
      let wv = Number(w[c]);
      let sv = Number(s[c]);
      if (!isFinite(wv) || wv < 0) wv = 0;
      if (!isFinite(sv) || sv < 0) sv = 0;
      this.water[c] = wv;
      this.snow[c] = sv;
    }
  }
}
