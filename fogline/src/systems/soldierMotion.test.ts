import { describe, expect, it } from 'vitest';
import { soldierPose } from './soldierMotion';

describe('cat soldiers at the windows move', () => {
  it('they breathe and look about when idle, each on its own beat', () => {
    const a = soldierPose(0.4, 0, 0, 0), b = soldierPose(1.3, 0, 0, 0), c = soldierPose(0.4, 1, 0, 0);
    expect(a).not.toEqual(b);
    expect(a).not.toEqual(c);
    expect(Math.abs(a.dy)).toBeLessThan(8);
  });

  it('a shot kicks them back; a cat home makes them hop', () => {
    const still = soldierPose(0, 0, 0, 0);
    expect(soldierPose(0, 0, 1, 0).dx).toBeLessThan(still.dx - 3);
    const cheer = soldierPose(0, 0, 0, 0.5);
    expect(cheer.dy).toBeLessThan(still.dy - 8);
  });
});
