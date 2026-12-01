import { describe, expect, it } from 'vitest';
import type { Tier } from '../levels/LevelDefinition';
import { standsFor } from './standsFor';

const TIERS: readonly Tier[] = [1, 2, 3, 4, 5];

describe('standsFor', () => {
  it('matches the brief for every tier', () => {
    expect(standsFor(1)).toEqual({ rings: 1, roof: false, screens: 0, crowd: 0.35, floodlights: 0, life: 2 });
    expect(standsFor(2)).toEqual({ rings: 2, roof: false, screens: 1, crowd: 0.55, floodlights: 2, life: 4 });
    expect(standsFor(3)).toEqual({ rings: 3, roof: false, screens: 2, crowd: 0.75, floodlights: 4, life: 6 });
    expect(standsFor(4)).toEqual({ rings: 3, roof: true, screens: 2, crowd: 0.9, floodlights: 4, life: 8 });
    expect(standsFor(5)).toEqual({ rings: 4, roof: true, screens: 4, crowd: 1, floodlights: 6, life: 10 });
  });

  it('never shrinks rings, crowd, life, screens or floodlights as the tier grows', () => {
    for (const key of ['rings', 'crowd', 'life', 'screens', 'floodlights'] as const)
      for (let i = 1; i < TIERS.length; i++) expect(standsFor(TIERS[i])[key]).toBeGreaterThanOrEqual(standsFor(TIERS[i - 1])[key]);
  });

  it('only the top tiers have a roof', () => {
    expect(standsFor(1).roof).toBe(false);
    expect(standsFor(5).roof).toBe(true);
  });
});
