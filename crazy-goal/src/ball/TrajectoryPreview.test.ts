import { describe, expect, it } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { Level } from '../levels/Level';
import type { Point } from '../levels/LevelDefinition';
import { airSpeed } from '../physics/Flight';
import { Ball } from './Ball';
import { speedForPower } from './ShotController';
import { TrajectoryPreview } from './TrajectoryPreview';

/** An empty pitch with the ball low down on it, and the aim line of one kick straight up. */
function look(power: number, air = false): TrajectoryPreview {
  const spot = m(0, 20);
  const level = new Level({ id: 'preview', name: 'preview', hint: '', ...pitchOf(1), ballStart: spot, walls: [], mechanics: [], stars: [1, 1], tier: 1 });
  const ball = new Ball(spot.x, spot.y);
  const preview = new TrajectoryPreview(ball.radius);
  preview.compute(level, ball.body, 0, -1, air ? airSpeed(power) : speedForPower(power), power, null, { air, bend: 0 });
  return preview;
}

/** The dots that pass both limits, read straight from the arrays. */
function expected(p: TrajectoryPreview, maxHeight: number, maxSpeed: number): (Point & { t: number })[] {
  const out: (Point & { t: number })[] = [];
  for (let i = 0; i < p.count; i++) if (p.zs[i] <= maxHeight && p.speeds[i] <= maxSpeed) out.push({ x: p.points[i * 2], y: p.points[i * 2 + 1], t: p.times[i] });
  return out;
}

describe('TrajectoryPreview', () => {
  it('keeps the speed of the ball at every dot, beside its height', () => {
    const p = look(0.5);
    expect(p.count).toBeGreaterThan(5);
    expect(p.speeds[0]).toBeLessThan(speedForPower(0.5));
    expect(p.speeds[0]).toBeGreaterThan(speedForPower(0.5) * 0.9);
    for (let i = 1; i < p.count; i++) expect(p.speeds[i]).toBeLessThan(p.speeds[i - 1]);
    // The dots are 1/30 s apart, so the gap between two of them is about the speed over 30.
    expect((p.points[1] - p.points[3]) * 30).toBeCloseTo(p.speeds[1], -2);
    for (let i = 0; i < p.count; i++) expect(p.zs[i]).toBe(0);
  });

  it('catchable keeps only the dots slow enough, in the order the line runs', () => {
    const p = look(0.5);
    const limit = p.speeds[p.count >> 1];
    const kept = p.catchable(70, limit);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(p.count);
    expect(kept).toEqual(expected(p, 70, limit));
    expect(p.catchable(70, 0)).toEqual([]);
  });

  it('catchable leaves out the dots too high to take', () => {
    const p = look(0.2, true);
    const kept = p.catchable(70, 5000);
    expect(Math.max(...p.zs.subarray(0, p.count))).toBeGreaterThan(70);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(p.count);
    expect(kept).toEqual(expected(p, 70, 5000));
  });

  it('stopAt ends the line at the first dot someone takes', () => {
    const p = look(0.5);
    const sixth = p.points[11];
    p.stopAt((_x, y) => y <= sixth);
    expect(p.count).toBe(6);
    p.stopAt(() => false);
    expect(p.count).toBe(6);
  });

  it('catchable fills the same list with the same points each time, and nothing once the line is cleared', () => {
    const p = look(0.5);
    const first = p.catchable(70, 5000);
    const dot = first[0];
    expect(first).toHaveLength(p.count);
    expect(p.catchable(70, p.speeds[p.count >> 1])).toBe(first);
    expect(p.catchable(70, 5000)[0]).toBe(dot);
    p.clear();
    expect(p.catchable(70, 5000)).toBe(first);
    expect(first).toEqual([]);
  });
});
