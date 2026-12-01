import { describe, expect, it } from 'vitest';
import { layoutProblems } from './chanceRules';
import { generateChance, rng, type Difficulty } from './generate';

const DIFFICULTIES: readonly Difficulty[] = [1, 2, 3];
const seeds = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);
const count = (def: ReturnType<typeof generateChance>, type: string): number => def.mechanics.filter((m) => m.type === type).length;

describe('rng', () => {
  it('gives the same run of numbers for the same seed, each from 0 up to 1', () => {
    const a = rng(42);
    const b = rng(42);
    const run = seeds(50).map(() => a());
    expect(seeds(50).map(() => b())).toEqual(run);
    expect(run.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(new Set(run).size).toBe(50);
  });
});

describe('generateChance', () => {
  it('builds the same chance every time from one seed', () => {
    expect(generateChance(7, 2)).toEqual(generateChance(7, 2));
  });

  it('builds different layouts from different seeds', () => {
    const layouts = seeds(40).map((s) => JSON.stringify([generateChance(s, 2).ballStart, generateChance(s, 2).mechanics]));
    expect(new Set(layouts).size).toBe(40);
  });

  // 900 layouts: half a second alone, several when the whole suite runs at once.
  it('keeps the spacing rules whatever the seed', { timeout: 30_000 }, () => {
    const broken: string[] = [];
    for (const d of DIFFICULTIES) {
      for (const s of seeds(300)) {
        const problems = layoutProblems(generateChance(s, d));
        if (problems.length > 0) broken.push(`${d}/${s}: ${problems[0]}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('sets the pitch, the players and the keeper by difficulty', () => {
    const rules = {
      1: { tier: 1, rivals: [1, 2], mates: [0, 1], keeper: 150 },
      2: { tier: 2, rivals: [3, 4], mates: [1, 2], keeper: 180 },
      3: { tier: 2, rivals: [4, 6], mates: [2, 3], keeper: 210 },
    } as const;
    for (const d of DIFFICULTIES) {
      const rule = rules[d];
      const seen = { rivals: new Set<number>(), mates: new Set<number>() };
      for (const s of seeds(200)) {
        const def = generateChance(s, d);
        expect(def.tier).toBe(rule.tier);
        const keeper = def.mechanics.find((m) => m.type === 'keeper');
        expect(keeper && keeper.type === 'keeper' && keeper.speed).toBe(rule.keeper);
        seen.rivals.add(count(def, 'rival'));
        seen.mates.add(count(def, 'mate'));
      }
      expect(Math.min(...seen.rivals)).toBe(rule.rivals[0]);
      expect(Math.max(...seen.rivals)).toBe(rule.rivals[1]);
      expect(Math.min(...seen.mates)).toBe(rule.mates[0]);
      expect(Math.max(...seen.mates)).toBe(rule.mates[1]);
    }
  });

  it('is named after its difficulty and seed, and has no star target', () => {
    const def = generateChance(19, 3);
    expect(def.id).toBe('rush-3-19');
    expect(def.stars).toEqual([0, 0]);
    expect(def.rival).toBeDefined();
    expect(def.rival).not.toBe('kora');
  });

  it('only asks for a task the pitch gives the means for', () => {
    const teamTasks = new Set(['long-ball', 'through-ball', 'every-mate', 'bank-pass']);
    for (const d of DIFFICULTIES) {
      for (const s of seeds(200)) {
        const def = generateChance(s, d);
        if (count(def, 'mate') === 0) expect(teamTasks.has(def.task!)).toBe(false);
        if (def.task === 'through-ball') expect(def.mechanics.some((m) => m.type === 'mate' && m.run)).toBe(true);
      }
    }
  });

  it('mixes its templates and rival clubs', () => {
    const all = seeds(100).map((s) => generateChance(s, 2));
    expect(new Set(all.map((d) => d.name)).size).toBe(6);
    expect(new Set(all.map((d) => d.rival)).size).toBeGreaterThan(5);
  });
});
