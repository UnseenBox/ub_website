import { describe, expect, it } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { Ball, BALL_TUNING } from '../ball/Ball';
import { reachTarget } from '../ball/reach';
import { speedForPower } from '../ball/ShotController';
import { TrajectoryPreview } from '../ball/TrajectoryPreview';
import type { LevelDefinition, MechanicDef, Point } from '../levels/LevelDefinition';
import { Level } from '../levels/Level';
import { MATE } from '../mechanics/Mate';
import { RIVAL, Rival } from '../mechanics/Rival';
import type { MechEvent } from '../mechanics/Mechanic';
import { airSpeed } from '../physics/Flight';
import { ChanceState, RECEIVE_HOLD, chanceFacts, isLive, kickSpot, mateOnLine, nextKick, openMates, receivePass, touchesFor, type PassFact } from './Chance';
import { Cat } from '../mechanics/Cat';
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

const STATES: GameState[] = ['menu', 'ready', 'aiming', 'flight', 'received', 'goal', 'missed', 'replay'];

describe('canReceive: who can receive the next kick', () => {
  const who = (c: ChanceState, state: GameState): boolean[] => [0, 1, 2].map((i) => c.canReceive(i, state));
  const waiting: GameState[] = ['ready', 'aiming'];

  it('while the kick waits: anyone but the man on the ball', () => {
    const c = new ChanceState(3);
    for (const state of waiting) expect(who(c, state)).toEqual([false, true, true]);
  });

  it('while the kick after a pass waits: the passer too, though nobody is open until it is struck', () => {
    const c = new ChanceState(3);
    c.kicked();
    c.received(pass(0, 2));
    expect([c.open(0), c.open(1), c.open(2)]).toEqual([false, false, false]);
    for (const state of waiting) expect(who(c, state)).toEqual([true, true, false]);
  });

  it('while the last kick waits: nobody, since no touch would be left after it', () => {
    const one = new ChanceState(1);
    const used = new ChanceState(3);
    used.kicked();
    used.received(pass(0, 2));
    used.kicked();
    used.received(pass(2, 1));
    for (const c of [one, used]) for (const state of waiting) expect(who(c, state)).toEqual([false, false, false]);
  });

  it('in flight: whoever is open for this kick, until a mate takes it', () => {
    const c = new ChanceState(2);
    c.kicked();
    expect(who(c, 'flight')).toEqual([false, true, true]);
    c.received(pass(0, 1));
    expect(who(c, 'flight')).toEqual([false, false, false]);
  });

  it('in flight after the last kick: nobody', () => {
    const c = new ChanceState(1);
    c.kicked();
    expect(who(c, 'flight')).toEqual([false, false, false]);
  });

  it('in any other state: nobody', () => {
    const c = new ChanceState(3);
    for (const state of STATES.filter((s) => s !== 'ready' && s !== 'aiming' && s !== 'flight')) expect(who(c, state)).toEqual([false, false, false]);
  });
});

