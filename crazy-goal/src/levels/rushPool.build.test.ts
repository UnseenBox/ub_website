import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { winnable } from './rushPool.fixture';

/**
 * Not a test: writes data/levels/rushPool.ts, the seeds GOAL RUSH may deal. Run after changing the generator, the
 * physics or the sweep:  RUSH_POOL=build npx vitest run src/levels/rushPool.build.test.ts
 */
const PER_DIFFICULTY = 100;
const TRIED_AT_MOST = 1200;

describe.skipIf(process.env.RUSH_POOL !== 'build')('the rush pool build', { timeout: 3_600_000 }, () => {
  it('finds a hundred winnable seeds for each difficulty and writes them down', () => {
    const pool = ([1, 2, 3] as const).map((difficulty) => {
      const seeds: number[] = [];
      for (let seed = 1; seed <= TRIED_AT_MOST && seeds.length < PER_DIFFICULTY; seed++) {
        if (winnable(seed, difficulty)) seeds.push(seed);
        if (seed % 25 === 0) process.stdout.write(`difficulty ${difficulty}: ${seeds.length} of ${seed}\n`);
      }
      expect(seeds).toHaveLength(PER_DIFFICULTY);
      return `  ${difficulty}: [${seeds.join(', ')}],`;
    });
    const file = [
      '/** Seeds the sweep has proved winnable, per difficulty. Written by src/levels/rushPool.build.test.ts; do not edit. */',
      'export const RUSH_POOL: Readonly<Record<1 | 2 | 3, readonly number[]>> = {',
      ...pool,
      '};',
      '',
    ].join('\n');
    writeFileSync('data/levels/rushPool.ts', file);
  });
});
