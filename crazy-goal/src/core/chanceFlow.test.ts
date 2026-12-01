import { describe, expect, it } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { Ball } from '../ball/Ball';
import { Level } from '../levels/Level';
import type { LevelDefinition, MechanicDef, Point } from '../levels/LevelDefinition';
import type { MechEvent } from '../mechanics/Mechanic';
import { Rival } from '../mechanics/Rival';
import { FIXED_DT } from '../physics/PhysicsWorld';
import { ChanceState, RECEIVE_HOLD, isLive, kickSpot, nextKick, openMates, receivePass, touchesFor, type Strike } from './Chance';

/** A mate to the right of the ball, half way to the goal. */
const MATE_ONE: MechanicDef = { type: 'mate', ...m(4, 8) };
/** A presser out on the left, out of the way of the pass and the shot. */
const PRESSER: MechanicDef = { type: 'rival', ...m(-6, 8), act: 'press', step: 80 };
/** Inside the right-hand post. */
const FAR_CORNER: Point = { x: 740, y: 150 };

function fixture(over: Partial<LevelDefinition> = {}): LevelDefinition {
  return { id: 'flow', name: 'flow', hint: '', ...pitchOf(1), ballStart: m(0, 12), walls: [], mechanics: [MATE_ONE, PRESSER], stars: [1, 1], tier: 1, ...over };
}

/** A chance as the game sets it up. */
function match(def: LevelDefinition): { level: Level; ball: Ball; chance: ChanceState; heard: MechEvent[] } {
  return { level: new Level(def), ball: new Ball(def.ballStart.x, def.ballStart.y), chance: new ChanceState(touchesFor(def)), heard: [] };
}

type Match = ReturnType<typeof match>;

/** Strikes the ball along the ground at `aim` and plays the kick out as the game does: to a pass, a goal or a ball at rest. */
function kick(it: Match, aim: Point, speed: number): 'pass' | 'goal' | 'rest' {
  const { level, ball, chance } = it;
  const b = ball.body;
  const strike: Strike = { x: b.x, y: b.y, air: false };
  const d = Math.hypot(aim.x - b.x, aim.y - b.y);
  b.vx = ((aim.x - b.x) / d) * speed;
  b.vy = ((aim.y - b.y) / d) * speed;
  level.arm(null, b);
  chance.kicked();
  let passed = false;
  for (let i = 0; i < 240 * 9; i++) {
    openMates(level.mates, chance, false);
    level.step(b, FIXED_DT, isLive('flight'), null, (e) => {
      it.heard.push(e);
      if (receivePass(chance, level.mates, e, strike, 0)) passed = true;
    });
    if (passed) return 'pass';
    if (level.goal.contains(b.x, b.y)) return 'goal';
    if (i > 30 && Math.hypot(b.vx, b.vy) < 4) return 'rest';
  }
  return 'rest';
}

/** The beat after a pass, with the ball at the receiver's feet. */
function hold({ level, ball, chance, heard }: Match, seconds = RECEIVE_HOLD): void {
  for (let t = 0; t < seconds; t += FIXED_DT) {
    openMates(level.mates, chance, false);
    level.step(ball.body, FIXED_DT, isLive('received'), null, (e) => void heard.push(e));
  }
}

/** The game's restart of a chance. */
function restart({ level, ball, chance }: Match): void {
  chance.reset();
  level.resetShot();
  ball.reset(level.def.ballStart.x, level.def.ballStart.y);
}

const at = (p: { x: number; y: number }): [number, number] => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100];
const controls = (heard: MechEvent[]): number[] => heard.filter((e) => e.kind === 'control').map((e) => e.ref!);

