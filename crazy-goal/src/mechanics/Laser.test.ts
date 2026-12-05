import { describe, expect, it } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { Level } from '../levels/Level';
import type { LevelDefinition } from '../levels/LevelDefinition';
import { circle, Layer } from '../physics/Collider';
import { FIXED_DT } from '../physics/PhysicsWorld';
import { createBody, type RigidBody } from '../physics/RigidBody';
import { Laser, LASER } from './Laser';

/** A level with one laser straight across the way to the goal, 6 m out. */
const def = (laser: Partial<{ on: number; off: number; phase: number }> = {}): LevelDefinition => ({
  id: 'l',
  name: 'l',
  hint: '',
  ...pitchOf(1),
  ballStart: m(0, 12),
  walls: [],
  mechanics: [{ type: 'laser', x1: m(-6, 6).x, y1: m(-6, 6).y, x2: m(6, 6).x, y2: m(6, 6).y, ...laser }],
  stars: [1, 1] as const,
  tier: 1 as const,
});

const ball = (): RigidBody => {
  const b = createBody({ shape: circle(10), surface: 'ball', isStatic: false, layer: Layer.Ball, mask: Layer.Solid | Layer.Net, ...m(0, 9) });
  b.vy = -700;
  return b;
};

/** Runs the level for `secs` with the ball waiting, then lets the ball fly for one second. Where it ends up, in y. */
function shootAfter(level: Level, secs: number): number {
  const b = ball();
  const waiting = createBody({ shape: circle(10), surface: 'ball', isStatic: false, layer: Layer.Ball, mask: Layer.Solid, ...m(0, 12) });
  for (let t = 0; t < secs - 1e-9; t += FIXED_DT) level.step(waiting, FIXED_DT, false, null, null);
  for (let i = 0; i < Math.round(1 / FIXED_DT); i++) level.step(b, FIXED_DT, true, null, null);
  return b.y;
}

const laserOf = (level: Level): Laser => level.mechanics.find((x) => x instanceof Laser) as Laser;

describe('a blinking laser', () => {
  it('bounces the ball like a wall while it is lit', () => {
    // Lit from the start, for longer than the shot.
    expect(shootAfter(new Level(def({ on: 5, off: 1 })), 0)).toBeGreaterThan(m(0, 6).y);
  });

  it('lets the ball through while it is off', () => {
    // Off from the start: the phase puts it in the dark part of its rhythm.
    expect(shootAfter(new Level(def({ on: 1, off: 5, phase: 1 })), 0)).toBeLessThan(m(0, 6).y);
  });

  it('keeps its rhythm, and warns before it lights', () => {
    const level = new Level(def({ on: 1, off: 1 }));
    const laser = laserOf(level);
    const seen: string[] = [];
    const b = ball();
    for (let i = 0; i < Math.round(2 / FIXED_DT); i++) {
      level.step(b, FIXED_DT, false, null, null);
      seen.push(laser.lit ? 'on' : laser.warn ? 'warn' : 'off');
    }
    const at = (s: number): string => seen[Math.round(s / FIXED_DT) - 1];
    expect([at(0.5), at(1.5), at(2 - LASER.warnFor / 2)]).toEqual(['on', 'off', 'warn']);
  });

  it('does not light while the ball is inside the beam', () => {
    const level = new Level(def({ on: 1, off: 1, phase: 1 }));
    const laser = laserOf(level);
    const b = ball();
    b.vy = 0;
    b.x = m(0, 6).x;
    b.y = m(0, 6).y;
    // Past the end of the dark part, with the ball sitting in the beam.
    for (let i = 0; i < Math.round(1.2 / FIXED_DT); i++) level.step(b, FIXED_DT, false, null, null);
    expect(laser.lit).toBe(false);
    b.y = m(0, 9).y;
    level.step(b, FIXED_DT, false, null, null);
    expect(laser.lit).toBe(true);
  });

  it('starts its rhythm again on a reset, so the same kick does the same thing', () => {
    const level = new Level(def({ on: 1, off: 1 }));
    const first = shootAfter(level, 1.5);
    level.resetShot();
    expect(shootAfter(level, 1.5)).toBeCloseTo(first, 6);
  });
});
