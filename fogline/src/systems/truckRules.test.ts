import { describe, expect, it } from 'vitest';
import { TRUCK, shotsDue, truckTarget, truckX } from './truckRules';

const foe = (x: number, z: number, alive = true) => ({ x, z, alive, targetable: true });

describe('gun truck pass', () => {
  it('drives left to right across the near field in six seconds', () => {
    expect(TRUCK.z).toBe(9);
    expect(TRUCK.duration).toBe(6);
    expect(truckX(0)).toBeLessThan(0);
    expect(truckX(3)).toBeCloseTo(0);
    expect(truckX(6)).toBeGreaterThan(0);
    expect(truckX(6)).toBe(-truckX(0));
  });

  it('fires eight shots a second', () => {
    expect(TRUCK.rate).toBe(8);
    let n = 0;
    for (let t = 0; t < 6; t += 0.05) n += shotsDue(t, Math.min(6, t + 0.05));
    expect(n).toBe(48);
  });

  it('aims at the nearest live enemy within 25 m', () => {
    const near = foe(4, 12);
    const enemies = [foe(0, 30), near, foe(-2, 20), foe(1, 5, false)];
    expect(truckTarget(enemies, 0, 25)).toBe(near);
  });

  it('holds fire with nothing in range', () => {
    expect(truckTarget([foe(0, 30), foe(0, 26)], 0, 25)).toBeNull();
  });
});
