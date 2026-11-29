import { generateChance, type Difficulty } from './generate';
import { sweepChance, type SweepOptions } from './chanceSweep';

/** How a seed earns its place in the rush pool: two ways to score it, found by a coarse search that must end soon. */
export const RUSH_SWEEP: SweepOptions = { stepDeg: 4, powers: [0.4, 0.6, 0.8, 1], keepPerMate: 2, maxRoutes: 2, budget: 4000 };

export const winnable = (seed: number, difficulty: Difficulty): boolean => sweepChance(generateChance(seed, difficulty), RUSH_SWEEP).length >= 2;
