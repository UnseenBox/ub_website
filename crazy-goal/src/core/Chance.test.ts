import { describe, expect, it } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { Ball, BALL_TUNING } from '../ball/Ball';
import type { LevelDefinition, MechanicDef } from '../levels/LevelDefinition';
import { Level } from '../levels/Level';
import type { MechEvent } from '../mechanics/Mechanic';
import { ChanceState, RECEIVE_HOLD, isLive, kickSpot, nextKick, openMates, receivePass, touchesFor, type PassFact } from './Chance';
import type { GameState } from './GameState';

const mate = (x: number, y: number): MechanicDef => ({ type: 'mate', ...m(x, y) });

function def(over: Partial<LevelDefinition> = {}): LevelDefinition {
  return { id: 'chance', name: 'chance', hint: '', ...pitchOf(1), ballStart: m(0, 12), walls: [], mechanics: [mate(4, 8), mate(-4, 8)], stars: [1, 1], tier: 1, ...over };
}

const pass = (from: number, to: number): PassFact => ({ from, to, air: false, distance: 300, bounces: 0, runner: false });

/** A `control` event as a mate sends it. */
const control = (ref: number, x = 0, y = 0): MechEvent => ({ kind: 'control', x, y, strength: 0.5, ref });

const enabled = (level: Level): boolean[] => level.mates.map((x) => x.enabled);

describe('touchesFor', () => {
  it('touchesFor counts the mates, honours touches, caps at 5, and is 1 off a chance', () => {
    expect(touchesFor(def({ mechanics: [] }))).toBe(1);
    expect(touchesFor(def({ mechanics: [mate(4, 8)] }))).toBe(2);
    // Only mates count: not rivals, not the keeper.
    expect(touchesFor(def({ mechanics: [mate(4, 8), { type: 'rival', ...m(0, 6) }, { type: 'keeper', speed: 160 }, mate(-4, 8)] }))).toBe(3);
    expect(touchesFor(def({ mechanics: [mate(4, 8)], touches: 4 }))).toBe(4);
    expect(touchesFor(def({ touches: 1 }))).toBe(1);
    // An explicit value is capped too.
    expect(touchesFor(def({ touches: 5 }))).toBe(5);
    expect(touchesFor(def({ touches: 7 }))).toBe(5);
    expect(touchesFor(def({ mechanics: [mate(1, 8), mate(2, 8), mate(3, 8), mate(4, 8)] }))).toBe(5);
    expect(touchesFor(def({ mechanics: [mate(1, 8), mate(2, 8), mate(3, 8), mate(4, 8), mate(5, 8), mate(6, 8)] }))).toBe(5);
    expect(touchesFor(def({ tier: undefined }))).toBe(1);
    expect(touchesFor(def({ tier: undefined, touches: 3 }))).toBe(1);
  });
});

describe('ChanceState', () => {
  it('flow: kick, receive, kick, receive, kick', () => {
    const c = new ChanceState(3);
    c.kicked();
    expect([c.touchesLeft, c.passOpen]).toEqual([2, true]);
    c.received({ from: 0, to: 1, air: false, distance: 300, bounces: 0, runner: false });
    expect(c.kicker).toBe(1);
    c.kicked();
    c.received({ from: 1, to: 0, air: true, distance: 500, bounces: 0, runner: false });
    expect(c.kicker).toBe(0);
    c.kicked();
    expect(c.passOpen).toBe(false);
    expect(c.touchesLeft).toBe(0);
    expect(c.passes.map((p) => [p.from, p.to, p.air])).toEqual([[0, 1, false], [1, 0, true]]);
  });

  it('passOpen is false after the last kick', () => {
    const c = new ChanceState(1);
    expect(c.passOpen).toBe(true);
    c.kicked();
    expect(c.passOpen).toBe(false);
  });

  it('is fresh only until the first kick: a pass is not a new attempt', () => {
    const c = new ChanceState(3);
    expect(c.fresh).toBe(true);
    c.kicked();
    expect(c.fresh).toBe(false);
    c.received(pass(0, 1));
    expect(c.fresh).toBe(false);
    c.kicked();
    expect(c.fresh).toBe(false);
    c.reset();
    expect(c.fresh).toBe(true);
  });

  it('opens every mate but the kicker, until one has taken the kick', () => {
    const c = new ChanceState(3);
    expect([c.open(0), c.open(1), c.open(2)]).toEqual([false, true, true]);
    c.kicked();
    expect([c.open(0), c.open(1), c.open(2)]).toEqual([false, true, true]);
    c.received(pass(0, 1));
    expect([c.open(0), c.open(1), c.open(2)]).toEqual([false, false, false]);
    // The next kick: the one who passed is open again (give-and-go), the new kicker is not.
    c.kicked();
    expect([c.open(0), c.open(1), c.open(2)]).toEqual([true, false, true]);
  });

  it('opens nobody once the last kick is struck', () => {
    const c = new ChanceState(2);
    c.kicked();
    c.received(pass(0, 1));
    c.kicked();
    expect([c.open(0), c.open(1), c.open(2)]).toEqual([false, false, false]);
  });

  it('reset puts everything back', () => {
    const c = new ChanceState(3);
    const list = c.passes;
    c.kicked();
    c.received(pass(0, 2));
    c.kicked();
    c.reset();
    expect([c.touches, c.touchesLeft, c.kicker, c.passOpen, c.fresh]).toEqual([3, 3, 0, true, true]);
    expect(c.passes).toEqual([]);
    expect(c.passes).toBe(list);
    expect([c.open(0), c.open(1), c.open(2)]).toEqual([false, true, true]);
  });

  it('a reset straight after a pass opens the mates again', () => {
    const c = new ChanceState(3);
    c.kicked();
    c.received(pass(0, 2));
    c.reset();
    expect([c.open(1), c.open(2)]).toEqual([true, true]);
  });
});

