import { describe, expect, it } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { Level } from '../levels/Level';
import type { LevelDefinition } from '../levels/LevelDefinition';
import { fireShot } from '../levels/sweep';
import { Layer, circle } from '../physics/Collider';
import { FIXED_DT, PhysicsWorld } from '../physics/PhysicsWorld';
import { createBody, type RigidBody } from '../physics/RigidBody';
import type { MechEvent } from './Mechanic';
import { RIVAL, RIVAL_RADIUS, Rival, type RivalAct } from './Rival';

type Def = ConstructorParameters<typeof Rival>[0];

/** Where the unit rivals stand: off the origin, so a hard-coded 0 cannot pass for home. */
const HOME = { x: 400, y: 300 };
/** A point `dx, dy` from home. */
const at = (dx: number, dy: number): { x: number; y: number } => ({ x: HOME.x + dx, y: HOME.y + dy });

function rival(def: Partial<Def> & { act?: RivalAct } = {}): { r: Rival; world: PhysicsWorld } {
  const world = new PhysicsWorld();
  return { r: new Rival({ ...HOME, ...def }, world), world };
}

function ballAt(x: number, y: number, vx = 0, vy = 0, z = 0): RigidBody {
  const b = createBody({ shape: circle(10), surface: 'ball', isStatic: false, layer: Layer.Ball, mask: Layer.Solid | Layer.Net, x, y });
  b.vx = vx;
  b.vy = vy;
  b.z = z;
  return b;
}

/** A ball `dx, dy` from home. */
function ballNear(dx: number, dy: number, vx = 0, vy = 0, z = 0): RigidBody {
  return ballAt(HOME.x + dx, HOME.y + dy, vx, vy, z);
}

/** Runs the rival for `secs` while the ball flies straight on. */
function run(r: Rival, ball: RigidBody, secs: number, live = true): void {
  for (let i = 0; i < Math.round(secs / FIXED_DT); i++) {
    r.move(FIXED_DT, ball, live, null);
    ball.x += ball.vx * FIXED_DT;
    ball.y += ball.vy * FIXED_DT;
  }
}

/** Runs the rival for `secs` while the ball stays on its spot, whatever pace it claims to have. */
function hold(r: Rival, ball: RigidBody, secs: number, live = true): void {
  for (let i = 0; i < Math.round(secs / FIXED_DT); i++) r.move(FIXED_DT, ball, live, null);
}

/** Steps the rival, with the ball held, until he is moving. */
function untilMoving(r: Rival, ball: RigidBody): void {
  for (let i = 0; i < Math.round(1 / FIXED_DT); i++) {
    r.move(FIXED_DT, ball, true, null);
    if (r.body.vx !== 0 || r.body.vy !== 0) return;
  }
  throw new Error('he never moved');
}

function expectAt(r: Rival, p: { x: number; y: number }, digits = 6): void {
  expect(r.body.x).toBeCloseTo(p.x, digits);
  expect(r.body.y).toBeCloseTo(p.y, digits);
}

function expectVelocity(r: Rival, vx: number, vy: number): void {
  expect(r.body.vx).toBeCloseTo(vx, 6);
  expect(r.body.vy).toBeCloseTo(vy, 6);
}

const gap = (r: Rival, ball: RigidBody): number => Math.hypot(ball.x - r.body.x, ball.y - r.body.y);

