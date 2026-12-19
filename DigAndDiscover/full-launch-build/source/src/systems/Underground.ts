import { mulberry32, pick, range, type Rng } from '../core/Random';
import type { CraterPart, LayerBand } from './ExcavationSystem';

/**
 * What is buried in a deposit besides the random rocks (December 2026 update):
 *
 * - OBSTACLES: big boulders and old junk (tyres, wheel rims, car doors, engine blocks, broken columns). They block the
 *   columns under them: the ground there cannot be dug past their top until they are broken with several hits.
 * - POCKETS: hidden rich pockets. A swing that opens one turns up a better rock there. Scanners show where they are.
 *
 * Everything is generated from the deposit number, so a reload rebuilds the same layout; only which obstacles are
 * broken and which pockets are taken is saved. Pure logic: no Phaser.
 */
export type ObstacleKind = 'boulder' | 'tire' | 'wheel' | 'door' | 'engine' | 'column';

/** Width / height of each kind (the painted art has the same proportions). */
export const OBSTACLE_ASPECT: Record<ObstacleKind, number> = {
  boulder: 1.45, tire: 2.2, wheel: 1.15, door: 1.9, engine: 1.35, column: 2.6,
};

/** Junk that goes into the Junk collection when broken (boulders are only rock). */
export const OBSTACLE_JUNK: Partial<Record<ObstacleKind, string>> = {
  tire: 'ob-old-tire', wheel: 'ob-wheel-rim', door: 'ob-car-door', engine: 'ob-engine-block', column: 'ob-ruin-column',
};

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  layer: number;
  /** Centre and half sizes in field units (an ellipse is the collision shape). */
  x: number;
  y: number;
  rx: number;
  ry: number;
  hp: number;
  maxHp: number;
  /** Art variant. */
  seed: number;
  broken: boolean;
}

export interface Pocket {
  id: number;
  layer: number;
  x: number;
  y: number;
  /** Rarity index of the rock inside (1 uncommon ... 4 legendary, see data/rarities). */
  tier: number;
  taken: boolean;
}

export interface UndergroundSave {
  deposit: number;
  broken: number[];
  taken: number[];
}

/** Kinds per layer index (weights by repetition). Later layers are only stone; the ruins have their columns. */
const KINDS_BY_LAYER: ObstacleKind[][] = [
  ['tire', 'wheel', 'boulder', 'tire'],
  ['tire', 'wheel', 'door', 'boulder'],
  ['door', 'engine', 'boulder', 'wheel'],
  ['boulder', 'boulder', 'engine'],
  ['boulder'],
  ['boulder'],
  ['column', 'column', 'boulder'],
  ['boulder'],
  ['boulder'],
  ['boulder'],
];

/** Pocket rarity weights [uncommon, rare, epic, legendary] by depth (index = layer, clamped). */
const POCKET_TIERS: ReadonlyArray<readonly [number, number, number, number]> = [
  [60, 35, 5, 0],
  [45, 42, 12, 1],
  [30, 45, 21, 4],
  [20, 45, 28, 7],
  [10, 42, 36, 12],
];

export const UNDERGROUND_CONFIG = {
  /** Obstacles stay inside this distance from the middle of the pit (narrow phones see about +-240). */
  spreadX: 250,
  /** Pockets spread a little wider. */
  pocketSpreadX: 290,
  /** Nothing is buried in the first few metres: the first minutes stay simple. */
  firstDepth: 230,
  pocketRadius: 24,
};

export class Underground {
  obstacles: Obstacle[] = [];
  pockets: Pocket[] = [];
  deposit = 0;
  /** Off in the dream (the tutorial stays simple). */
  enabled = true;

  /** Rebuilds the layout of a deposit (everything whole and untouched). */
  generate(deposit: number, bands: readonly LayerBand[], width: number): void {
    this.deposit = deposit;
    this.obstacles = [];
    this.pockets = [];
    const rng = mulberry32(0x5eed + deposit * 7919);
    const mid = width / 2;
    const C = UNDERGROUND_CONFIG;
    let id = 1;
    for (const band of bands) {
      const i = band.index;
      const kinds = KINDS_BY_LAYER[Math.min(i, KINDS_BY_LAYER.length - 1)];
      const count = (i === 0 ? 1 : i < 3 ? 2 : 3) + (rng() < 0.35 ? 1 : 0);
      for (let n = 0; n < count; n++) {
        const kind = pick(rng, kinds);
        const w = range(rng, 150, kind === 'column' ? 250 : 220);
        const rx = w / 2;
        const ry = rx / OBSTACLE_ASPECT[kind];
        const top = Math.max(band.top, C.firstDepth) + ry + 24;
        const bottom = band.bottom - ry - 24;
        if (bottom <= top) continue;
        // A few tries for a spot that does not touch another obstacle.
        for (let t = 0; t < 12; t++) {
          const x = mid + range(rng, -C.spreadX, C.spreadX);
          const y = range(rng, top, bottom);
          if (this.obstacles.some((o) => Math.abs(o.x - x) < o.rx + rx + 40 && Math.abs(o.y - y) < o.ry + ry + 40)) continue;
          const hp = Math.round((kind === 'boulder' ? 5 : kind === 'column' ? 7 : 4) + i * 1.1);
          this.obstacles.push({ id: id++, kind, layer: i, x, y, rx, ry, hp, maxHp: hp, seed: Math.floor(rng() * 1e9), broken: false });
          break;
        }
      }
      const pockets = 3 + Math.floor(i / 3);
      for (let n = 0; n < pockets; n++) {
        const top = Math.max(band.top, C.firstDepth) + 30;
        const bottom = band.bottom - 30;
        if (bottom <= top) continue;
        for (let t = 0; t < 12; t++) {
          const x = mid + range(rng, -C.pocketSpreadX, C.pocketSpreadX);
          const y = range(rng, top, bottom);
          if (this.obstacles.some((o) => Math.abs(o.x - x) < o.rx + 40 && Math.abs(o.y - y) < o.ry + 40)) continue;
          if (this.pockets.some((p) => Math.hypot(p.x - x, p.y - y) < 120)) continue;
          this.pockets.push({ id: id++, layer: i, x, y, tier: pocketTier(rng, i), taken: false });
          break;
        }
      }
    }
  }

