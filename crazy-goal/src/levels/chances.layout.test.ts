import { describe, expect, it } from 'vitest';
import { WORLD1 } from '../../data/levels/world1';
import { layoutProblems } from './chanceRules';
import { playChance } from './chanceSweep';

/** The quick check of every world's layouts, in the fast tests; the sweeps are in the *.validate files. */
describe('every chance stands its players well', () => {
  it.each(WORLD1.map((d) => [d.id, d] as const))('%s', (_id, def) => {
    expect(layoutProblems(def)).toEqual([]);
  });
});

describe('the lessons show shots that work', () => {
  it.each(WORLD1.filter((d) => d.guide).map((d) => [d.id, d] as const))('%s', (_id, def) => {
    const g = def.guide!;
    const leg = (s: NonNullable<typeof g.then>) => ({ angle: s.angle, power: s.power, kick: { air: s.air, bend: s.bend } });
    const played = playChance(def, g.then ? [leg(g.show), leg(g.then)] : [leg(g.show)]);
    expect(played.outcomes.map((o) => o.kind)).toEqual(g.then ? ['pass', 'goal'] : ['goal']);
  });
});
