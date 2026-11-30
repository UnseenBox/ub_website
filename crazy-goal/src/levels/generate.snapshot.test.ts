import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateChance, type Difficulty } from './generate';

/**
 * The chances GOAL RUSH draws from were proved on the generator as it was before THE DREAM. With no options the
 * generator must still build exactly those chances. `SNAPSHOT=build` writes the file; a normal run checks against it.
 */
const FILE = new URL('./generate.snapshot.json', import.meta.url);
const DIFFICULTIES: readonly Difficulty[] = [1, 2, 3];
const SEEDS = [1, 2, 3, 4, 5];

const make = (): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const d of DIFFICULTIES) for (const s of SEEDS) out[`${d}-${s}`] = JSON.parse(JSON.stringify(generateChance(s, d)));
  return out;
};

describe('generateChance without options is unchanged', () => {
  it('builds the chances the pool was proved on', () => {
    if (process.env.SNAPSHOT === 'build') {
      writeFileSync(FILE, JSON.stringify(make(), null, 1));
      return;
    }
    expect(JSON.parse(readFileSync(FILE, 'utf8'))).toEqual(make());
  });
});
