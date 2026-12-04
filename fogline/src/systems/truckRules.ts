// Diesel's gun truck: one pass across the near field, firing at whatever is closest.

export const TRUCK = {
  /** Distance from the wall the truck drives along, metres. */
  z: 9,
  /** Seconds to cross the field. */
  duration: 6,
  /** Shots a second. */
  rate: 8,
  /** Half the width of the drive, metres (it starts and ends off screen). */
  halfWidth: 9,
} as const;

/** The truck's x, `t` seconds into its pass. */
export function truckX(t: number): number {
  const f = Math.max(0, Math.min(1, t / TRUCK.duration));
  return -TRUCK.halfWidth + f * TRUCK.halfWidth * 2;
}

/** Shots due between `t0` and `t1` seconds into the pass. */
export function shotsDue(t0: number, t1: number): number {
  return Math.floor(t1 * TRUCK.rate + 1e-6) - Math.floor(t0 * TRUCK.rate + 1e-6);
}

interface Foe {
  x: number;
  z: number;
  alive: boolean;
  targetable: boolean;
}

/** The live enemy nearest the truck (at `x`) within `range` metres of the wall, or null. */
export function truckTarget<T extends Foe>(enemies: readonly T[], x: number, range: number): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const e of enemies) {
    if (!e.alive || !e.targetable || e.z > range) continue;
    const d = Math.hypot(e.x - x, e.z - TRUCK.z);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}
