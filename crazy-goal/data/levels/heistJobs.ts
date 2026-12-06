import type { LevelDefinition, MechanicDef, Point, WallDef } from '../../src/levels/LevelDefinition';
import { chance, mate, rival, type ChanceSpec } from './chance';
import { HEIST_SAMPLE } from './heistSample';
import { m } from './pitch';
import { PLACES, type LootId, type PlaceId } from '../../src/heist/places';

/**
 * SNEAKY FLICK's jobs, at two museums and two banks, in the order they are played. Each one adds one idea to the last: the light
 * of a guard's flashlight, blinking lasers, display-case glass, the whole crew, a grid of lasers, then all of it at
 * once. Positions in metres from the exit door (see pitch.ts). Each job is settled by its own validator
 * (src/levels/heistJobs.*.validate.test.ts); THE DIAMOND by heistSample.validate.test.ts.
 */

/** A guard's flashlight: 6 m of reach, a cone about 60 degrees wide. */
const TORCH = { range: 240, spread: 0.52 } as const;

/** A job: where it is (the building and what is taken there, drawing only) and how it plays. */
const job = (id: string, name: string, hint: string, place: PlaceId, loot: LootId, s: Omit<ChanceSpec, 'id' | 'name' | 'hint' | 'venue'>): LevelDefinition => ({
  ...chance({ ...s, id, name, hint, venue: 'museum' }),
  world: PLACES[place].name,
  heist: { place, loot },
});

const stand = (x: number, y: number): MechanicDef => rival(m(x, y));
const slide = (x: number, y: number): MechanicDef => rival(m(x, y), 'slide');
const jump = (x: number, y: number): MechanicDef => rival(m(x, y), 'jump');
/** A guard standing his post, his flashlight fixed down the hall toward the loot. */
const sentry = (x: number, y: number): MechanicDef => rival(m(x, y), undefined, { sight: TORCH });
/** A guard walking his beat with his flashlight on. */
const watch = (x1: number, y1: number, x2: number, y2: number, speed: number): MechanicDef => rival(m(x1, y1), 'patrol', { to: m(x2, y2), speed, sight: TORCH });
const laser = (a: Point, b: Point, o: { on?: number; off?: number; phase?: number } = {}): MechanicDef => ({ type: 'laser', x1: a.x, y1: a.y, x2: b.x, y2: b.y, ...o });
/** A display case: a soft flick bounces off its glass, a hard one smashes through. */
const glass = (x: number, y: number, w: number, angle = 0): MechanicDef => ({ type: 'glass', ...m(x, y), w: w * 40, angle });
/** A marble plinth across the floor, `w` metres long. */
const plinth = (x: number, y: number, w: number): WallDef => ({ ...m(x, y), w: w * 40, h: 36, kind: 'adboard' });

export const HEIST_JOBS: readonly LevelDefinition[] = [
  // 1: one flick, one guard. The light is the only thing to learn.
  job('job-01', 'THE RUBY', 'Flick it out the door.', 'city-museum', 'ruby', {
    tier: 1,
    ball: m(0, 20),
    mates: [mate(m(-6, 13))],
    rivals: [watch(-5, 8, 5, 8, 110)],
    task: 'unseen',
    target: 3000,
    rival: 'derb-lions',
  }),
  // 2: two beats crossing the hall, a crewmate on each side to wait them out.
  job('job-02', 'NIGHT WATCH', 'Two guards. Two flashlights.', 'royal-bank', 'cash', {
    tier: 2,
    ball: m(0, 28),
    mates: [mate(m(-8, 17)), mate(m(8, 13))],
    rivals: [watch(-6, 22, 4, 22, 130), watch(6, 8, -4, 8, 150), stand(-2, 14)],
    task: 'unseen',
    target: 4000,
    rival: 'derb-lions',
  }),
  // 3: two lasers that blink out of step; round their ends off the walls, or time them.
  job('job-03', 'LASER HALL', 'Wait for the dark.', 'history-museum', 'idol', {
    tier: 2,
    ball: m(0, 30),
    mates: [mate(m(-9, 17)), mate(m(9, 7))],
    rivals: [stand(3, 17), stand(-3, 6)],
    extras: [laser(m(-8, 23), m(8, 23)), laser(m(-8, 12), m(8, 12), { phase: 1.1 })],
    task: 'bank-pass',
    target: 4100,
    rival: 'derb-lions',
  }),
  // 4: the first job ever shown, now fourth: guard, laser, crew, robot.
  HEIST_SAMPLE,
  // 5: display cases in the way: tap it round them, or smash straight through, and slip past every guard.
  job('job-05', 'GLASS CASES', 'Smash it or go round.', 'gold-reserve', 'gold', {
    tier: 3,
    ball: m(0, 36),
    mates: [mate(m(-9, 26)), mate(m(9, 17))],
    rivals: [watch(-6, 20, 3, 20, 140), slide(3, 9), stand(-4, 11)],
    extras: [glass(0, 30, 6), glass(-4, 15, 5, 0.4)],
    task: 'clean',
    target: 3500,
    rival: 'derb-lions',
  }),
  // 6: the whole crew, one of them breaking for the vault, two sentries with their flashlights fixed on the hall.
  job('job-06', 'THE CREW', 'Everyone touches the loot.', 'royal-bank', 'diamond', {
    tier: 3,
    ball: m(-8, 38),
    mates: [mate(m(6, 30)), mate(m(-7, 19), { to: m(-3, 8), speed: 260 })],
    rivals: [sentry(0, 27), stand(2, 18), jump(1, 11), sentry(8, 14)],
    walls: [plinth(-1, 34, 4)],
    task: 'every-mate',
    target: 4000,
    rival: 'derb-lions',
  }),
  // 7: a grid of lasers, half-beams that blink in turn; the robot comes out to meet it.
  job('job-07', 'LASER GRID', 'Read the rhythm.', 'gold-reserve', 'cash', {
    tier: 3,
    ball: m(0, 38),
    mates: [mate(m(-10, 25)), mate(m(10, 15))],
    rivals: [watch(-4, 26, 5, 26, 140), stand(-5, 16)],
    extras: [
      laser(m(-8, 31), m(8, 31), { on: 1, off: 1 }),
      laser(m(-12, 20), m(0, 20), { phase: 0.6 }),
      laser(m(0, 20), m(12, 20), { phase: 1.7 }),
      laser(m(-8, 10), m(8, 10), { phase: 1.2 }),
    ],
    task: 'lob-keeper',
    target: 4000,
    rival: 'derb-lions',
  }),
  // 8: the crown: two beats, a sentry, two lasers and the robot at once.
  job('job-08', 'THE CROWN', 'The big one.', 'history-museum', 'crown', {
    tier: 3,
    ball: m(0, 40),
    mates: [mate(m(-10, 31)), mate(m(9, 22))],
    rivals: [watch(-8, 27, 4, 27, 150), watch(10, 15, 1, 15, 140), sentry(-6, 12), jump(1, 9)],
    extras: [laser(m(-9, 35), m(9, 35), { phase: 1.2 }), laser(m(-6, 6), m(6, 6), { phase: 0.7 })],
    walls: [plinth(-3, 20, 4)],
    task: 'unseen',
    target: 5000,
    rival: 'derb-lions',
  }),
];
