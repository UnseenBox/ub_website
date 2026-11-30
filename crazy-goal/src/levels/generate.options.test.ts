import { describe, expect, it } from 'vitest';
import { NATIONS } from '../../data/clubs';
import { generateChance } from './generate';
import { layoutProblems } from './layout';

describe('generateChance options: a chance for a career stage', () => {
  it('lays out on its own pitch, with its opponents, keeper and stage', () => {
    for (const tier of [3, 4, 5] as const) {
      for (let s = 1; s <= 80; s++) {
        const def = generateChance(s, 3, { tier, keeper: 220, opponents: NATIONS, stage: 4 });
        expect(def.tier).toBe(tier);
        expect(layoutProblems(def)).toEqual([]);
        expect(NATIONS).toContain(def.rival);
        expect(def.stage).toBe(4);
        const keeper = def.mechanics.find((m) => m.type === 'keeper');
        expect(keeper && keeper.type === 'keeper' && keeper.speed).toBe(220);
      }
    }
  });

  it('is the same chance every time for the same options', () => {
    expect(generateChance(7, 2, { tier: 3 })).toEqual(generateChance(7, 2, { tier: 3 }));
  });
});
