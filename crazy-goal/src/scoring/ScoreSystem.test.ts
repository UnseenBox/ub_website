import { describe, expect, it } from 'vitest';
import { starCount, starMask, starsFor } from './ScoreSystem';

describe('three independent stars', () => {
  it('a goal is star one, the target score star two, the task star three', () => {
    expect(starMask(900, 1000, false)).toBe(1);
    expect(starMask(1000, 1000, false)).toBe(3);
    expect(starMask(900, 1000, true)).toBe(5);
    expect(starMask(1200, 1000, true)).toBe(7);
  });

  it('counts the stars in a mask', () => {
    expect([0, 1, 3, 5, 7].map(starCount)).toEqual([0, 1, 2, 2, 3]);
  });

  it('stars won on different goals add up', () => {
    expect(starCount(starMask(1200, 1000, false) | starMask(500, 1000, true))).toBe(3);
  });

  it('levels without a task keep the score thresholds', () => {
    expect(starsFor(1500, [1000, 2000])).toBe(2);
  });
});
