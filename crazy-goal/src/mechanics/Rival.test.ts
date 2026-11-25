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

function rival(def: Partial<Def> & { act?: RivalAct } = {}): { r: Rival; world: PhysicsWorld } {
  const world = new PhysicsWorld();
  return { r: new Rival({ x: 0, y: 0, ...def }, world), world };
}

function ballAt(x: number, y: number, vx = 0, vy = 0, z = 0): RigidBody {
  const b = createBody({ shape: circle(10), surface: 'ball', isStatic: false, layer: Layer.Ball, mask: Layer.Solid | Layer.Net, x, y });
  b.vx = vx;
  b.vy = vy;
  b.z = z;
  return b;
}

/** Runs the rival for `secs` while the ball flies straight on. */
function run(r: Rival, ball: RigidBody, secs: number, live = true): void {
  for (let i = 0; i < Math.round(secs / FIXED_DT); i++) {
    r.move(FIXED_DT, ball, live, null);
    ball.x += ball.vx * FIXED_DT;
    ball.y += ball.vy * FIXED_DT;
  }
}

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
  });

  it('keeps the tuning values', () => {
    expect(RIVAL_RADIUS).toBe(22);
    expect(RIVAL).toEqual({ clear: 62, jumpClear: 96, jumpFor: 0.35, jumpRange: 170, slideRange: 90, slideReach: 60, slideSpeed: 650, slideReaction: 0.15, pressTime: 0.4, pressGap: 48 });
  });

  it('a standing rival never moves', () => {
    const { r } = rival();
    const ball = ballAt(-600, 50, 240, 0);
    for (let i = 0; i < Math.round(5 / FIXED_DT); i++) {
      run(r, ball, FIXED_DT);
      expect(r.body.x).toBe(0);
      expect(r.body.y).toBe(0);
    }
    expect(r.anim).toBe('idle');
    expect(r.body.clear).toBe(RIVAL.clear);
  });

  it('a patrol is at its far point after length/speed seconds, and reset() starts it over', () => {
    const { r } = rival({ act: 'patrol', to: { x: 140, y: 0 }, speed: 70 });
    const ball = ballAt(0, 900);
    run(r, ball, 1, false);
    expect(r.body.x).toBeCloseTo(70, 0);
    expect(r.body.vx).toBeCloseTo(70);
    expect(r.anim).toBe('run');
    run(r, ball, 1, false);
    expect(r.body.x).toBeCloseTo(140, 0);
    // He turns round and comes back.
    run(r, ball, 1.5, false);
    expect(r.body.x).toBeLessThan(100);
    expect(r.body.vx).toBeCloseTo(-70);
    r.reset();
    expect(r.body.x).toBe(0);
    expect(r.body.vx).toBe(0);
    run(r, ball, 1, false);
    expect(r.body.x).toBeCloseTo(70, 0);
  });

  it('press moves step units toward the ball after pressTime', () => {
    const { r } = rival({ act: 'press', step: 80 });
    const ball = ballAt(0, 300);
    run(r, ball, 1);
    expect(r.body.y).toBe(0);
    r.touch(ball);
    run(r, ball, RIVAL.pressTime / 2);
    expect(r.body.y).toBeCloseTo(40, 0);
    expect(r.anim).toBe('run');
    run(r, ball, RIVAL.pressTime / 2);
    expect(r.body.x).toBeCloseTo(0);
    expect(r.body.y).toBeCloseTo(80);
    run(r, ball, 1);
    expect(r.body.y).toBeCloseTo(80);
    expect(r.body.vy).toBe(0);
    expect(r.anim).toBe('idle');
    // The next kick takes him another step, and reset() sends him home.
    r.touch(ball);
    run(r, ball, RIVAL.pressTime);
    expect(r.body.y).toBeCloseTo(160);
    r.reset();
    expect(r.body.y).toBe(0);
    run(r, ball, 1);
    expect(r.body.y).toBe(0);
  });

  it('press never ends closer than pressGap to the ball', () => {
    const { r } = rival({ act: 'press', step: 100 });
    const ball = ballAt(30, 0);
    r.touch(ball);
    run(r, ball, 1);
    expect(Math.hypot(ball.x - r.body.x, ball.y - r.body.y)).toBeCloseTo(48);
  });

  it('a long step stops at pressGap', () => {
    const { r } = rival({ act: 'press', step: 500 });
    const ball = ballAt(0, 200);
    r.touch(ball);
    run(r, ball, 1);
    expect(r.body.y).toBeCloseTo(200 - RIVAL.pressGap);
  });

  it('only a presser steps on a touch', () => {
    const { r } = rival({ act: 'stand', step: 100 });
    const ball = ballAt(0, 300);
    r.touch(ball);
    run(r, ball, 1);
    expect(r.body.y).toBe(0);
  });

  it('a jumper jumps for an airborne ball in range and lands again', () => {
    const { r } = rival({ act: 'jump' });
    const ball = ballAt(150, 0, 0, 0, 40);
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
    r.reset();
    expect(r.body.clear).toBe(62);
  });

  it('a jumper stays down for a ground ball, a far one and one that is not live', () => {
    for (const [ball, live] of [
      [ballAt(150, 0), true],
      [ballAt(200, 0, 0, 0, 40), true],
      [ballAt(150, 0, 0, 0, 40), false],
    ] as const) {
      const { r } = rival({ act: 'jump' });
      run(r, ball, 0.2, live);
      expect(r.body.clear).toBe(62);
      expect(r.anim).toBe('idle');
    }
  });

  it('a slider lunges at a close ground ball only', () => {
    const { r } = rival({ act: 'slide' });
    const ball = ballAt(80, 150, 0, -200);
    // In range from y = 41 (t = 0.55 s). Nothing happens until his reaction is over.
    run(r, ball, 0.65);
    expect(r.body.x).toBe(0);
    run(r, ball, 0.1);
    expect(r.anim).toBe('slide');
    run(r, ball, 0.6);
    const moved = Math.hypot(r.body.x, r.body.y);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(RIVAL.slideReach + 1e-6);
    expect(r.body.x).toBeGreaterThan(0);
    expect(r.anim).toBe('idle');
    expect(r.body.vx).toBe(0);
    r.reset();
    expect(r.body.x).toBe(0);
    expect(r.body.y).toBe(0);

    const far = rival({ act: 'slide' }).r;
    run(far, ballAt(150, 150, 0, -200), 1.5);
    expect(far.body.x).toBe(0);
    expect(far.body.y).toBe(0);
  });

  it('a slider stays put for a ball in the air, at rest or not live', () => {
    for (const [ball, live] of [
      [ballAt(80, 40, 0, -100, 40), true],
      [ballAt(60, 0), true],
      [ballAt(80, 40, 0, -100), false],
    ] as const) {
      const { r } = rival({ act: 'slide' });
      run(r, ball, 0.6, live);
      expect(r.body.x).toBe(0);
      expect(r.body.y).toBe(0);
    }
  });

  it('announces one tackle per kick', () => {
    const { r } = rival();
    const ball = ballAt(0, 30);
    const heard: MechEvent[] = [];
    const sink = (e: MechEvent): void => void heard.push(e);
    r.contact(r.body, 10, ball, sink);
    expect(heard).toEqual([]);
    r.contact(r.body, 600, ball, sink);
    r.contact(r.body, 600, ball, sink);
    expect(heard).toEqual([{ kind: 'tackle', x: 0, y: 30, strength: 0.5 }]);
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