describe('openMates', () => {
  it('sets who may take the ball from the chance', () => {
    const level = new Level(def());
    const c = new ChanceState(3);
    openMates(level.mates, c, false);
    expect(enabled(level)).toEqual([false, true, true]);
    c.kicked();
    c.received(pass(0, 2));
    openMates(level.mates, c, false);
    expect(enabled(level)).toEqual([false, false, false]);
    c.kicked();
    openMates(level.mates, c, false);
    expect(enabled(level)).toEqual([true, true, false]);
  });

  it('closes everybody once the ball is in the net: nobody takes it back out', () => {
    const level = new Level(def());
    const c = new ChanceState(3);
    c.kicked();
    openMates(level.mates, c, false);
    openMates(level.mates, c, true);
    expect(enabled(level)).toEqual([false, false, false]);
  });
});

describe('receivePass', () => {
  /** A chance with its first kick struck and the mates open. */
  function struck(touches = 3, over: Partial<LevelDefinition> = {}): { level: Level; c: ChanceState } {
    const level = new Level(def(over));
    const c = new ChanceState(touches);
    c.kicked();
    openMates(level.mates, c, false);
    return { level, c };
  }

  it('records the pass of the first control and closes every mate at once', () => {
    const { level, c } = struck();
    expect(receivePass(c, level.mates, control(2, 400, 500), { x: 100, y: 100, air: true }, 3)).toBe(true);
    expect(c.kicker).toBe(2);
    expect(c.passes).toEqual([{ from: 0, to: 2, air: true, distance: 500, bounces: 3, runner: false }]);
    expect(enabled(level)).toEqual([false, false, false]);
  });

  it('ignores every later control of the same kick, from him or from anyone', () => {
    const { level, c } = struck();
    receivePass(c, level.mates, control(1), { x: 0, y: 0, air: false }, 0);
    expect(receivePass(c, level.mates, control(1), { x: 0, y: 0, air: false }, 0)).toBe(false);
    expect(receivePass(c, level.mates, control(2), { x: 0, y: 0, air: false }, 0)).toBe(false);
    expect(c.kicker).toBe(1);
    expect(c.passes).toHaveLength(1);
  });

  it('counts again on the next kick, from the new kicker', () => {
    const { level, c } = struck();
    receivePass(c, level.mates, control(1), { x: 0, y: 0, air: false }, 0);
    c.kicked();
    openMates(level.mates, c, false);
    expect(receivePass(c, level.mates, control(2), { x: 0, y: 0, air: false }, 0)).toBe(true);
    expect(c.passes.map((p) => [p.from, p.to])).toEqual([[0, 1], [1, 2]]);
  });

  it('is no pass to the one who struck it, and none once no touch is left', () => {
    const { level, c } = struck(1);
    expect(receivePass(c, level.mates, control(1), { x: 0, y: 0, air: false }, 0)).toBe(false);
    const other = struck();
    expect(receivePass(other.c, other.level.mates, control(0), { x: 0, y: 0, air: false }, 0)).toBe(false);
    expect([c.passes, other.c.passes]).toEqual([[], []]);
    expect(c.kicker).toBe(0);
  });

  it('takes no notice of anything but a control that names its mate', () => {
    const { level, c } = struck();
    const strike = { x: 0, y: 0, air: false };
    expect(receivePass(c, level.mates, { kind: 'hot', x: 0, y: 0, strength: 1, ref: 1 }, strike, 0)).toBe(false);
    expect(receivePass(c, level.mates, { kind: 'tackle', x: 0, y: 0, strength: 1, ref: 1 }, strike, 0)).toBe(false);
    expect(receivePass(c, level.mates, { kind: 'control', x: 0, y: 0, strength: 1 }, strike, 0)).toBe(false);
    expect(c.passes).toEqual([]);
    expect(enabled(level)).toEqual([false, true, true]);
  });

  it('knows a runner from his def, the starter included', () => {
    const { level, c } = struck(5, { starterRun: { ...m(-2, 10), speed: 200 }, mechanics: [{ type: 'mate', ...m(4, 8), run: { ...m(5, 6), speed: 200 } }, mate(-4, 8)] });
    const strike = { x: 0, y: 0, air: false };
    for (const to of [1, 2, 0]) {
      receivePass(c, level.mates, control(to), strike, 0);
      c.kicked();
      openMates(level.mates, c, false);
    }
    expect(c.passes.map((p) => [p.to, p.runner])).toEqual([[1, true], [2, false], [0, true]]);
  });
});

