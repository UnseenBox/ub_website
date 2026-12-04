// The rules of a rescue, apart from drawing it: cage locks, freed cats running home and
// hiding from monsters, and what the battle's cats are worth at the end. Cats are never hurt.

import { FIELD } from '../game/config';
import type { RecruitId } from '../data/squad';

/** Hits on a lock (any gun, any damage) before the cage opens. */
export const LOCK_HITS = 3;
/** How fast a freed cat runs, in metres a second. */
export const CAT_SPEED = 3.6;
/** A monster this close (metres), level with or in front of a cat, makes it hide. */
export const HIDE_RADIUS = 5;
/** A cat this close to the bunker is home. */
export const HOME_Z = FIELD.attackZ + 1;
export const SUPPLIES_PER_CAT = 2;

export type CageState = 'waiting' | 'carried' | 'open';

export interface Cage {
  id: number;
  x: number;
  z: number;
  cats: number;
  /** The cat soldier inside a gold cage. */
  gold: RecruitId | null;
  state: CageState;
  hits: number;
}

/** A bullet hit the lock. Only a cage on the ground can be opened. */
export function hitLock(c: Cage): { cage: Cage; opened: boolean } {
  if (c.state !== 'waiting') return { cage: c, opened: false };
  const hits = c.hits + 1;
  const opened = hits >= LOCK_HITS;
  return { cage: { ...c, hits, state: opened ? 'open' : 'waiting' }, opened };
}

/** The furthest out a dropped cage lands (it is shot open from the bunker). */
export const MAX_DROP_Z = 60;

/** A Snatcher died carrying this cage: it falls where it was, cats inside, lock whole again. Null unless carried. */
export function dropCage(c: Cage, x: number, z: number): Cage | null {
  if (c.state !== 'carried') return null;
  return { ...c, x, z: Math.min(z, MAX_DROP_Z), state: 'waiting', hits: 0 };
}

export interface RunningCat {
  x: number;
  z: number;
  hiding: boolean;
  home: boolean;
}

/** One step of a freed cat: hide while a monster is near, otherwise run for the bunker. */
export function stepCat(cat: RunningCat, dt: number, threats: { x: number; z: number }[]): RunningCat {
  if (cat.home) return cat;
  const scared = threats.some((t) => t.z <= cat.z + 1 && Math.hypot(t.x - cat.x, t.z - cat.z) <= HIDE_RADIUS);
  if (scared) return { ...cat, hiding: true };
  const dx = -cat.x, dz = HOME_Z - cat.z;
  const dist = Math.hypot(dx, dz);
  const step = CAT_SPEED * dt;
  if (dist <= step) return { x: 0, z: HOME_Z, hiding: false, home: true };
  const x = cat.x + (dx / dist) * step, z = cat.z + (dz / dist) * step;
  return { x, z, hiding: false, home: z <= HOME_Z };
}

/** Cats counted home when the battle ends: every freed cat, won or lost. */
export function settleCats(cats: RunningCat[], _won: boolean): number {
  return cats.length;
}

export function rescueSupplies(cats: number): number {
  return cats * SUPPLIES_PER_CAT;
}
