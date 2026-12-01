import { describe, expect, it } from 'vitest';
import { WORLD1 } from '../../data/levels/world1';
import { WORLD2 } from '../../data/levels/world2';
import { layoutProblems } from './chanceRules';
import { playChance } from './chanceSweep';

/** The quick check of every world's layouts, in the fast tests; the sweeps are in the *.validate files. */
describe('every chance stands its players well', () => {
  it.each([...WORLD1, ...WORLD2].map((d) => [d.id, d] as const))('%s', (_id, def) => {
    expect(layoutProblems(def)).toEqual([]);
  });
});

describe('the lessons show shots that work', () => {
  it.each([...WORLD1, ...WORLD2].filter((d) => d.guide).map((d) => [d.id, d] as const))('%s', (_id, def) => {
    const g = def.guide!;
    // `null`, not undefined, strikes it without the ability (undefined would take the default).
    const leg = (s: NonNullable<typeof g.then>, boost: typeof g.boost | null = g.boost) => ({ angle: s.angle, power: s.power, kick: { air: s.air, bend: s.bend, boost } });
    const played = playChance(def, g.then ? [leg(g.show), leg(g.then)] : [leg(g.show)]);
    expect(played.outcomes.map((o) => o.kind)).toEqual(g.then ? ['pass', 'goal'] : ['goal']);
    // An ability lesson: the same shot without the ability fails.
    if (g.boost) expect(playChance(def, [leg(g.show, null)]).goal).toBe(false);
  });
});
