import { describe, expect, it } from 'vitest';
import { resultHeadline } from './catHeadline';

describe('results headline leads with the cats', () => {
  it('a win that brought cats home says how many were saved', () => {
    expect(resultHeadline({ win: true, mode: undefined, home: 7, taken: 0 })).toBe('7 CATS SAVED');
    expect(resultHeadline({ win: true, mode: undefined, home: 1, taken: 0 })).toBe('1 CAT SAVED');
  });

  it('a win with no cats in it keeps its own title', () => {
    expect(resultHeadline({ win: true, mode: undefined, home: 0, taken: 0 })).toBe('MISSION COMPLETE');
    expect(resultHeadline({ win: true, mode: 'surge', home: 0, taken: 0 })).toBe('SURGE BROKEN');
  });

  it('a loss that lost cats to a Snatcher says how many were taken', () => {
    expect(resultHeadline({ win: false, mode: undefined, home: 2, taken: 5 })).toBe('5 CATS TAKEN');
  });

  it('a loss with no cats taken keeps the fail reason', () => {
    expect(resultHeadline({ win: false, mode: undefined, home: 3, taken: 0 }, 'BUNKER OVERRUN')).toBe('BUNKER OVERRUN');
  });

  it('endless keeps its own title', () => {
    expect(resultHeadline({ win: false, mode: 'endless', home: 9, taken: 0 })).toBe('THE LINE FELL');
  });
});
