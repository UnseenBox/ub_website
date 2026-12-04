// What a freed cat does: it springs out of its cage, stops to meow, then runs for the bunker,
// hopping over things now and then. Near a monster it drops flat and hides, and arches when the
// monster is on top of it. At home it hops up onto the wall, cheers, and settles there washing
// and meowing (while there is room). Pure, so it is unit-tested; CatRescue draws it.

import type { CatAnim } from '../rendering/catAnim';
import { type RunningCat, stepCat } from './rescueRules';

export type Mood = 'leap' | 'greet' | 'run' | 'hide' | 'cheer' | 'perch' | 'gone';

export interface Actor {
  run: RunningCat;
  mood: Mood;
  /** Seconds in the current mood. */
  t: number;
  /** Seconds to the next hop while running, and what is left of the current one. */
  hopIn: number;
  hop: number;
  seed: number;
  /** The place on the wall, once home. */
  slot: number | null;
}

export const LEAP_SECONDS = 0.55;
export const GREET_SECONDS = 0.5;
export const HOP_SECONDS = 0.45;
export const CHEER_SECONDS = 1.6;
/** A monster this close to a hiding cat makes it arch and hiss. */
export const FRIGHT_RADIUS = 2.8;

/** Where rescued cats sit on the wall (screen x), left of the gun and at the far right. */
export const PERCH_SLOTS = [172, 244, 316, 388, 460, 532, 1070, 1142] as const;

/** Perched cats take turns: washing, then meowing, then sitting. Seconds each. */
const PERCH_TURNS: [CatAnim, number][] = [['sit', 3], ['lick', 2.2], ['sit', 2], ['meow', 1]];
const PERCH_CYCLE = PERCH_TURNS.reduce((s, [, n]) => s + n, 0);

/** A steady 0..1 from the seed and a count, so each cat hops on its own beat. */
const noise = (seed: number, n: number): number => {
  const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

export function newActor(run: RunningCat, seed: number): Actor {
  return { run, mood: 'leap', t: 0, hopIn: 0.9 + noise(seed, 0) * 1.4, hop: 0, seed, slot: null };
}

export function stepActor(a: Actor, dt: number, threats: { x: number; z: number }[], takeSlot: () => number | null): Actor {
  const t = a.t + dt;
  switch (a.mood) {
    case 'leap':
      return t >= LEAP_SECONDS ? { ...a, mood: 'greet', t: 0 } : { ...a, t };
    case 'greet':
      return t >= GREET_SECONDS ? { ...a, mood: 'run', t: 0 } : { ...a, t };
    case 'run':
    case 'hide': {
      const run = stepCat(a.run, dt, threats);
      if (run.home) return { ...a, run, mood: 'cheer', t: 0, hop: 0 };
      if (run.hiding) return { ...a, run, mood: 'hide', t: a.mood === 'hide' ? t : 0, hop: 0 };
      let { hopIn, hop } = a;
      hop = Math.max(0, hop - dt);
      hopIn -= dt;
      if (hopIn <= 0 && hop === 0) {
        hop = HOP_SECONDS;
        hopIn = 1.2 + noise(a.seed, Math.round(t * 10)) * 1.8;
      }
      return { ...a, run, mood: 'run', t: a.mood === 'run' ? t : 0, hop, hopIn };
    }
    case 'cheer': {
      if (t < CHEER_SECONDS) return { ...a, t };
      const slot = takeSlot();
      return slot === null ? { ...a, mood: 'gone', t: 0 } : { ...a, mood: 'perch', t: 0, slot };
    }
    case 'perch':
      return { ...a, t };
    case 'gone':
      return a;
  }
}

/** The action to show, and how far into it, for a cat in its mood. */
export function actorAnim(a: Actor, threats: { x: number; z: number }[]): { anim: CatAnim; t: number } {
  switch (a.mood) {
    case 'leap':
      // Four frames over the whole spring.
      return { anim: 'leap', t: (a.t / LEAP_SECONDS) * 0.49 };
    case 'greet':
      return { anim: 'meow', t: a.t };
    case 'run':
      return a.hop > 0 ? { anim: 'leap', t: ((HOP_SECONDS - a.hop) / HOP_SECONDS) * 0.49 } : { anim: 'run', t: a.t + a.seed * 0.13 };
    case 'hide': {
      const close = threats.some((m) => Math.hypot(m.x - a.run.x, m.z - a.run.z) <= FRIGHT_RADIUS);
      return { anim: close ? 'scared' : 'hide', t: a.t };
    }
    case 'cheer':
    case 'gone':
      return { anim: 'cheer', t: a.t };
    case 'perch': {
      let k = (a.t + a.seed * 1.7) % PERCH_CYCLE;
      for (const [anim, n] of PERCH_TURNS) {
        if (k < n) return { anim, t: k };
        k -= n;
      }
      return { anim: 'sit', t: 0 };
    }
  }
}
