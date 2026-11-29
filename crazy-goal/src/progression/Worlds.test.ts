import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../data/levels/matches';
import { CHAPTERS } from './Progression';
import { WORLD_COUNT, bossIndices, isBossIndex, nextWorld, worldOf, worldRange, worldStars } from './Worlds';

describe('worlds', () => {
  it('there are two worlds, and the last one is the next world of none', () => {
    expect(WORLD_COUNT).toBe(CHAPTERS.length);
    expect(WORLD_COUNT).toBe(2);
    expect(nextWorld(1)).toBe(2);
    expect(nextWorld(2)).toBeNull();
  });

  it('the boss is the last level of each world', () => {
    expect(bossIndices(24)).toEqual([11, 23]);
    expect(isBossIndex(11, 24)).toBe(true);
    expect(isBossIndex(10, 24)).toBe(false);
  });

  it('a world covers its own levels, and the worlds fill the campaign', () => {
    expect([worldRange(1, 24), worldRange(2, 24)]).toEqual([
      [0, 12],
      [12, 24],
    ]);
    expect([worldOf(11), worldOf(12)]).toEqual([1, 2]);
  });

  it('stars in a world count out of three for each of its levels', () => {
    const stars = (i: number) => (i === 0 ? 3 : i === 1 ? 1 : 0);
    expect(worldStars(1, 24, stars)).toEqual({ stars: 4, max: 36 });
  });
});

describe('the campaign', () => {
  it('is the chances of Worlds 1 and 2, each ending on its boss', () => {
    expect(LEVELS.map((l) => l.id)).toEqual([...Array.from({ length: 12 }, (_, i) => `w1-${String(i + 1).padStart(2, '0')}`), ...Array.from({ length: 12 }, (_, i) => `w2-${String(i + 1).padStart(2, '0')}`)]);
    expect(LEVELS.map((l, i) => (l.boss ? i : -1)).filter((i) => i >= 0)).toEqual([11, 23]);
    expect(LEVELS.every((l) => l.tier !== undefined && l.task !== undefined)).toBe(true);
  });
});