describe('Rival', () => {
  it('is a mover body the ball bounces off', () => {
    const { r } = rival();
    expect(r.act).toBe('stand');
    expect(r.body.shape).toEqual({ kind: 'circle', r: RIVAL_RADIUS });
    expect(r.body.surface).toBe('rival');
    expect(r.body.restitution).toBe(0.5);
    expect(r.body.clear).toBe(62);
    expect(r.bodies).toEqual([r.body]);
    expect(r.anim).toBe('idle');
    expectAt(r, HOME);
  });

  it('keeps the tuning values', () => {
    expect(RIVAL_RADIUS).toBe(22);
    expect(RIVAL).toEqual({ clear: 62, jumpClear: 96, jumpFor: 0.35, jumpRange: 170, slideRange: 90, slideReach: 60, slideSpeed: 650, slideReaction: 0.15, pressTime: 0.4, pressGap: 48 });
  });

  it('a standing rival never moves', () => {
    const { r } = rival();
    const ball = ballNear(-600, 50, 240, 0);
    for (let i = 0; i < Math.round(5 / FIXED_DT); i++) {
      run(r, ball, FIXED_DT);
      expect(r.body.x).toBe(HOME.x);
      expect(r.body.y).toBe(HOME.y);
    }
    expect(r.anim).toBe('idle');
    expect(r.body.clear).toBe(RIVAL.clear);
  });

  it('a patrol is at its far point after length/speed seconds, pauses to turn and comes back', () => {
    // 140 units on the diagonal at 70 a second: two seconds.
    const { r } = rival({ act: 'patrol', to: at(84, 112), speed: 70 });
    const ball = ballNear(0, 900);
    run(r, ball, 1, false);
    expectAt(r, at(42, 56), 0);
    expectVelocity(r, 42, 56);
    expect(r.anim).toBe('run');
    run(r, ball, 1, false);
    expectAt(r, at(84, 112), 0);
    // The turn: he stands still on the far point for a moment.
    for (let i = 0; i < 2; i++) {
      run(r, ball, 0.2, false);
      expectAt(r, at(84, 112));
      expectVelocity(r, 0, 0);
      expect(r.anim).toBe('idle');
    }
    run(r, ball, 0.2, false);
    expectVelocity(r, -42, -56);
    expect(r.anim).toBe('run');
    run(r, ball, 0.85, false);
    expectAt(r, at(42, 56), 0);
  });

  it('reset() starts a patrol over from home, whether he was coming back or turning', () => {
    for (const before of [3.5, 2.2]) {
      const { r } = rival({ act: 'patrol', to: at(84, 112), speed: 70 });
      const ball = ballNear(0, 900);
      run(r, ball, before, false);
      r.reset();
      expectAt(r, HOME);
      expectVelocity(r, 0, 0);
      run(r, ball, 1, false);
      expectAt(r, at(42, 56), 0);
      expectVelocity(r, 42, 56);
    }
  });

  it('press moves step units toward the ball after pressTime', () => {
    const { r } = rival({ act: 'press', step: 80 });
    const ball = ballNear(180, 240);
    run(r, ball, 1);
    expectAt(r, HOME);
    r.touch(ball);
    run(r, ball, RIVAL.pressTime / 2);
    expectAt(r, at(24, 32), 0);
    // 80 units in 0.4 s along (0.6, 0.8).
    expectVelocity(r, 120, 160);
    expect(r.anim).toBe('run');
    run(r, ball, RIVAL.pressTime / 2);
    expectAt(r, at(48, 64));
    run(r, ball, 1);
    expectAt(r, at(48, 64));
    expectVelocity(r, 0, 0);
    expect(r.anim).toBe('idle');
    // The next kick takes him another step, and reset() sends him home.
    r.touch(ball);
    run(r, ball, RIVAL.pressTime);
    expectAt(r, at(96, 128));
    r.reset();
    expectAt(r, HOME);
    run(r, ball, 1);
    expectAt(r, HOME);
  });

  it('press never ends closer than pressGap to the ball', () => {
    const { r } = rival({ act: 'press', step: 100 });
    const ball = ballNear(30, 0);
    r.touch(ball);
    run(r, ball, 1);
    expect(gap(r, ball)).toBeCloseTo(48);
  });

  it('a long step stops at pressGap', () => {
    const { r } = rival({ act: 'press', step: 500 });
    const ball = ballNear(0, 200);
    r.touch(ball);
    run(r, ball, 1);
    expectAt(r, at(0, 200 - RIVAL.pressGap));
  });

  it('only a presser steps on a touch', () => {
    const { r } = rival({ act: 'stand', step: 100 });
    const ball = ballNear(0, 300);
    r.touch(ball);
    run(r, ball, 1);
    expectAt(r, HOME);
  });

  it('a presser or slider caught inside pressGap is moved out to it as soon as the ball is touched', () => {
    for (const act of ['press', 'slide'] as const) {
      const { r } = rival({ act, step: 100 });
      const ball = ballNear(18, 24);
      r.touch(ball);
      // At once, straight back along the line from the ball, so a quick kick cannot start inside him.
      expectAt(r, at(-10.8, -14.4));
      expect(gap(r, ball)).toBeCloseTo(RIVAL.pressGap);
      expectVelocity(r, 0, 0);
      expect(r.sortY).toBe(r.body.y);
      run(r, ball, 1, false);
      expectAt(r, at(-10.8, -14.4));
    }
  });

  it('a slider who lunged onto the resting ball is clear of it for the next kick', () => {
    const { r } = rival({ act: 'slide' });
    const ball = ballNear(70, 0, 0, 25);
    hold(r, ball, 0.4);
    expectAt(r, at(60, 0));
    ball.vy = 0;
    r.touch(ball);
    expectAt(r, at(22, 0));
    hold(r, ball, 0.5, false);
    expectAt(r, at(22, 0));
  });

  it('a touch in the middle of a lunge ends it, clear of the ball', () => {
    const { r } = rival({ act: 'slide' });
    const ball = ballNear(40, 0, 0, 25);
    untilMoving(r, ball);
    r.touch(ball);
    expectAt(r, at(-8, 0));
    expectVelocity(r, 0, 0);
    hold(r, ball, 0.5, false);
    expectAt(r, at(-8, 0));
    expect(r.anim).toBe('idle');
  });

  it('a ball right under a presser or slider still leaves him pressGap away', () => {
    for (const act of ['press', 'slide'] as const) {
      const { r } = rival({ act });
      const ball = ballNear(0, 0);
      r.touch(ball);
      expect(gap(r, ball)).toBeCloseTo(RIVAL.pressGap);
      run(r, ball, 1, false);
      expect(gap(r, ball)).toBeCloseTo(RIVAL.pressGap);
    }
  });

  it('a touch leaves a slider outside the gap, and everyone else, where they are', () => {
    const slider = rival({ act: 'slide' }).r;
    slider.touch(ballNear(60, 0));
    expectAt(slider, HOME);
    for (const def of [{ act: 'stand' }, { act: 'jump' }, { act: 'patrol', to: at(84, 112) }] as const) {
      const { r } = rival(def);
      r.touch(ballNear(30, 0));
      expectAt(r, HOME);
    }
  });

  it('a jumper jumps for an airborne ball in range and lands again', () => {
    const { r } = rival({ act: 'jump' });
    const ball = ballNear(150, 0, 0, 0, 40);
    run(r, ball, FIXED_DT);
    expect(r.body.clear).toBe(96);
    expect(r.anim).toBe('jump');
    run(r, ball, 0.3);
    expect(r.body.clear).toBe(96);
    run(r, ball, 0.1);
    expect(r.body.clear).toBe(62);
    expect(r.anim).toBe('idle');
    // One jump a kick; a new kick lets him go up again.
    run(r, ball, 0.5);
    expect(r.body.clear).toBe(62);
    r.touch(ball);
    run(r, ball, FIXED_DT);
    expect(r.body.clear).toBe(96);
    // So does a reset, which first puts him back on his feet.
    run(r, ball, 0.5);
    r.reset();
    expect(r.body.clear).toBe(62);
    run(r, ball, FIXED_DT);
    expect(r.body.clear).toBe(96);
    r.reset();
    expect(r.body.clear).toBe(62);
    expect(r.anim).toBe('idle');
  });

  it('a jumper stays down for a ground ball, a far one and one that is not live', () => {
    for (const [ball, live] of [
      [ballNear(150, 0), true],
      [ballNear(200, 0, 0, 0, 40), true],
      [ballNear(150, 0, 0, 0, 40), false],
    ] as const) {
      const { r } = rival({ act: 'jump' });
      run(r, ball, 0.2, live);
      expect(r.body.clear).toBe(62);
      expect(r.anim).toBe('idle');
    }
  });

  it('a slider lunges at a close ground ball only', () => {
    const { r } = rival({ act: 'slide' });
    const ball = ballNear(80, 150, 0, -200);
    // In range from 41 below him (t = 0.55 s). Nothing happens until his reaction is over.
    run(r, ball, 0.65);
    expectAt(r, HOME);
    run(r, ball, 0.1);
    expect(r.anim).toBe('slide');
    run(r, ball, 0.6);
    expect(gap(r, ballNear(0, 0))).toBeCloseTo(RIVAL.slideReach);
    expect(r.body.x).toBeGreaterThan(HOME.x);
    expect(r.anim).toBe('idle');
    expectVelocity(r, 0, 0);
    r.reset();
    expectAt(r, HOME);

    const far = rival({ act: 'slide' }).r;
    run(far, ballNear(150, 150, 0, -200), 1.5);
    expectAt(far, HOME);
  });

  it('a lunge runs at slideSpeed toward where the ball was, for slideReach', () => {
    const { r } = rival({ act: 'slide' });
    const ball = ballNear(48, 64, 100, 0);
    untilMoving(r, ball);
    // 650 a second along (0.6, 0.8).
    expectVelocity(r, 390, 520);
    expect(r.anim).toBe('slide');
    hold(r, ball, 0.5);
    expectAt(r, at(36, 48));
    expectVelocity(r, 0, 0);
  });

  it('a slider lunges once a kick, and again after a touch or a reset', () => {
    const { r } = rival({ act: 'slide' });
    /** A ball rolling past, 80 to his side; returns how far he went for it. */
    const pass = (): number => {
      const from = { x: r.body.x, y: r.body.y };
      run(r, ballAt(from.x + 80, from.y + 150, 0, -200), 1.5);
      return Math.hypot(r.body.x - from.x, r.body.y - from.y);
    };
    expect(pass()).toBeCloseTo(RIVAL.slideReach);
    expect(pass()).toBe(0);
    r.touch(ballAt(r.body.x + 300, r.body.y));
    expect(pass()).toBeCloseTo(RIVAL.slideReach);
    expect(pass()).toBe(0);
    r.reset();
    expectAt(r, HOME);
    expect(pass()).toBeCloseTo(RIVAL.slideReach);
  });

  it('a slider starts his reaction over after the ball has been in the air or out of play', () => {
    for (const [z, live] of [
      [40, true],
      [0, false],
    ] as const) {
      const { r } = rival({ act: 'slide' });
      const ball = ballNear(60, 0, 100, 0);
      hold(r, ball, 0.1);
      ball.z = z;
      hold(r, ball, 0.05, live);
      ball.z = 0;
      hold(r, ball, 0.1);
      expectAt(r, HOME);
      hold(r, ball, 0.2);
      expectAt(r, at(60, 0));
    }
  });

  it('a slider stays put for a ball in the air, at rest or not live', () => {
    for (const [ball, live] of [
      [ballNear(80, 40, 0, -100, 40), true],
      [ballNear(60, 0), true],
      [ballNear(80, 40, 0, -100), false],
    ] as const) {
      const { r } = rival({ act: 'slide' });
      run(r, ball, 0.6, live);
      expectAt(r, HOME);
    }
  });

  it('announces one tackle per kick', () => {
    const { r } = rival();
    const ball = ballNear(0, 30);
    const heard: MechEvent[] = [];
    const sink = (e: MechEvent): void => void heard.push(e);
    r.contact(r.body, 10, ball, sink);
    expect(heard).toEqual([]);
    r.contact(r.body, 600, ball, sink);
    r.contact(r.body, 600, ball, sink);
    expect(heard).toEqual([{ kind: 'tackle', ...at(0, 30), strength: 0.5 }]);
    r.touch(ball);
    r.contact(r.body, 600, ball, sink);
    expect(heard).toHaveLength(2);
    r.reset();
    r.contact(r.body, 600, ball, sink);
    expect(heard).toHaveLength(3);
  });
});

