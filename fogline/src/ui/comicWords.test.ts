import { describe, expect, it } from 'vitest';
import { hitWord } from './comicWords';

describe('comic sound words', () => {
  it('kills take turns between POW, BLAM and THWACK; the M4 rattles', () => {
    expect([0, 1, 2, 3].map((n) => hitWord('kill', 'service', n))).toEqual(['POW!', 'BLAM!', 'THWACK!', 'POW!']);
    expect(hitWord('kill', 'm4', 0)).toBe('RAT-TAT!');
  });

  it('headshots bonk, cages clang, cats home meow', () => {
    expect(hitWord('headshot', 'service', 4)).toBe('BONK!');
    expect(hitWord('cage', 'service', 0)).toBe('CLANG!');
    expect(hitWord('catHome', 'm4', 9)).toBe('MEOW!');
  });
});
