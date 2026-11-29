import type { LevelDefinition, MechanicDef, WallDef } from '../../src/levels/LevelDefinition';
import { chance, mate, rival, wallOf, zone, type ChanceSpec } from './chance';
import { m } from './pitch';

/**
 * WORLD 2, TOWN GROUND (tier 2, 25 m x 35 m, the camera follows). Positions are in metres: x from the goal's centre,
 * y out from the goal line. Settled by the validator (src/levels/chances.w2*.validate.test.ts).
 */

const w2 = (n: number, name: string, hint: string, s: Omit<ChanceSpec, 'id' | 'name' | 'hint' | 'tier'>): LevelDefinition => chance({ ...s, id: `w2-${String(n).padStart(2, '0')}`, name, hint, tier: 2 });

const stand = (x: number, y: number): MechanicDef => rival(m(x, y));
const press = (x: number, y: number, step: number): MechanicDef => rival(m(x, y), 'press', { step: step * 40 });
const slide = (x: number, y: number): MechanicDef => rival(m(x, y), 'slide');
const patrol = (x1: number, y1: number, x2: number, y2: number, speed: number): MechanicDef => rival(m(x1, y1), 'patrol', { to: m(x2, y2), speed });
const mower = (x1: number, x2: number, y: number, speed: number): MechanicDef => ({ type: 'scooter', x1: m(x1, y).x, y1: m(x1, y).y, x2: m(x2, y).x, y2: m(x2, y).y, speed, look: 'mower' });
const drum = (x: number, y: number): MechanicDef => ({ type: 'bumper', ...m(x, y), look: 'drum' });
const board = (x: number, y: number, w: number): WallDef => ({ ...m(x, y), w: w * 40, h: 36, kind: 'adboard' });

export const WORLD2: readonly LevelDefinition[] = [
  w2(1, 'HARISSA', 'Burn through it.', {
    ball: m(0, 16),
    walls: [board(0, 6, 8)],
    keeper: { speed: 120 },
    task: 'fire',
    target: 2500,
    rival: 'atlas-city',
    guide: { move: 'fire', series: 'abilities', boost: 'fire', controls: { air: false, bend: false }, show: { angle: -98, power: 1, air: false, bend: 0 } },
  }),
  w2(2, 'THROUGH BALL', 'Lead your runner.', {
    ball: m(-3, 26),
    mates: [mate(m(6, 20), { to: m(2, 9), speed: 320 })],
    rivals: [stand(1, 20), stand(-2, 15), stand(4, 13)],
    keeper: { speed: 190 },
    task: 'through-ball',
    target: 3500,
    rival: 'riverside',
  }),
  w2(3, 'THE LONG GAME', 'Build it from the back.', {
    ball: m(0, 33),
    mates: [mate(m(-8, 22)), mate(m(7, 12))],
    rivals: [stand(-4, 27), stand(3, 25), stand(-5, 17), stand(2, 14), stand(6, 7)],
    keeper: { speed: 190 },
    task: 'long-ball',
    target: 4000,
    rival: 'oasis-rovers',
  }),
  w2(4, 'MOWER MAN', "Mind the groundsman's mower.", {
    ball: m(4, 28),
    mates: [mate(m(-6, 12))],
    rivals: [stand(0, 14), stand(3, 8)],
    extras: [mower(-11, 11, 18, 180)],
    keeper: { speed: 190 },
    task: 'clean',
    target: 3000,
    rival: 'north-star',
  }),
  w2(5, 'MAGNET', 'Let the goal pull it in.', {
    ball: m(9, 14),
    keeper: { speed: 200 },
    task: 'bend-in',
    target: 3800,
    rival: 'atlas-city',
    guide: { move: 'magnet', series: 'abilities', boost: 'magnet', controls: { air: false, bend: true }, show: { angle: -163, power: 0.55, air: false, bend: 0 } },
  }),
  w2(6, 'PATROL', 'Pass between their beats.', {
    ball: m(0, 26),
    mates: [mate(m(-7, 15)), mate(m(7, 15))],
    rivals: [patrol(-6, 20, 6, 20, 200), patrol(6, 10, -6, 10, 200)],
    keeper: { speed: 200 },
    task: 'post',
    target: 3500,
    rival: 'riverside',
  }),
  w2(7, 'MUDBATH', 'Lift it over the mud.', {
    ball: m(-2, 24),
    mates: [mate(m(8, 12))],
    rivals: [stand(2, 18)],
    extras: [zone('sand', -6, 6, 6, 14, 'mud')],
    keeper: { speed: 200, standOff: 160 },
    task: 'air-shot',
    target: 3000,
    rival: 'oasis-rovers',
  }),
  w2(8, 'THE WALL JUMPS', 'Lobs will not save you.', {
    ball: m(1, 18),
    mates: [mate(m(-9, 10))],
    rivals: wallOf(m(0, 12), 4, 'jump'),
    keeper: { speed: 200 },
    task: 'bend-in',
    target: 3000,
    rival: 'north-star',
  }),
  w2(9, 'RUBBER', 'Keep the bounce.', {
    ball: m(-10, 26),
    mates: [mate(m(8, 9))],
    rivals: [stand(-4, 18), stand(0, 14), stand(4, 18)],
    keeper: { speed: 200 },
    task: 'bank-pass',
    target: 3500,
    rival: 'atlas-city',
    guide: { move: 'rubber', series: 'abilities', boost: 'rubber', controls: { air: false, bend: false }, show: { angle: -115, power: 1, air: false, bend: 0 } },
  }),
  w2(10, 'COUNTER ATTACK', 'Break before they slide in.', {
    ball: m(0, 32),
    mates: [mate(m(-7, 26), { to: m(-4, 10), speed: 340 }), mate(m(8, 20))],
    rivals: [press(-2, 27, 3), press(3, 26, 3), slide(0, 12)],
    keeper: { speed: 210 },
    touches: 3,
    task: 'through-ball',
    target: 4000,
    rival: 'riverside',
  }),
  w2(11, 'DRUMS', "The ultras' drums are on the grass.", {
    ball: m(0, 22),
    mates: [mate(m(-8, 7))],
    extras: [drum(-4, 12), drum(4, 12), drum(0, 16)],
    keeper: { speed: 210 },
    task: 'drum',
    target: 4000,
    rival: 'oasis-rovers',
  }),
  w2(12, 'TOWN DERBY', 'The town is watching.', {
    ball: m(0, 33),
    mates: [mate(m(-9, 24)), mate(m(8, 18), { to: m(3, 7), speed: 340 }), mate(m(-4.5, 11))],
    rivals: [press(-3, 28, 2.5), press(4, 27, 2.5), slide(1, 8.5), ...wallOf(m(0, 14), 3), patrol(-8, 19, -2, 19, 180)],
    keeper: { speed: 230, standOff: 100 },
    touches: 4,
    task: 'every-mate',
    target: 5000,
    rival: 'derb-lions',
    boss: true,
  }),
];
