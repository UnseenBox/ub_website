import { describe, expect, it } from 'vitest';
import { midrollAllowed } from './midrollRules';

const START = 1_000_000;
const minutes = (n: number): number => START + n * 60_000;

describe('midrollAllowed', () => {
  it('keeps the first three minutes of a visit free of breaks', () => {
    expect(midrollAllowed(minutes(0), START, 0)).toBe(false);
    expect(midrollAllowed(minutes(3) - 1, START, 0)).toBe(false);
    expect(midrollAllowed(minutes(3), START, 0)).toBe(true);
  });

  it('waits three minutes after the last ad of any kind', () => {
    expect(midrollAllowed(minutes(10), START, minutes(8))).toBe(false);
    expect(midrollAllowed(minutes(11), START, minutes(8))).toBe(true);
  });
});
