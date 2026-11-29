import { describe, expect, it } from 'vitest';
import { m } from '../../data/levels/pitch';
import { FIXTURE } from './chance.fixture';
import { layoutProblems, percentile } from './chanceRules';
import type { LevelDefinition, MechanicDef } from './LevelDefinition';

const withMechanics = (extra: MechanicDef[]): LevelDefinition => ({ ...FIXTURE, mechanics: [...FIXTURE.mechanics, ...extra] });
const has = (def: LevelDefinition, word: string): boolean => layoutProblems(def).some((p) => p.includes(word));

describe('layoutProblems', () => {
  it('finds nothing wrong with the fixture', () => {
    expect(layoutProblems(FIXTURE)).toEqual([]);
  });

  it('keeps players 60 apart', () => {
    expect(has(withMechanics([{ type: 'rival', ...m(5, 9.2) }]), 'apart')).toBe(true);
  });

  it('lets defenders stand shoulder to shoulder in a wall', () => {
    expect(layoutProblems(withMechanics([{ type: 'rival', ...m(-5, 15) }, { type: 'rival', ...m(-3.8, 15) }]))).toEqual([]);
  });

  it('keeps teammates 70 apart, so one ball cannot be taken by two', () => {
    expect(has(withMechanics([{ type: 'mate', ...m(3.4, 8) }]), 'apart')).toBe(true);
  });

  it('keeps everyone 40 inside the pitch', () => {
    expect(has(withMechanics([{ type: 'rival', ...m(-9.2, 10) }]), 'edge')).toBe(true);
  });

  it('keeps a patrol away from where a teammate takes the ball', () => {
    expect(has(withMechanics([{ type: 'rival', ...m(8, 7.6), act: 'patrol', to: m(2, 7.6), speed: 100 }]), 'patrol')).toBe(true);
  });
});

describe('percentile', () => {
  it('picks along the sorted scores', () => {
    expect([percentile([30, 10, 20, 40], 0), percentile([30, 10, 20, 40], 0.5), percentile([30, 10, 20, 40], 1)]).toEqual([10, 30, 40]);
  });
});