  /** Top of an obstacle at field x (its ellipse), or null when x is not over it. */
  private topAt(o: Obstacle, x: number): number | null {
    const dx = (x - o.x) / o.rx;
    if (dx <= -0.94 || dx >= 0.94) return null;
    return o.y - o.ry * Math.sqrt(1 - dx * dx);
  }

  /**
   * The deepest the floor of column x may go, given its current floor: the top of a whole obstacle below it.
   * Infinity when nothing blocks. An obstacle the floor is already past (dug around it) no longer blocks.
   */
  capAt(x: number, floor: number): number {
    if (!this.enabled) return Infinity;
    let cap = Infinity;
    for (const o of this.obstacles) {
      if (o.broken) continue;
      const top = this.topAt(o, x);
      if (top === null || floor > top + 2) continue;
      if (top < cap) cap = top;
    }
    return cap;
  }

  /** The whole obstacle a swing at x strikes: its top is where the floor is (within a few units). */
  obstacleAt(x: number, floor: number): Obstacle | null {
    if (!this.enabled) return null;
    for (const o of this.obstacles) {
      if (o.broken) continue;
      const top = this.topAt(o, x);
      if (top !== null && floor >= top - 6 && floor <= top + 4) return o;
    }
    return null;
  }

  /** Damage an obstacle. Returns true when it breaks. */
  hit(o: Obstacle, damage: number): boolean {
    if (o.broken) return false;
    o.hp = Math.max(0, o.hp - damage);
    if (o.hp <= 0.001) {
      o.broken = true;
      return true;
    }
    return false;
  }

  /** Untaken pockets a swing opened: the pocket centre lies inside one of the carved parts (with some reach). */
  pocketsOpenedBy(parts: readonly CraterPart[]): Pocket[] {
    if (!this.enabled) return [];
    const out: Pocket[] = [];
    const r = UNDERGROUND_CONFIG.pocketRadius;
    for (const p of this.pockets) {
      if (p.taken) continue;
      for (const c of parts) {
        const dx = (p.x - c.cx) / (c.rx + r);
        const dy = (p.y - c.cy) / (c.ry + r);
        if (dx * dx + dy * dy <= 1) {
          out.push(p);
          break;
        }
      }
    }
    return out;
  }

  /** Untaken pockets within `radius` of a point, nearest first. */
  pocketsNear(x: number, y: number, radius: number): Pocket[] {
    if (!this.enabled) return [];
    return this.pockets
      .filter((p) => !p.taken && Math.hypot(p.x - x, p.y - y) <= radius)
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  }

  /**
   * After a reload: pockets whose ground is already dug away count as taken (the hole went through them).
   * `floorAt` is the restored heightmap.
   */
  settleWithHole(floorAt: (x: number) => number): void {
    for (const p of this.pockets) if (!p.taken && floorAt(p.x) > p.y + UNDERGROUND_CONFIG.pocketRadius) p.taken = true;
    for (const o of this.obstacles) if (!o.broken && floorAt(o.x) > o.y + o.ry) o.broken = true;
  }

  toSave(): UndergroundSave {
    return {
      deposit: this.deposit,
      broken: this.obstacles.filter((o) => o.broken).map((o) => o.id),
      taken: this.pockets.filter((p) => p.taken).map((p) => p.id),
    };
  }

  /** Applies a save made for the same deposit (anything else is ignored). */
  restore(data: unknown): void {
    if (!data || typeof data !== 'object') return;
    const d = data as Partial<UndergroundSave>;
    if (d.deposit !== this.deposit) return;
    const broken = new Set(Array.isArray(d.broken) ? d.broken : []);
    const taken = new Set(Array.isArray(d.taken) ? d.taken : []);
    for (const o of this.obstacles) if (broken.has(o.id)) {
      o.broken = true;
      o.hp = 0;
    }
    for (const p of this.pockets) if (taken.has(p.id)) p.taken = true;
  }
}

function pocketTier(rng: Rng, layer: number): number {
  const w = POCKET_TIERS[Math.min(POCKET_TIERS.length - 1, Math.floor(layer / 2))];
  let roll = rng() * (w[0] + w[1] + w[2] + w[3]);
  for (let i = 0; i < 4; i++) {
    roll -= w[i];
    if (roll <= 0) return i + 1;
  }
  return 1;
}
