import { RUSH_POOL } from '../../data/levels/rushPool';
import { rng, type Difficulty } from '../levels/generate';
import { isLevelUnlocked, type ProgressLevel, type ProgressSave } from './Progression';

/**
 * GOAL RUSH: chances that never run out, one try each. A goal pays coins and a miss costs one of three lives; the
 * chances get harder as the run goes on. A run that ends may be given one more life, once.
 */
export const RUSH = { lives: 3, coinPerGoal: 2, bonusEvery: 5, bonusCoins: 10, unlockId: 'w1-06' } as const;

/** GOAL RUSH opens once its chance is done (scored or skipped), and at once for a player of the old campaign. */
export const rushUnlocked = (save: ProgressSave, levels: readonly ProgressLevel[]): boolean =>
  isLevelUnlocked(save, levels, levels.findIndex((l) => l.id === RUSH.unlockId) + 1);

export const rushDifficulty = (goals: number): Difficulty => (goals < 5 ? 1 : goals < 15 ? 2 : 3);

/** A run in progress. */
export interface RushRun {
  /** What the run's chances are drawn from. */
  seed: number;
  lives: number;
  goals: number;
  /** Coins this run has paid. */
  coins: number;
  /** The one extra life has been used. */
  continued: boolean;
  /** No life left: the result card is up. */
  over: boolean;
}

export const newRushRun = (seed: number): RushRun => ({ seed, lives: RUSH.lives, goals: 0, coins: 0, continued: false, over: false });

export function rushGoal(r: RushRun): RushRun {
  const goals = r.goals + 1;
  const bonus = goals % RUSH.bonusEvery === 0 ? RUSH.bonusCoins : 0;
  return { ...r, goals, coins: r.coins + RUSH.coinPerGoal + bonus };
}

/** Moves the draw on, so a miss is never followed by the same chance. Any large step would do. */
const MISS_STEP = 7919;

export function rushMiss(r: RushRun): RushRun {
  const lives = Math.max(0, r.lives - 1);
  return { ...r, seed: r.seed + MISS_STEP, lives, over: lives === 0 };
}

export function rushContinue(r: RushRun): RushRun {
  if (!r.over || r.continued) return r;
  return { ...r, lives: 1, continued: true, over: false };
}

/** The pool seed of the run's next chance. */
export function rushSeed(r: RushRun): number {
  const pool = RUSH_POOL[rushDifficulty(r.goals)];
  return pool[Math.floor(rng(r.seed + r.goals)() * pool.length)];
}
