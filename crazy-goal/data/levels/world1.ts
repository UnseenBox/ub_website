import type { LevelDefinition, MechanicDef, Point } from '../../src/levels/LevelDefinition';
import { chance, mate, rival, wallOf, zone, type ChanceSpec } from './chance';
import { m } from './pitch';

/**
 * WORLD 1, THE HOUMA GROUND (tier 1, 19 m x 25 m). Positions are in metres: x from the goal's centre (right is +),
 * y out from the goal line. Each chance keeps its idea; the numbers were settled by the validator
 * (src/levels/chances.w1*.validate.test.ts).
 */

const w1 = (n: number, name: string, hint: string, s: Omit<ChanceSpec, 'id' | 'name' | 'hint' | 'tier'>): LevelDefinition => chance({ ...s, id: `w1-${String(n).padStart(2, '0')}`, name, hint, tier: 1 });

const stand = (x: number, y: number): MechanicDef => rival(m(x, y));
const press = (x: number, y: number, step: number): MechanicDef => rival(m(x, y), 'press', { step: step * 40 });
const patrol = (from: Point, to: Point, speed: number, look?: 'mimi'): MechanicDef => rival(from, 'patrol', { to, speed, ...(look ? { look } : {}) });

export const WORLD1: readonly LevelDefinition[] = [
  w1(1, 'FIRST TOUCH', 'Pull back, let go.', {
    ball: m(0, 9),
    keeper: { speed: 110 },
    task: 'rocket',
    target: 2300,
    rival: 'derb-lions',
    guide: { move: 'straight', controls: { air: false, bend: false }, show: { angle: -102, power: 0.65, air: false, bend: 0 } },
  }),
  w1(2, 'PASS AND SHOOT', 'Find your teammate.', {
    ball: m(-3, 16),
    mates: [mate(m(4.5, 8))],
    rivals: wallOf(m(-2.2, 12), 2),
    keeper: { speed: 160 },
    task: 'clean',
    target: 3000,
    rival: 'souk-stars',
    guide: {
      move: 'pass',
      controls: { air: false, bend: false },
      show: { angle: -48, power: 0.45, air: false, bend: 0 },
      then: { angle: -106, power: 0.55, air: false, bend: 0 },
    },
  }),
  w1(3, 'CURL IT', 'Bend it round the wall.', {
    ball: m(0, 14),
    rivals: wallOf(m(0, 9), 2),
    keeper: { speed: 150 },
    task: 'bend-in',
    target: 4500,
    rival: 'port-sharks',
    guide: { move: 'bend', controls: { air: false, bend: true }, show: { angle: -116, power: 0.9, air: false, bend: 1 } },
  }),
  w1(4, 'CHIP IT', 'The keeper is off his line.', {
    ball: m(0, 13),
    rivals: [stand(2, 9)],
    keeper: { speed: 140, standOff: 200 },
    task: 'lob-keeper',
    target: 2400,
    rival: 'corniche',
    guide: { move: 'air', controls: { air: true, bend: false }, show: { angle: -90, power: 0.06, air: true, bend: 0 } },
  }),
  w1(5, 'OFF THE BOARDS', 'Pass it off the wall.', {
    ball: m(-5, 18),
    mates: [mate(m(-6, 6))],
    rivals: [stand(-5.5, 12), stand(-3, 9)],
    keeper: { speed: 160 },
    task: 'bank-pass',
    target: 3800,
    rival: 'derb-lions',
  }),
  w1(6, 'THE SWITCH', 'Over the line of them.', {
    ball: m(-6, 17),
    mates: [mate(m(6, 9))],
    rivals: [stand(-4, 13), stand(-2, 11), stand(0, 9)],
    keeper: { speed: 160 },
    task: 'long-ball',
    target: 3600,
    rival: 'souk-stars',
  }),
  w1(7, 'SPRINKLERS', 'The water slows it.', {
    ball: m(0, 20),
    mates: [mate(m(-6, 8))],
    extras: [zone('water', -4, 9, 4, 13)],
    keeper: { speed: 160 },
    task: 'air-shot',
    target: 2800,
    rival: 'port-sharks',
  }),
  w1(8, 'ONE-TWO', 'Give it, run, get it back.', {
    ball: m(-2, 16),
    mates: [mate(m(3.5, 11))],
    rivals: [stand(-1.8, 11.5)],
    keeper: { speed: 170 },
    starterRun: { to: m(-1.5, 7), speed: 260 },
    touches: 3,
    task: 'one-two',
    target: 3500,
    rival: 'corniche',
  }),
  w1(9, "MIMI'S ESCAPED", 'Time it past the cat.', {
    ball: m(0, 15),
    mates: [mate(m(-5, 9))],
    rivals: [patrol(m(-7, 6), m(7, 6), 220, 'mimi'), stand(2.5, 10)],
    keeper: { speed: 170 },
    task: 'post',
    target: 3000,
    rival: 'derb-lions',
  }),
  w1(10, 'THE PRESS', 'They close in with every pass.', {
    ball: m(0, 18),
    mates: [mate(m(-5, 11)), mate(m(5, 10))],
    rivals: [press(-2, 13, 2.5), press(2, 12, 2.5)],
    keeper: { speed: 180 },
    task: 'solo',
    target: 3200,
    rival: 'souk-stars',
  }),
  w1(11, 'TIKI-TAKA', 'Pass, pass, pass, goal.', {
    ball: m(0, 20),
    mates: [mate(m(-6, 14)), mate(m(6, 12)), mate(m(-3, 6))],
    rivals: [stand(-3, 16), stand(2, 15), stand(0, 10), stand(3, 6)],
    keeper: { speed: 180 },
    task: 'every-mate',
    target: 4800,
    rival: 'port-sharks',
  }),
  w1(12, 'HOUMA CUP FINAL', 'Everything you have learned.', {
    ball: m(-4, 21),
    mates: [mate(m(5, 15)), mate(m(-6, 10), { to: m(-3, 5), speed: 300 })],
    rivals: [...wallOf(m(-1.5, 12), 2), press(3, 17, 2.5), patrol(m(-0.5, 7.5), m(4.5, 7.5), 160)],
    keeper: { speed: 220 },
    task: 'through-ball',
    target: 6000,
    rival: 'medina-united',
    boss: true,
  }),
];