describe('mateOnLine: the mate the aim line lights up', () => {
  const UP = { x: 0, y: -1 };
  const DOWN = { x: 0, y: 1 };

  /** A pitch with the ball low down, mates straight above it, and the aim line of one kick from `from`. */
  function aim(mates: MechanicDef[], power: number, opts: { air?: boolean; chance?: ChanceState; state?: GameState; dir?: Point; from?: (level: Level) => Point } = {}): { lit: number; line: Point[]; level: Level; preview: TrajectoryPreview } {
    const level = new Level(def({ ballStart: m(0, 20), mechanics: mates }));
    const chance = opts.chance ?? new ChanceState(3);
    const from = opts.from?.(level) ?? level.def.ballStart;
    const ball = new Ball(from.x, from.y);
    const preview = new TrajectoryPreview(ball.radius);
    const dir = opts.dir ?? UP;
    const air = opts.air ?? false;
    preview.compute(level, ball.body, dir.x, dir.y, air ? airSpeed(power) : speedForPower(power), power, null, { air, bend: 0 });
    const line = Array.from({ length: preview.count }, (_, i) => ({ x: preview.points[i * 2], y: preview.points[i * 2 + 1] }));
    return { lit: mateOnLine(level.mates, chance, opts.state ?? 'aiming', preview), line, level, preview };
  }

  /** A mate straight up from the ball spot, `units` away. */
  const up = (units: number): MechanicDef => ({ type: 'mate', x: m(0, 20).x, y: m(0, 20).y - units });

  it('lights a runner where the pass will meet him, not where he stands', () => {
    // First find a dot of the straight line, and when the ball gets there.
    const probe = aim([up(500)], 0.3);
    const i = Math.floor(probe.preview.count / 2);
    const t = probe.preview.times[i];
    const dot = { x: probe.preview.points[i * 2], y: probe.preview.points[i * 2 + 1] };
    const speed = 400;
    const runner: MechanicDef = { type: 'mate', x: dot.x - speed * t, y: dot.y, run: { x: dot.x + 400, y: dot.y, speed } };
    expect(speed * t).toBeGreaterThan(MATE.control);
    expect(aim([runner], 0.3).lit).toBe(1);
    // Standing still at that spot, the same line would pass him by.
    expect(aim([{ type: 'mate', x: dot.x - speed * t, y: dot.y }], 0.3).lit).toBe(-1);
  });

  it('lights the mate a gentle pass reaches', () => {
    expect(aim([up(160)], 0.3).lit).toBe(1);
  });

  it('does not light him for a line that passes him too fast to take', () => {
    const shot = aim([up(160)], 1);
    // The line does go through him: it is the pace that beats him.
    expect(reachTarget(shot.line, [shot.level.mates[1]], MATE.control)).toBe(0);
    expect(shot.lit).toBe(-1);
  });

  it('does not light him for a lob that passes over his head', () => {
    const shot = aim([up(220)], 0, { air: true });
    // Slow enough all the way, and straight over him: it is the height that beats him.
    expect(airSpeed(0)).toBeLessThan(MATE.maxSpeed);
    expect(reachTarget(shot.line, [shot.level.mates[1]], MATE.control)).toBe(0);
    expect(shot.lit).toBe(-1);
  });

  it('lights him once the same lob comes down on him', () => {
    expect(aim([up(400)], 0, { air: true }).lit).toBe(1);
  });

  it('goes past the one it cannot be taken by to the one it can', () => {
    expect(aim([up(220), up(400)], 0, { air: true }).lit).toBe(2);
  });

  it('lights nobody when this is the last touch', () => {
    const shot = aim([up(160)], 0.3, { chance: new ChanceState(1) });
    expect(reachTarget(shot.line, [shot.level.mates[1]], MATE.control)).toBe(0);
    expect(shot.lit).toBe(-1);
  });

  it('never lights the man on the ball, though the line starts at his feet: the give-and-go lights the starter', () => {
    const chance = new ChanceState(3);
    chance.kicked();
    chance.received(pass(0, 1));
    const shot = aim([up(160)], 0.3, { chance, dir: DOWN, from: (level) => level.mates[1].feetSpot() });
    expect(reachTarget(shot.line, [shot.level.mates[1]], MATE.control)).toBe(0);
    expect(shot.lit).toBe(0);
  });

  it('lights nobody without a line, or out of an aim', () => {
    const shot = aim([up(160)], 0.3);
    const chance = new ChanceState(3);
    expect(mateOnLine(shot.level.mates, chance, 'goal', shot.preview)).toBe(-1);
    shot.preview.clear();
    expect(mateOnLine(shot.level.mates, chance, 'aiming', shot.preview)).toBe(-1);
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

describe('the facts a chance hands to scoring', () => {
  it('counts defender touches over the whole chance, and forgets them on a restart', () => {
    const chance = new ChanceState(3);
    chance.touchRival();
    chance.kicked();
    chance.received(pass(0, 1));
    chance.touchRival();
    expect(chance.rivalTouches).toBe(2);
    chance.reset();
    expect(chance.rivalTouches).toBe(0);
  });

  it('reports the passes, the mates besides the starter, the first kick and the keeper', () => {
    const level = new Level(def({ mechanics: [mate(4, 8), mate(-4, 8), { type: 'keeper', speed: 160 }] }));
    const chance = new ChanceState(3);
    expect(chanceFacts(level, chance)).toEqual({ passes: [], matesTotal: 2, firstKick: true, rivalTouches: 0, mimi: false, spotted: false });
    chance.kicked();
    chance.received(pass(0, 1));
    const facts = chanceFacts(level, chance);
    expect([facts.passes.length, facts.firstKick]).toEqual([1, false]);
    chance.reset();
    // The facts are a copy: a restart does not rewrite a goal already scored.
    expect(facts.passes).toHaveLength(1);
  });

  it('knows when a guard saw the loot', () => {
    const level = new Level(def({ mechanics: [{ type: 'rival', x: 800, y: 400, sight: { range: 200, spread: 0.6 } }] }));
    expect(chanceFacts(level, new ChanceState(1)).spotted).toBe(false);
    (level.mechanics[0] as Rival).alerted = true;
    expect(chanceFacts(level, new ChanceState(1)).spotted).toBe(true);
  });

  it('knows Mimi from a man in goal', () => {
    const level = new Level(def({ mechanics: [{ type: 'cat', speed: 160 }] }));
    expect(level.keeper).toBeInstanceOf(Cat);
    expect(chanceFacts(level, new ChanceState(1)).mimi).toBe(true);
    expect(chanceFacts(new Level(def({ mechanics: [] })), new ChanceState(1)).mimi).toBe(true);
  });
});

describe('nextKick: the ball never starts inside a defender', () => {
  it('pushes the ball out to the press gap when a defender stands on the teammate\'s feet', () => {
    const base = def({ mechanics: [mate(5, 8)] });
    const feet = new Level(base).mates[0].feetSpot();
    const level = new Level(def({ mechanics: [mate(5, 8), { type: 'rival', x: feet.x + 10, y: feet.y }] }));
    const chance = new ChanceState(3);
    chance.kicked();
    chance.received(pass(0, 0));
    const ball = new Ball(0, 0);
    nextKick(level, ball, chance);
    const rival = level.rivals[0].body;
    expect(Math.hypot(ball.body.x - rival.x, ball.body.y - rival.y)).toBeGreaterThanOrEqual(RIVAL.pressGap - 1e-6);
  });

  it('leaves a ball alone when no defender is near its spot', () => {
    const level = new Level(def({ mechanics: [mate(5, 8)] }));
    const chance = new ChanceState(3);
    chance.kicked();
    chance.received(pass(0, 0));
    const ball = new Ball(0, 0);
    nextKick(level, ball, chance);
    const feet = level.mates[0].feetSpot();
    expect([ball.body.x, ball.body.y]).toEqual([feet.x, feet.y]);
  });
});
