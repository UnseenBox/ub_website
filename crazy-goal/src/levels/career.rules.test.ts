import { describe, expect, it } from 'vitest';
import { CAREER_SEEDS } from '../../data/levels/careerSeeds';
import { FIXTURE } from './chance.fixture';
import { CHANCE_SEARCH, chanceProblems, honestTarget } from './chanceSuite';
import { sweepChance } from './chanceSweep';

describe('honestTarget: the second star asks for a score most routes reach', () => {
  it('is the sixtieth percentile rounded to hundreds, never above the best route and never below the thirtieth', () => {
    const scores = [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000];
    expect(honestTarget(scores)).toBe(7000);
    expect(honestTarget([4000])).toBe(4000);
  });
});

describe('chanceProblems: the five checks a chance must pass', () => {
  it('passes the fixture chance', { timeout: 120000 }, () => {
    expect(chanceProblems(FIXTURE, sweepChance(FIXTURE, CHANCE_SEARCH))).toEqual([]);
  });
});

describe('the career seeds', () => {
  for (const stage of [3, 4, 5] as const) {
    it(`stage ${stage} has ten proved seeds (nine chances and the boss), each with a target`, () => {
      const list = CAREER_SEEDS[stage];
      expect(list).toHaveLength(10);
      expect(new Set(list.map((s) => s.seed)).size).toBe(10);
      for (const s of list) expect(Number.isInteger(s.target) && s.target > 0).toBe(true);
    });
  }
});
