import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../data/levels/matches';
import { CHAPTERS } from './Progression';
import { stageDef, type Stage } from '../../data/career';
import { WORLD_COUNT, bossIndices, isBossIndex, nextWorld, worldOf, worldRange, worldStars } from './Worlds';

describe('worlds', () => {
  it('there are five worlds, and the last one is the next world of none', () => {
    expect(WORLD_COUNT).toBe(CHAPTERS.length);
    expect(WORLD_COUNT).toBe(5);
    expect(nextWorld(1)).toBe(2);
    expect(nextWorld(5)).toBeNull();
  });

  it('the boss is the last level of each world', () => {
    expect(bossIndices(54)).toEqual([11, 23, 33, 43, 53]);
    expect(isBossIndex(11, 54)).toBe(true);
    expect(isBossIndex(10, 54)).toBe(false);
  });

  it('a world covers its own levels, and the worlds fill the campaign', () => {
    expect([1, 2, 3, 4, 5].map((w) => worldRange(w, 54))).toEqual([
      [0, 12],
      [12, 24],
      [24, 34],
      [34, 44],
      [44, 54],
    ]);
    expect([worldOf(11), worldOf(12), worldOf(33), worldOf(34), worldOf(53)]).toEqual([1, 2, 3, 4, 5]);
  });

  it('stars in a world count out of three for each of its levels', () => {
    const stars = (i: number) => (i === 0 ? 3 : i === 1 ? 1 : 0);
    expect(worldStars(1, 54, stars)).toEqual({ stars: 4, max: 36 });
  });
});

describe('the campaign', () => {
  it('is the chances of Worlds 1 to 5, each ending on its boss', () => {
    const ids = (world: number, count: number) => Array.from({ length: count }, (_, i) => `w${world}-${String(i + 1).padStart(2, '0')}`);
    expect(LEVELS.map((l) => l.id)).toEqual([...ids(1, 12), ...ids(2, 12), ...ids(3, 10), ...ids(4, 10), ...ids(5, 10)]);
    expect(LEVELS.map((l, i) => (l.boss ? i : -1)).filter((i) => i >= 0)).toEqual([11, 23, 33, 43, 53]);
    expect(LEVELS.every((l) => l.tier !== undefined && l.task !== undefined)).toBe(true);
    // Every chance belongs to the stage of its chapter, on that stage's pitch and in its venue.
    LEVELS.forEach((l, i) => expect([l.id, l.stage, l.venue]).toEqual([l.id, worldOf(i), stageDef(worldOf(i) as Stage).venue]));
    for (const l of LEVELS.slice(24)) expect([l.id, l.tier]).toEqual([l.id, stageDef(l.stage!).tier]);
  });
});