describe('Rival in a level', () => {
  const def: LevelDefinition = { id: 'r', name: 'r', hint: '', ...pitchOf(1), ballStart: m(0, 12), walls: [], mechanics: [{ type: 'rival', ...m(0, 6) }], stars: [1, 1] as const, tier: 1 as const };

  it('is built from its definition and listed in rivals', () => {
    const level = new Level(def);
    expect(level.rivals).toHaveLength(1);
    expect(level.rivals[0]).toBeInstanceOf(Rival);
    expect(level.mechanics).toContain(level.rivals[0]);
    expect(level.world.movers).toContain(level.rivals[0].body);
  });

  it('a ball struck at him bounces off and the sink hears the tackle', () => {
    const level = new Level(def);
    const ball = ballAt(m(0, 8).x, m(0, 8).y, 0, -600);
    const heard: string[] = [];
    for (let i = 0; i < 240; i++) level.step(ball, FIXED_DT, true, null, (e) => heard.push(e.kind));
    expect(heard).toEqual(['tackle']);
    expect(ball.y).toBeGreaterThan(m(0, 6).y);
  });

  it('a lob flies over a standing rival, a ground shot does not', () => {
    expect(fireShot(def, 0, -90, 0.7)).toBeNull();
    // A soft lob clears the 62-high rival and drops under the 64-high bar; a hard one sails over the bar.
    expect([0.05, 0.1, 0.15, 0.2, 0.3].some((p) => fireShot(def, 0, -90, p, 0, { air: true, bend: 0 }) !== null)).toBe(true);
  });
});

