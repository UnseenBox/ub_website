import { describe, expect, it } from 'vitest';
import { reachTarget } from './reach';

/** A straight path up the screen from (0, 0), a point every 20 units. */
const straight = (length: number): { x: number; y: number }[] => Array.from({ length: length / 20 + 1 }, (_, i) => ({ x: 0, y: -20 * i }));

describe('reachTarget', () => {
  it('finds the target a straight path goes through', () => {
    const targets = [{ x: 300, y: -200 }, { x: 10, y: -200 }];
    expect(reachTarget(straight(400), targets, 44)).toBe(1);
  });

  it('is -1 for a path that ends 50 short', () => {
    expect(reachTarget(straight(200), [{ x: 0, y: -250 }], 44)).toBe(-1);
  });

  it('takes the target met first along the path, however they are listed', () => {
    const targets = [{ x: 0, y: -300 }, { x: 0, y: -120 }];
    expect(reachTarget(straight(400), targets, 44)).toBe(1);
    expect(reachTarget(straight(400), [targets[1], targets[0]], 44)).toBe(0);
  });

  it('takes the one listed first when one point is in reach of two', () => {
    expect(reachTarget([{ x: 0, y: 0 }], [{ x: 30, y: 0 }, { x: -10, y: 0 }], 44)).toBe(0);
  });

  it('counts a point exactly at the radius, and none beyond it', () => {
    expect(reachTarget([{ x: 0, y: 0 }], [{ x: 44, y: 0 }], 44)).toBe(0);
    expect(reachTarget([{ x: 0, y: 0 }], [{ x: 44.01, y: 0 }], 44)).toBe(-1);
  });

  it('is -1 with no path or no target', () => {
    expect(reachTarget([], [{ x: 0, y: 0 }], 44)).toBe(-1);
    expect(reachTarget(straight(100), [], 44)).toBe(-1);
  });
});
