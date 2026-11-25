import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUEL_TEMPLATES } from '../../data/duel/rounds';
import { LEVELS } from '../../data/levels/matches';
import { m, pitchOf } from '../../data/levels/pitch';
import { Ball } from '../ball/Ball';
import { EventBus, type GameEvents } from '../core/EventBus';
import type { Game } from '../core/Game';
import { buildDuelLevel } from '../duel/DuelLevels';
import { wireFeedback } from '../feedback/Feedback';
import { Goal } from '../goal/Goal';
import { Level } from '../levels/Level';
import type { LevelDefinition } from '../levels/LevelDefinition';
import { Popups } from '../particles/Popups';
import { Layer, circle } from '../physics/Collider';
import { FIXED_DT } from '../physics/PhysicsWorld';
import { createBody, type RigidBody } from '../physics/RigidBody';
import { MATE, Mate } from './Mate';
import type { MechEvent } from './Mechanic';

const GOAL = new Goal({ x: 800, lineY: 170, width: 220, depth: 64 });
/** Off the origin and off the goal's centre line: 300 across and 400 down from it, 500 away. */
const HOME = { x: 500, y: 570 };
/** MATE.feet along that 3-4-5 line, towards the goal. */
const FEET = { x: 515.6, y: 549.2 };
/** 200 units away from home along another 3-4-5 line. */
const TARGET = { x: 620, y: 730 };

type Def = ConstructorParameters<typeof Mate>[0];

function mate(def: Partial<Def> = {}, index = 1): Mate {
  return new Mate({ ...HOME, ...def }, index, GOAL);
}

/** A mate who is open for the pass. */
function open(def: Partial<Def> = {}, index = 1): Mate {
  const it = mate(def, index);
  it.enabled = true;
  return it;
}

/** A ball `dx, dy` from home. */
function ballNear(dx: number, dy: number, vx = 0, vy = 0, z = 0): RigidBody {
  const b = createBody({ shape: circle(10), surface: 'ball', isStatic: false, layer: Layer.Ball, mask: Layer.Solid | Layer.Net, x: HOME.x + dx, y: HOME.y + dy });
  b.vx = vx;
  b.vy = vy;
  b.z = z;
  return b;
}

function listen(): { heard: MechEvent[]; sink: (e: MechEvent) => void } {
  const heard: MechEvent[] = [];
  return { heard, sink: (e) => void heard.push(e) };
}

/** One physics step's worth of `after`. */
function arrive(who: Mate, ball: RigidBody, sink: (e: MechEvent) => void): void {
  who.after(ball, { preVX: ball.vx, preVY: ball.vy }, sink);
}

/** Moves the mate for `secs`. */
function play(who: Mate, secs: number, live = true): void {
  const ball = ballNear(0, 900);
  for (let i = 0; i < Math.round(secs / FIXED_DT); i++) who.move(FIXED_DT, ball, live, null);
}

function expectAt(who: { x: number; y: number }, p: { x: number; y: number }, digits = 6): void {
  expect(who.x).toBeCloseTo(p.x, digits);
  expect(who.y).toBeCloseTo(p.y, digits);
}

const motion = (b: RigidBody): number[] => [b.x, b.y, b.vx, b.vy, b.z, b.vz, b.bend];

