import { describe, expect, it } from 'vitest';
import type { Shot } from '../ball/ShotController';
import { Goal } from '../goal/Goal';
import { circle } from '../physics/Collider';
import { createBody } from '../physics/RigidBody';
import { pass } from './shot.fixture';
import { ShotAnalyzer } from './ShotAnalyzer';

const goal = new Goal({ x: 800, lineY: 170, width: 220, depth: 64 });
const aim = { launchX: 800, launchY: 800, dirX: 0, dirY: -1, power: 0.5 } as Shot;
const ball = () => createBody({ shape: circle(18), surface: 'ball', x: 800, y: 800 });
const keeper = { y: 300, clear: 72 };

/** Carries the ball from y = 400 to y = 200 at height `z`, tracking it on the way. */
function fly(a: ShotAnalyzer, z: number): void {
  const b = ball();
  for (let y = 400; y >= 200; y -= 20) {
    b.y = y;
    b.z = z;
    a.track(b, 1 / 240, goal, keeper);
  }
}

describe('lobbing the keeper', () => {
  it('is crossing his depth higher than he can reach', () => {
    const a = new ShotAnalyzer();
    a.begin(aim, goal);
    fly(a, 90);
    expect(a.finish(true, ball(), goal, true).overKeeper).toBe(true);
  });

  it('is not a ball that passes at his height', () => {
    const a = new ShotAnalyzer();
    a.begin(aim, goal);
    fly(a, 40);
    expect(a.finish(true, ball(), goal, true).overKeeper).toBe(false);
  });

  it('is forgotten when the next kick begins', () => {
    const a = new ShotAnalyzer();
    a.begin(aim, goal);
    fly(a, 90);
    a.begin(aim, goal);
    expect(a.finish(true, ball(), goal, true).overKeeper).toBe(false);
  });
});

describe('the facts of the whole chance', () => {
  it('a lone shot has no passes, is the first kick, and counts its own defender touches', () => {
    const a = new ShotAnalyzer();
    a.begin(aim, goal);
    a.registerContact('rival', 7, 300);
    const r = a.finish(true, ball(), goal, false);
    expect([r.passes, r.matesTotal, r.firstKick, r.rivalTouches, r.mimi]).toEqual([[], 0, true, 1, true]);
  });

  it('a chance hands in its passes, mates, defender touches and keeper', () => {
    const a = new ShotAnalyzer();
    a.begin(aim, goal);
    const passes = [pass(0, 1)];
    const r = a.finish(true, ball(), goal, true, { passes, matesTotal: 2, firstKick: false, rivalTouches: 3, mimi: false, spotted: false });
    expect([r.passes, r.matesTotal, r.firstKick, r.rivalTouches, r.mimi]).toEqual([passes, 2, false, 3, false]);
  });
});
