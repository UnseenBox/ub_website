import { describe, expect, it } from 'vitest';
import { Goal } from '../goal/Goal';
import { Layer, circle } from '../physics/Collider';
import { FIXED_DT, PhysicsWorld } from '../physics/PhysicsWorld';
import { createBody, type RigidBody } from '../physics/RigidBody';
import { Cat } from './Cat';
import { HUMAN_KEEPER, Keeper, MIMI } from './Keeper';
import type { MechEvent } from './Mechanic';

const goalDef = { x: 600, lineY: 100, width: 400, depth: 80 };

function setup(): { world: PhysicsWorld; goal: Goal } {
  return { world: new PhysicsWorld(), goal: new Goal(goalDef) };
}

function keeper(o: { speed?: number; standOff?: number; diveSpeed?: number } = {}): { k: Keeper; goal: Goal } {
  const { world, goal } = setup();
  const k = new Keeper({ ...HUMAN_KEEPER, standOff: o.standOff ?? 58, speed: o.speed ?? 200, ...(o.diveSpeed !== undefined ? { diveSpeed: o.diveSpeed } : {}) }, world, goal);
  return { k, goal };
}

function ballAt(x: number, y: number, vx: number, vy: number): RigidBody {
  const b = createBody({ shape: circle(10), surface: 'ball', isStatic: false, layer: Layer.Ball, mask: Layer.Solid | Layer.Net, x, y });
  b.vx = vx;
  b.vy = vy;
  return b;
}

/** Runs the keeper for `secs` while the ball flies straight on; returns the final keeper x. */
function run(k: Keeper, ball: RigidBody, secs: number): number {
  for (let t = 0; t < secs; t += FIXED_DT) {
    k.move(FIXED_DT, ball, true, null);
    ball.x += ball.vx * FIXED_DT;
    ball.y += ball.vy * FIXED_DT;
  }
  return k.body.x;
}

describe('Keeper', () => {
  it('Mimi keeps her old size and height', () => {
    const { world, goal } = setup();
    const c = new Cat({ speed: 200 }, world, goal);
    expect(c).toBeInstanceOf(Keeper);
    expect(c.body.shape).toEqual({ kind: 'circle', r: 27 });
    expect(c.body.clear).toBe(48);
    expect(c.body.surface).toBe('cat');
    expect(c.body.y).toBe(goal.lineY + 58);
    expect(MIMI).toEqual({ radius: 27, standOff: 58, reaction: 0.24, clear: 48, surface: 'cat', diveSpeed: 0, diveRange: 0 });
  });

  it('the keeper stays between the posts', () => {
    const { k, goal } = keeper();
    const ball = ballAt(goal.cx + 300, goal.lineY + 500, 0, -250);
    const lo = goal.cx - goal.width / 2 + 6;
    const hi = goal.cx + goal.width / 2 - 6;
    for (let t = 0; t < 2; t += FIXED_DT) {
      k.move(FIXED_DT, ball, true, null);
      ball.y += ball.vy * FIXED_DT;
      expect(k.body.x).toBeGreaterThanOrEqual(lo);
      expect(k.body.x).toBeLessThanOrEqual(hi);
    }
  });

  it('he waits his reaction time before he moves', () => {
    const shot = (): RigidBody => ballAt(750, 1000, 0, -300);
    const still = (): RigidBody => ballAt(0, 0, 0, 0);
    // Before his reaction is up he does what he does with no shot at all.
    const early = run(keeper().k, shot(), 0.15);
    const earlyIdle = run(keeper().k, still(), 0.15);
    expect(Math.abs(early - earlyIdle)).toBeLessThan(1);
    // After it he heads for the ball's line.
    const late = run(keeper().k, shot(), 0.35);
    const lateIdle = run(keeper().k, still(), 0.35);
    expect(late - lateIdle).toBeGreaterThan(5);
  });

  it('standOff puts him off his line', () => {
    const { k, goal } = keeper({ standOff: 200 });
    expect(k.body.y).toBe(goal.lineY + 200);
  });

  it('touch() lets him save again', () => {
    const { k } = keeper();
    const ball = ballAt(600, 300, 0, -600);
    const events: MechEvent[] = [];
    const sink = (e: MechEvent): void => void events.push(e);
    k.contact(ball, 500, ball, sink);
    expect(events.filter((e) => e.kind === 'save')).toHaveLength(1);
    k.contact(ball, 500, ball, sink);
    expect(events.filter((e) => e.kind === 'save')).toHaveLength(1);
    k.touch(ball);
    k.contact(ball, 500, ball, sink);
    expect(events.filter((e) => e.kind === 'save')).toHaveLength(2);
  });

  it('a dive reaches a post the walk cannot', () => {
    const shot = (): RigidBody => ballAt(600 + 150, 100 + 58 + 450, 0, -600);
    const dived = keeper({ speed: 150, diveSpeed: 900 });
    const walked = keeper({ speed: 150, diveSpeed: 0 });
    const dx = run(dived.k, shot(), 0.72);
    const wx = run(walked.k, shot(), 0.72);
    expect(Math.abs(dx - 750)).toBeLessThanOrEqual(HUMAN_KEEPER.radius);
    expect(Math.abs(wx - 750)).toBeGreaterThan(HUMAN_KEEPER.radius);
  });

  it('dive goes from 1 to 0 for the art', () => {
    const { k } = keeper({ speed: 150 });
    expect(k.dive).toBe(0);
    const ball = ballAt(750, 100 + 58 + 450, 0, -600);
    let peak = 0;
    for (let t = 0; t < 1.1; t += FIXED_DT) {
      k.move(FIXED_DT, ball, true, null);
      ball.y += ball.vy * FIXED_DT;
      peak = Math.max(peak, k.dive);
    }
    expect(peak).toBeGreaterThan(0.9);
    expect(k.dive).toBe(0);
  });
});

describe('who made the save', () => {
  it('a man says so, Mimi does not', () => {
    const heard: unknown[] = [];
    const goal = new Goal({ x: 800, lineY: 170, width: 220, depth: 64 });
    const man = new Keeper({ ...HUMAN_KEEPER, standOff: 58, speed: 160 }, new PhysicsWorld(), goal);
    const cat = new Cat({ speed: 160 }, new PhysicsWorld(), goal);
    const ball = createBody({ shape: circle(18), surface: 'ball', x: 800, y: 228 });
    man.contact(ball, 300, ball, (e) => heard.push(e.human ?? false));
    cat.contact(ball, 300, ball, (e) => heard.push(e.human ?? false));
    expect(heard).toEqual([true, false]);
  });
});
