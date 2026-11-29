import { describe, expect, it } from 'vitest';
import { RUSH_POOL } from '../../data/levels/rushPool';
import { winnable } from './rushPool.fixture';

/** Every tenth seed of the pool is swept again: a change to the generator or the physics shows up here. */
describe('the rush pool still holds', { timeout: 600_000 }, () => {
  for (const difficulty of [1, 2, 3] as const) {
    it(`difficulty ${difficulty}`, () => {
      const lost = RUSH_POOL[difficulty].filter((_, i) => i % 10 === 0).filter((seed) => !winnable(seed, difficulty));
      expect(lost).toEqual([]);
    });
  }
});