describe('kickSpot', () => {
  it('is the ball spot until a pass, then the feet of the man on the ball', () => {
    const level = new Level(def({ starterRun: { ...m(-2, 10), speed: 200 } }));
    const c = new ChanceState(3);
    expect(kickSpot(level, c)).toEqual(level.def.ballStart);
    c.kicked();
    // The first kick in the air: still struck from the ball spot.
    expect(kickSpot(level, c)).toEqual(level.def.ballStart);
    c.received(pass(0, 2));
    expect(kickSpot(level, c)).toEqual(level.mates[2].feetSpot());
    c.kicked();
    // A give-and-go back to the starter: his feet, wherever his run has taken him, not the ball spot.
    c.received(pass(2, 0));
    level.mates[0].x += 100;
    expect(kickSpot(level, c)).toEqual(level.mates[0].feetSpot());
    c.reset();
    expect(kickSpot(level, c)).toEqual(level.def.ballStart);
  });

  it('is the ball spot on a level with no mates', () => {
    const level = new Level(def({ tier: undefined }));
    expect(kickSpot(level, new ChanceState(1))).toEqual(level.def.ballStart);
  });
});

describe('nextKick', () => {
  it('sets the ball at the receiver feet, at rest and itself again, in sight all along, and spends the boost', () => {
    const level = new Level(def());
    const c = new ChanceState(3);
    const ball = new Ball(level.def.ballStart.x, level.def.ballStart.y);
    c.kicked();
    c.received(pass(0, 2));
    // What a rubber kick leaves behind, and a ball that is somewhere else.
    level.arm('rubber', ball.body);
    Object.assign(ball.body, { vx: 50, vy: -20, angVel: 3, bend: 1, z: 4, vz: 9 });
    nextKick(level, ball, c);
    const feet = level.mates[2].feetSpot();
    const b = ball.body;
    expect([b.x, b.y, ball.renderX, ball.renderY]).toEqual([feet.x, feet.y, feet.x, feet.y]);
    expect([b.vx, b.vy, b.angVel, b.bend, b.z, b.vz]).toEqual([0, 0, 0, 0, 0, 0]);
    expect([b.drag, b.rollResistance]).toEqual([BALL_TUNING.drag, BALL_TUNING.rollResistance]);
    expect(level.boost).toBeNull();
    expect(ball.spawn).toBe(1);
  });
});

describe('the hold', () => {
  it('lasts 0.45 s', () => {
    expect(RECEIVE_HOLD).toBe(0.45);
  });

  it('the ball is live only in flight and in the net: not while a teammate holds it', () => {
    const states: GameState[] = ['menu', 'ready', 'aiming', 'flight', 'received', 'goal', 'missed', 'replay'];
    expect(states.filter(isLive)).toEqual(['flight', 'goal']);
  });
});