describe('Mate', () => {
  it('keeps the tuning values', () => {
    expect(MATE).toEqual({ radius: 22, control: 44, maxSpeed: 1100, maxHeight: 70, feet: 26 });
  });

  it('stands on his spot with no body, not yet open for a pass', () => {
    const who = mate({}, 3);
    expect(who.bodies).toEqual([]);
    expect(who.index).toBe(3);
    expectAt(who, HOME);
    expect(who.sortY).toBe(HOME.y);
    expect(who.enabled).toBe(false);
    expect(who.running).toBe(false);
  });

  it('controls a ball within 44 units, under 70 high, under 1100 fast', () => {
    const who = mate();
    expect(who.canControl(who.x + 43, who.y, 60, 1000)).toBe(true);
  });

  it.each([
    [44, 0, 70, 1100],
    [-44, 0, 70, 1100],
    [0, 44, 70, 1100],
    [0, -44, 70, 1100],
    [30, 30, 0, 500],
    [0, 0, 0, 0],
  ])('still controls on the limit: offset %f, %f, height %f, speed %f', (dx, dy, z, v) => {
    expect(mate().canControl(HOME.x + dx, HOME.y + dy, z, v)).toBe(true);
  });

  it.each([
    [45, 0, 500],
    [0, 71, 500],
    [0, 0, 1101],
    [44.01, 0, 500],
    [0, 70.01, 500],
    [0, 0, 1100.01],
  ])('does not control at offset %f, height %f, speed %f', (d, z, v) => {
    const who = mate();
    expect(who.canControl(who.x + d, who.y, z, v)).toBe(false);
    expect(who.canControl(who.x, who.y - d, z, v)).toBe(false);
  });

  it('measures the reach in a circle, not a square', () => {
    // 32 along both axes is 45.3 away.
    expect(mate().canControl(HOME.x + 32, HOME.y + 32, 0, 500)).toBe(false);
  });

  it('keeps his feet 26 units from him on the side facing the goal', () => {
    expectAt(mate().feetSpot(), FEET);
    expectAt(mate({ x: 1100, y: 570 }).feetSpot(), { x: 1084.4, y: 549.2 });
    expectAt(mate({ x: 800, y: 700 }).feetSpot(), { x: 800, y: 674 });
  });

  it('a disabled mate never controls', () => {
    const who = mate();
    const { heard, sink } = listen();
    for (const speed of [500, 1500]) {
      const ball = ballNear(20, 10, speed, 0, 30);
      const before = motion(ball);
      arrive(who, ball, sink);
      expect(motion(ball)).toEqual(before);
    }
    expect(heard).toEqual([]);
  });

  it('a controlled ball stops at his feet and says who has it', () => {
    const who = open({}, 3);
    const ball = ballNear(30, 10, 300, -400, 40);
    ball.vz = -120;
    ball.bend = 0.7;
    const { heard, sink } = listen();
    arrive(who, ball, sink);
    expectAt(ball, FEET);
    expect([ball.vx, ball.vy, ball.z, ball.vz, ball.bend]).toEqual([0, 0, 0, 0, 0]);
    expect(heard).toEqual([{ kind: 'control', x: ball.x, y: ball.y, strength: 500 / 1100, ref: 3 }]);
  });

  it('takes a ball that is exactly on every limit', () => {
    const who = open();
    const ball = ballNear(44, 0, 0, -1100, 70);
    const { heard, sink } = listen();
    arrive(who, ball, sink);
    expectAt(ball, FEET);
    expect(heard).toEqual([{ kind: 'control', x: ball.x, y: ball.y, strength: 1, ref: 1 }]);
  });

  it('leaves a ball out of his reach alone, hot or not', () => {
    const who = open();
    const { heard, sink } = listen();
    for (const ball of [ballNear(45, 0, 500), ballNear(45, 0, 1500), ballNear(0, 0, 500, 0, 71), ballNear(0, 0, 1500, 0, 71)]) {
      const before = motion(ball);
      arrive(who, ball, sink);
      expect(motion(ball)).toEqual(before);
    }
    expect(heard).toEqual([]);
  });

  it('a ball too hot to take rolls on, and he says so once a kick', () => {
    const who = open({}, 2);
    // 1101 along a diagonal: neither part alone is over the limit.
    const ball = ballNear(20, 10, 660.6, -880.8, 30);
    ball.vz = 50;
    ball.bend = -0.4;
    const before = motion(ball);
    const { heard, sink } = listen();
    for (let i = 0; i < 5; i++) arrive(who, ball, sink);
    expect(motion(ball)).toEqual(before);
    expect(heard).toEqual([{ kind: 'hot', x: ball.x, y: ball.y, strength: 1, ref: 2 }]);
    // A new kick: he may say it again.
    who.touch(ball);
    arrive(who, ball, sink);
    arrive(who, ball, sink);
    expect(heard).toHaveLength(2);
    // And so he may after a reset, once he is open again.
    who.reset();
    who.enabled = true;
    arrive(who, ball, sink);
    arrive(who, ball, sink);
    expect(heard.map((e) => e.kind)).toEqual(['hot', 'hot', 'hot']);
  });

  it('still takes a ball that has slowed down after being too hot', () => {
    const who = open();
    const ball = ballNear(40, 0, -1120, 0);
    const { heard, sink } = listen();
    arrive(who, ball, sink);
    ball.vx = -1090;
    arrive(who, ball, sink);
    expect(heard.map((e) => e.kind)).toEqual(['hot', 'control']);
    expectAt(ball, FEET);
  });

  it('reset() closes him to the pass again', () => {
    const who = open();
    who.reset();
    expect(who.enabled).toBe(false);
  });

  it('a mate with no run never moves', () => {
    const who = mate();
    play(who, 2);
    expect({ x: who.x, y: who.y, running: who.running }).toEqual({ ...HOME, running: false });
  });

  it('a runner waits for the kick, runs at his speed and stops at his target', () => {
    const who = mate({ run: { ...TARGET, speed: 100 } });
    play(who, 1, false);
    expectAt(who, HOME);
    expect(who.running).toBe(false);
    play(who, 1);
    expectAt(who, { x: 560, y: 650 });
    expect(who.running).toBe(true);
    expect(who.sortY).toBe(who.y);
    // The feet go where he goes.
    expect(who.feetSpot().x).toBeGreaterThan(who.x);
    expect(who.feetSpot().y).toBeLessThan(who.y);
    // Once off he keeps going, ball in play or not.
    play(who, 0.5, false);
    expectAt(who, { x: 590, y: 690 });
    play(who, 0.4);
    expect(who.running).toBe(true);
    play(who, 0.2);
    expect({ x: who.x, y: who.y, running: who.running }).toEqual({ ...TARGET, running: false });
    play(who, 1);
    expect({ x: who.x, y: who.y, running: who.running }).toEqual({ ...TARGET, running: false });
    expect(who.sortY).toBe(TARGET.y);
  });

  it('a new kick does not send a runner home', () => {
    const who = mate({ run: { ...TARGET, speed: 100 } });
    const ball = ballNear(0, 900);
    play(who, 1);
    who.touch(ball);
    expectAt(who, { x: 560, y: 650 });
    expect(who.running).toBe(true);
    play(who, 1.2);
    who.touch(ball);
    play(who, 1);
    expect({ x: who.x, y: who.y, running: who.running }).toEqual({ ...TARGET, running: false });
  });

  it('a runner who has been stopped stays stopped for the rest of the chance', () => {
    const who = mate({ run: { ...TARGET, speed: 100 } });
    play(who, 1);
    who.running = false;
    who.touch(ballNear(0, 900));
    play(who, 1);
    expectAt(who, { x: 560, y: 650 });
    expect(who.running).toBe(false);
  });

  it('a runner who takes the ball stops there for the rest of the chance', () => {
    const who = open({ run: { ...TARGET, speed: 100 } });
    play(who, 1);
    // Beside him as he passes (560, 650).
    const ball = ballNear(70, 90, 300, 0);
    const { heard, sink } = listen();
    arrive(who, ball, sink);
    expect(heard.map((e) => e.kind)).toEqual(['control']);
    expect(who.running).toBe(false);
    // The hold before the next kick, then the kick itself.
    play(who, 0.5, false);
    who.touch(ball);
    play(who, 1);
    expectAt(who, { x: 560, y: 650 });
    expect(who.running).toBe(false);
    expect(who.sortY).toBe(who.y);
    // So the ball is still at his feet.
    expectAt(ball, who.feetSpot());
    // A reset gives him his whole run back.
    who.reset();
    expect({ x: who.x, y: who.y, running: who.running, enabled: who.enabled }).toEqual({ ...HOME, running: false, enabled: false });
    play(who, 1);
    expectAt(who, { x: 560, y: 650 });
    expect(who.running).toBe(true);
  });

  it('a runner who has the ball before setting off never sets off', () => {
    const who = open({ run: { ...TARGET, speed: 100 } });
    const ball = ballNear(10, 0, 300, 0);
    arrive(who, ball, listen().sink);
    who.touch(ball);
    play(who, 1);
    expectAt(who, HOME);
    expect(who.running).toBe(false);
  });

  it('a runner keeps going past a ball he does not take', () => {
    const who = mate({ run: { ...TARGET, speed: 100 } });
    play(who, 1);
    const { heard, sink } = listen();
    // Not open for it, then too hot for him.
    arrive(who, ballNear(70, 90, 300, 0), sink);
    who.enabled = true;
    arrive(who, ballNear(70, 90, 1500, 0), sink);
    expect(heard.map((e) => e.kind)).toEqual(['hot']);
    expect(who.running).toBe(true);
    play(who, 0.5);
    expectAt(who, { x: 590, y: 690 });
  });

  it('reset() puts a runner back to wait for the next kick, mid-run or arrived', () => {
    for (const before of [1, 3]) {
      const who = mate({ run: { ...TARGET, speed: 100 } });
      play(who, before);
      who.reset();
      expect({ x: who.x, y: who.y, running: who.running }).toEqual({ ...HOME, running: false });
      expect(who.sortY).toBe(HOME.y);
      play(who, 1, false);
      expectAt(who, HOME);
      play(who, 1);
      expectAt(who, { x: 560, y: 650 });
    }
  });
});

