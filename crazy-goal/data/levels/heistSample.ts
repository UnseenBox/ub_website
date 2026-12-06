import type { LevelDefinition } from '../../src/levels/LevelDefinition';
import { chance, mate, rival } from './chance';
import { m } from './pitch';

/** A guard's flashlight: 6 m of reach, a cone about 60 degrees wide. */
const TORCH = { range: 240, spread: 0.52 } as const;

/**
 * THE HEIST sample: one City Museum job, to show what the game becomes. The loot sits at the near end of the hall; a
 * guard walks his beat across the middle with his flashlight, a laser blinks across the way, and the robot keeps the
 * vault. Stay out of the light: lob over him, pass behind him, or time it while he looks away. Positions in metres
 * from the vault (see pitch.ts). Settled by src/levels/heistSample.validate.test.ts.
 */
export const HEIST_SAMPLE: LevelDefinition = {
  ...chance({
    id: 'heist-sample',
    name: 'THE DIAMOND',
    hint: 'Grab it. Stay out of the light.',
    tier: 3,
    venue: 'museum',
    ball: m(0, 30),
    mates: [mate(m(-8, 19)), mate(m(8, 23), { to: m(10, 11), speed: 200 })],
    rivals: [rival(m(-6, 15), 'patrol', { to: m(6, 15), speed: 140, sight: TORCH }), rival(m(5, 7)), rival(m(-9, 27))],
    extras: [{ type: 'laser', ...pair(m(-6, 21), m(6, 21)) }],
    task: 'unseen',
    target: 4100,
    rival: 'derb-lions',
  }),
  world: 'CITY MUSEUM',
  heist: { place: 'city-museum', loot: 'diamond' },
};

function pair(a: { x: number; y: number }, b: { x: number; y: number }): { x1: number; y1: number; x2: number; y2: number } {
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}