describe('a chance of two kicks', () => {
  it('first kick to a mate, he controls it, the next kick from his feet scores', () => {
    const rig = match(fixture());
    const { level, ball, chance, heard } = rig;
    const receiver = level.mates[1];
    expect(chance.touches).toBe(2);

    expect(kick(rig, receiver, 700)).toBe('pass');
    expect(controls(heard)).toEqual([1]);
    expect([chance.kicker, chance.touchesLeft]).toEqual([1, 1]);
    const feet = receiver.feetSpot();
    expect(at(ball.body)).toEqual(at(feet));
    expect(chance.passes).toHaveLength(1);
    expect(chance.passes[0]).toMatchObject({ from: 0, to: 1, air: false, bounces: 0, runner: false });
    expect(chance.passes[0].distance).toBeCloseTo(Math.hypot(feet.x - level.def.ballStart.x, feet.y - level.def.ballStart.y), 6);

    // The hold: the ball stays at his feet, he says no more about it, and the presser has not moved yet.
    const presser = level.rivals[0];
    const home = at(presser.body);
    hold(rig);
    expect(at(ball.body)).toEqual(at(feet));
    expect([ball.body.vx, ball.body.vy]).toEqual([0, 0]);
    expect(controls(heard)).toEqual([1]);
    expect(at(presser.body)).toEqual(home);

    nextKick(level, ball, chance);
    expect(at(ball.body)).toEqual(at(feet));
    expect(at(kickSpot(level, chance))).toEqual(at(feet));
    // The new kick: he steps up to the ball while it waits.
    const before = Math.hypot(presser.body.x - ball.body.x, presser.body.y - ball.body.y);
    for (let i = 0; i < 240; i++) level.step(ball.body, FIXED_DT, isLive('ready'), null, null);
    expect(Math.hypot(presser.body.x - ball.body.x, presser.body.y - ball.body.y)).toBeCloseTo(before - 80, 6);

    expect(kick(rig, FAR_CORNER, 1800)).toBe('goal');
    expect(chance.touchesLeft).toBe(0);
    expect(chance.passes).toHaveLength(1);
  });

  it('with one touch the same pass rolls past the mate and nobody takes it', () => {
    const rig = match(fixture({ touches: 1 }));
    const { level, ball, chance, heard } = rig;
    const receiver = level.mates[1];
    expect(kick(rig, receiver, 700)).toBe('rest');
    expect(heard.filter((e) => e.kind === 'control' || e.kind === 'hot')).toEqual([]);
    expect(chance.passes).toEqual([]);
    expect([chance.kicker, chance.touchesLeft, chance.passOpen]).toEqual([0, 0, false]);
    // It went on past him.
    expect(ball.body.y).toBeLessThan(receiver.y - 44);
  });

  it('the last kick cannot be passed back', () => {
    const rig = match(fixture({ mechanics: [MATE_ONE] }));
    const { level, ball, chance, heard } = rig;
    kick(rig, level.mates[1], 700);
    hold(rig);
    nextKick(level, ball, chance);
    expect(kick(rig, level.mates[0], 700)).toBe('rest');
    expect(controls(heard)).toEqual([1]);
    expect(chance.passes).toHaveLength(1);
  });

  it('a miss after a pass restarts from the first spot with the rivals and the runners back in place', () => {
    const patroller: MechanicDef = { type: 'rival', ...m(-6, 16), act: 'patrol', to: m(-2, 16), speed: 90 };
    const def = fixture({ starterRun: { ...m(-3, 8), speed: 300 }, mechanics: [MATE_ONE, PRESSER, patroller] });
    const rig = match(def);
    const { level, ball, chance } = rig;
    const starter = level.mates[0];
    const home = { starter: at(starter), rivals: level.rivals.map((r: Rival) => at(r.body)) };

    expect(kick(rig, level.mates[1], 700)).toBe('pass');
    hold(rig);
    nextKick(level, ball, chance);
    // Away from everyone, into the bottom corner.
    expect(kick(rig, m(8, 22), 500)).toBe('rest');
    expect(at(starter)).not.toEqual(home.starter);
    expect(level.rivals.map((r) => at(r.body))).not.toEqual(home.rivals);

    restart(rig);
    expect([chance.touchesLeft, chance.kicker, chance.passes.length, chance.fresh]).toEqual([2, 0, 0, true]);
    expect(at(kickSpot(level, chance))).toEqual(at(def.ballStart));
    expect(at(ball.body)).toEqual(at(def.ballStart));
    expect(at(starter)).toEqual(home.starter);
    expect(level.rivals.map((r) => at(r.body))).toEqual(home.rivals);
    // And the same first kick is a pass again.
    expect(kick(rig, level.mates[1], 700)).toBe('pass');
  });
});

describe('a chance of three kicks', () => {
  it('a give-and-go: back to the starter, who has run on, and the goal from his feet', () => {
    const rig = match(fixture({ starterRun: { ...m(-3, 8), speed: 300 }, mechanics: [MATE_ONE], touches: 3 }));
    const { level, ball, chance, heard } = rig;
    const [starter, other] = level.mates;
    expect(kick(rig, other, 700)).toBe('pass');
    // He runs on through the hold.
    hold(rig);
    nextKick(level, ball, chance);
    expect(kick(rig, m(-3, 8), 700)).toBe('pass');
    expect(controls(heard)).toEqual([1, 0]);
    expect(chance.passes[1]).toMatchObject({ from: 1, to: 0, runner: true });
    expect(chance.passes[1].distance).toBeCloseTo(Math.hypot(starter.feetSpot().x - other.feetSpot().x, starter.feetSpot().y - other.feetSpot().y), 6);
    hold(rig);
    nextKick(level, ball, chance);
    expect(at(ball.body)).toEqual(at(starter.feetSpot()));
    expect(at(ball.body)).not.toEqual(at(level.def.ballStart));
    expect(kick(rig, { x: 850, y: 150 }, 1800)).toBe('goal');
    expect(chance.touchesLeft).toBe(0);
  });

  it('two mates in reach of one ball: the first has it, and the second cannot take it off him in that step', () => {
    // The second stands 60 beyond the first on the line to goal: the first one's feet are within his reach.
    const first = m(0, 8);
    const rig = match(fixture({ mechanics: [{ type: 'mate', ...first }, { type: 'mate', x: first.x, y: first.y - 60 }] }));
    const { level, ball, chance, heard } = rig;
    expect(kick(rig, first, 700)).toBe('pass');
    expect(controls(heard)).toEqual([1]);
    expect(chance.kicker).toBe(1);
    expect(at(ball.body)).toEqual(at(level.mates[1].feetSpot()));
  });
});