describe('a guard who can see', () => {
  const SIGHT = { range: 250, spread: 0.6 };
  const spotted = (events: MechEvent[]) => events.filter((e) => e.kind === 'spotted').length;
  /** Runs him with the ball live, writing down what he announces. */
  const watch = (r: Rival, ball: RigidBody, secs: number): MechEvent[] => {
    const events: MechEvent[] = [];
    for (let i = 0; i < Math.round(secs / FIXED_DT); i++) r.move(FIXED_DT, ball, true, (e) => events.push(e));
    return events;
  };

  it('spots a live ball inside his cone, and says so once', () => {
    const { r } = rival({ sight: SIGHT });
    const events = watch(r, ballNear(0, 120), 0.5);
    expect(r.alerted).toBe(true);
    expect(spotted(events)).toBe(1);
  });

  it('does not see a ball behind him, beyond his range, or above his reach', () => {
    for (const ball of [ballNear(0, -120), ballNear(0, 400), ballNear(0, 120, 0, 0, RIVAL.clear + 10)]) {
      const { r } = rival({ sight: SIGHT });
      expect(spotted(watch(r, ball, 0.5))).toBe(0);
      expect(r.alerted).toBe(false);
    }
  });

  it('does not see a ball that is waiting on its spot', () => {
    const { r } = rival({ sight: SIGHT });
    const events: MechEvent[] = [];
    for (let i = 0; i < 30; i++) r.move(FIXED_DT, ballNear(0, 120), false, (e) => events.push(e));
    expect(r.alerted).toBe(false);
  });

  it('keeps looking his own way until he is alerted, instead of turning to the ball', () => {
    const { r } = rival({ sight: SIGHT });
    watch(r, ballNear(0, -120), 0.5);
    expect(r.facing).toBeCloseTo(Math.PI / 2);
  });

  it('turns his cone with him as he patrols', () => {
    const { r } = rival({ act: 'patrol', to: at(200, 0), speed: 200, sight: SIGHT });
    hold(r, ballNear(0, -500), 0.3, false);
    const b = r.body;
    expect(r.sees(ballAt(b.x + 100, b.y, 0, 0, 0))).toBe(true);
    expect(r.sees(ballAt(b.x - 100, b.y, 0, 0, 0))).toBe(false);
    // Past the far end, turned round: the other way.
    hold(r, ballNear(0, -500), 2, false);
    expect(r.sees(ballAt(r.body.x - 100, r.body.y, 0, 0, 0))).toBe(true);
    expect(r.sees(ballAt(r.body.x + 100, r.body.y, 0, 0, 0))).toBe(false);
  });

  it('rushes the ball on the next kick once alerted, like a presser', () => {
    const { r } = rival({ sight: SIGHT });
    const ball = ballNear(0, 200);
    watch(r, ballNear(0, 120), 0.2);
    r.touch(ball);
    hold(r, ball, 0.6);
    expect(Math.hypot(ball.x - r.body.x, ball.y - r.body.y)).toBeLessThan(200 - 40);
  });

  it('a retry clears the alarm', () => {
    const { r } = rival({ sight: SIGHT });
    watch(r, ballNear(0, 120), 0.2);
    r.reset();
    expect(r.alerted).toBe(false);
  });

  it('a guard without sight never sees anything', () => {
    const { r } = rival();
    expect(spotted(watch(r, ballNear(0, 120), 0.5))).toBe(0);
    expect(r.sight).toBeNull();
  });
});
