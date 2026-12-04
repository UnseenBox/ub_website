import { describe, expect, it } from 'vitest';
import { CURRENCY } from './currency';
import { ICONS } from './iconPaths';

const sources = {
  ...import.meta.glob('../game/*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('./*.ts', { query: '?raw', import: 'default', eager: true }),
} as Record<string, string>;

describe('the currency is fish', () => {
  it('reads FISH with a fish-tin icon', () => {
    expect(CURRENCY).toEqual({ label: 'FISH', icon: 'fish' });
    expect(ICONS.fish).toBeDefined();
  });

  it('no player-facing text in the game or the interface says SUPPLY or SUPPLIES', () => {
    const files = Object.entries(sources).filter(([path]) => !path.endsWith('.test.ts'));
    expect(files.length).toBeGreaterThan(20);
    for (const [path, src] of files) {
      const code = src.split('\n').filter((l: string) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
      expect(/SUPPL(Y|IES)/.test(code), path).toBe(false);
    }
  });
});