describe('Mates in a level', () => {
  const def: LevelDefinition = {
    id: 'mates',
    name: 'mates',
    hint: '',
    ...pitchOf(2),
    ballStart: m(-4, 21),
    walls: [],
    mechanics: [{ type: 'mate', ...m(5, 15) }, { type: 'rival', ...m(0, 8) }, { type: 'mate', ...m(-6, 10), run: { ...m(-3, 5), speed: 300 } }],
    stars: [1, 1] as const,
    tier: 2,
  };

  it('a chance gets a starter behind the ball, then the mates in the order the level lists them', () => {
    const level = new Level(def);
    expect(level.mates.map((x) => x.index)).toEqual([0, 1, 2]);
    for (const x of level.mates) expect(x).toBeInstanceOf(Mate);
    const [starter, first, second] = level.mates;
    const toGoal = (p: { x: number; y: number }): number => Math.hypot(level.goal.cx - p.x, level.goal.lineY - p.y);
    // 26 from the ball, 26 further from the goal than the ball is: straight behind it.
    expect(Math.hypot(starter.x - def.ballStart.x, starter.y - def.ballStart.y)).toBeCloseTo(MATE.feet);
    expect(toGoal(starter)).toBeCloseTo(toGoal(def.ballStart) + MATE.feet);
    expectAt(starter.feetSpot(), def.ballStart);
    expectAt(first, m(5, 15));
    expectAt(second, m(-6, 10));
  });

  it('runs the mates after everything else, so a ball one of them takes stays taken', () => {
    const level = new Level(def);
    expect(level.mechanics).toHaveLength(4);
    expect(level.mechanics.slice(-3)).toEqual(level.mates);
    expect(level.world.movers).toHaveLength(1);
  });

  it('sends the starter on his run with the first kick and brings everyone back on a reset', () => {
    const level = new Level({ ...def, starterRun: { ...m(-2, 16), speed: 200 } });
    const [starter, first, second] = level.mates;
    const home = { x: starter.x, y: starter.y };
    const ball = new Ball(m(8, 30).x, m(8, 30).y).body;
    for (let i = 0; i < 240; i++) level.step(ball, FIXED_DT, false, null, null);
    expectAt(starter, home);
    expectAt(second, m(-6, 10));
    for (let i = 0; i < 960; i++) level.step(ball, FIXED_DT, true, null, null);
    expectAt(starter, m(-2, 16));
    expectAt(first, m(5, 15));
    expectAt(second, m(-3, 5));
    first.enabled = true;
    level.resetShot();
    expectAt(starter, home);
    expectAt(second, m(-6, 10));
    expect(first.enabled).toBe(false);
  });

  const passDef: LevelDefinition = { ...def, ...pitchOf(1), tier: 1, ballStart: m(0, 12), mechanics: [{ type: 'mate', ...m(4, 8) }] };

  /** Strikes the ball from its spot straight at the mate and steps the level until it is taken or well past him. */
  function passTo(level: Level, speed: number): { ball: RigidBody; heard: MechEvent[] } {
    const to = level.mates[1];
    const ball = new Ball(passDef.ballStart.x, passDef.ballStart.y).body;
    const d = Math.hypot(to.x - ball.x, to.y - ball.y);
    ball.vx = ((to.x - ball.x) / d) * speed;
    ball.vy = ((to.y - ball.y) / d) * speed;
    const { heard, sink } = listen();
    for (let i = 0; i < 240; i++) {
      level.step(ball, FIXED_DT, true, null, sink);
      if (heard.some((e) => e.kind === 'control') || ball.y < to.y - 80) break;
    }
    return { ball, heard };
  }

  it('a pass to an open mate stops at his feet', () => {
    const level = new Level(passDef);
    level.mates[1].enabled = true;
    const { ball, heard } = passTo(level, 700);
    expect(heard.map((e) => [e.kind, e.ref])).toEqual([['control', 1]]);
    expectAt(ball, level.mates[1].feetSpot());
    expect([ball.vx, ball.vy]).toEqual([0, 0]);
  });

  it('the same pass rolls past a mate who is not open', () => {
    const level = new Level(passDef);
    const { ball, heard } = passTo(level, 700);
    expect(heard).toEqual([]);
    expect(ball.y).toBeLessThan(level.mates[1].y - 80);
  });

  it('a pass hit too hard runs past him and is called once', () => {
    const level = new Level(passDef);
    level.mates[1].enabled = true;
    const { ball, heard } = passTo(level, 1800);
    expect(heard.map((e) => [e.kind, e.ref])).toEqual([['hot', 1]]);
    expect(ball.y).toBeLessThan(level.mates[1].y - 80);
  });

  it('a level without a tier gets no mates, even if it lists one', () => {
    const level = new Level({ ...def, tier: undefined, starterRun: { ...m(-2, 16), speed: 200 } });
    expect(level.mates).toEqual([]);
    expect(level.mechanics).toHaveLength(1);
    expect(level.mechanics.some((x) => x instanceof Mate)).toBe(false);
  });

  it('a duel street and the old campaign get no mates', () => {
    for (const street of [...LEVELS, ...DUEL_TEMPLATES.map((t) => buildDuelLevel(t, null, 1))]) {
      expect(street.tier).toBeUndefined();
      expect(new Level(street).mates).toEqual([]);
    }
  });
});

describe('TOO HOT!', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('is shouted where the ball ran past', () => {
    const events = new EventBus<GameEvents>();
    const popups = new Popups();
    const spawn = vi.spyOn(popups, 'spawn');
    // Only what this event touches.
    wireFeedback({ events, popups, sounds: { mechanic: () => {} }, ball: { body: ballNear(0, 0) }, celebration: {} } as unknown as Game);
    events.emit('MECHANIC', { kind: 'hot', x: 640, y: 480, strength: 1, ref: 1 });
    expect(spawn).toHaveBeenCalledTimes(1);
    const [text, x, y] = spawn.mock.calls[0];
    expect(text).toBe('TOO HOT!');
    expect(x).toBe(640);
    // Lifted just clear of the spot, like the other callouts.
    expect(y).toBeLessThanOrEqual(480);
    expect(y).toBeGreaterThan(400);
  });

  it('has its Arabic', async () => {
    vi.stubGlobal('localStorage', { getItem: () => 'ar', setItem: () => {} });
    vi.resetModules();
    const { tr } = await import('../core/i18n');
    expect(tr('TOO HOT!')).toBe('ساخنة جداً!');
  });
});
