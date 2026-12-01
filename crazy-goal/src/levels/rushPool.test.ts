import { describe, expect, it } from 'vitest';
import { RUSH_POOL } from '../../data/levels/rushPool';

describe('the rush pool', () => {
  it('holds a hundred different seeds for each difficulty', () => {
    for (const d of [1, 2, 3] as const) {
      expect(RUSH_POOL[d]).toHaveLength(100);
      expect(new Set(RUSH_POOL[d]).size).toBe(100);
      expect(RUSH_POOL[d].every((s) => Number.isInteger(s) && s > 0)).toBe(true);
    }
  });
});
