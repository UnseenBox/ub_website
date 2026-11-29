import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLUBS } from '../../data/clubs';
import { LEVELS } from '../../data/levels/matches';
import { PITCH } from '../../data/levels/pitch';
import { generateChance } from '../levels/generate';
import { BONUS_OBJECTIVES } from '../scoring/Bonus';
import { hasArabic } from './i18n';

/** Every string the new game shows has to read in Arabic too. */
const missing = (texts: Iterable<string>): string[] => [...new Set(texts)].filter((t) => t !== '' && !hasArabic(t));

/** The quoted strings `pattern`'s first group finds in a source file. */
const quoted = (file: string, pattern: RegExp): string[] => [...readFileSync(file, 'utf8').matchAll(pattern)].map((m) => m[1]);

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.ts') && !e.name.includes('.test.') ? [join(dir, e.name)] : []));

describe('Arabic', () => {
  it('covers every task of a chance', () => {
    expect(missing(Object.values(BONUS_OBJECTIVES).map((b) => b.label))).toEqual([]);
  });

  it('covers every style label', () => {
    const file = 'src/scoring/StyleRecognizer.ts';
    const labels = [...quoted(file, /add\('([^']+)'/g), ...quoted(file, /label: '([^']+)'/g)];
    expect(labels).toContain('TIKI-TAKA');
    expect(missing(labels)).toEqual([]);
  });

  it('covers every club and stadium', () => {
    expect(missing([...Object.values(CLUBS).map((c) => c.name), ...Object.values(PITCH).map((p) => p.name)])).toEqual([]);
  });

  it('covers every chance name and hint, generated ones too', () => {
    const generated = Array.from({ length: 60 }, (_, i) => generateChance(i + 1, 2).name);
    expect(missing([...LEVELS.flatMap((l) => [l.name, l.hint]), ...generated])).toEqual([]);
  });

  it('covers every string handed to tr() by name', () => {
    expect(missing(sources('src').flatMap((f) => quoted(f, /\btr\('((?:[^'\\]|\\.)+)'/g)))).toEqual([]);
  });
});
