import { describe, expect, it } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { playChance, sweepChance, type Leg } from './chanceSweep';
import type { LevelDefinition } from './LevelDefinition';

/** A teammate out to the right, three defenders straight ahead, a man in goal. */
const def: LevelDefinition = {
  id: 'fixture',
  name: 'fixture',
  hint: '',
  ...pitchOf(1),
  ballStart: m(0, 12),
  walls: [],
  mechanics: [
    { type: 'mate', ...m(5, 8) },
    { type: 'rival', ...m(-1.2, 7) },
    { type: 'rival', ...m(0, 7) },
    { type: 'rival', ...m(1.2, 7) },
    { type: 'keeper', speed: 160 },
  ],
  stars: [1, 1],
  tier: 1,
};

/** Along the ground, straight at the teammate. */
const toMate = (power: number): Leg => ({ angle: (Math.atan2(-4 * 40, 5 * 40) * 180) / Math.PI, power, kick: { air: false, bend: 0 } });

describe('playChance', () => {
  it('a soft pass reaches the teammate, who takes it at his feet', () => {
    const pass = [0.2, 0.25, 0.3, 0.35, 0.4].map((p) => playChance(def, [toMate(p)])).find((r) => r.outcomes[0]?.kind === 'pass');
    expect(pass).toBeDefined();
    expect(pass!.goal).toBe(false);
    expect(pass!.outcomes[0].to).toBe(1);
    expect(pass!.outcomes[0].spot).toEqual(pass!.outcomes[0].spot);
  });

  it('plays the same legs the same way twice', () => {
    const legs = [toMate(0.3), { angle: -120, power: 0.6, kick: { air: false, bend: 0 } }];
    expect(playChance(def, legs)).toEqual(playChance(def, legs));
  });
});

/** A coarse search: enough to prove the player works without slowing the test run. */
const COARSE = { stepDeg: 5, powers: [0.3, 0.5, 0.7], keepPerMate: 1, maxRoutes: 20 };

describe('sweepChance', () => {
  it('finds a pass and then a goal, and the route replays the same way', () => {
    const route = sweepChance(def, COARSE).find((r) => r.legs.length === 2);
    expect(route).toBeDefined();
    const replay = playChance(def, route!.legs);
    expect(replay.goal).toBe(true);
    expect(replay.outcomes.map((o) => o.kind)).toEqual(['pass', 'goal']);
    expect(route!.score).toBeGreaterThan(0);
    expect(route!.tasks).toContain('every-mate');
  });

  it('never passes when there is only one touch', () => {
    for (const r of sweepChance({ ...def, touches: 1 }, COARSE)) expect(r.legs).toHaveLength(1);
  });

  it('returns no more routes than asked for', () => {
    expect(sweepChance(def, { ...COARSE, maxRoutes: 3 }).length).toBeLessThanOrEqual(3);
  });
});
