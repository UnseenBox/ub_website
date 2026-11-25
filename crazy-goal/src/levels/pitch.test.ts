import { describe, expect, it } from 'vitest';
import { m, PITCH, pitchOf } from '../../data/levels/pitch';
import { Level } from './Level';
import type { Point } from './LevelDefinition';

function pointInPolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

describe('pitch tiers', () => {
  it('m() converts metres', () => expect(m(0, 9)).toEqual({ x: 800, y: 530 }));
  it.each([1, 2, 3, 4, 5] as const)('tier %i is centred on the goal and sized from the table', (t) => {
    const { arena, goal } = pitchOf(t);
    expect(arena.x + arena.w / 2).toBe(800);
    expect(arena.y).toBe(170);
    expect([arena.w, arena.h]).toEqual([PITCH[t].w, PITCH[t].h]);
    expect(goal.width).toBe(220);
  });
  it('pitchOf returns a fresh object each call', () => expect(pitchOf(1).arena).not.toBe(pitchOf(1).arena));
  it.each([1, 2, 3, 4, 5] as const)('a level builds on tier %i and its centre is playable', (t) => {
    const level = new Level({ id: `t${t}`, name: 't', hint: '', ...pitchOf(t), ballStart: m(0, 9), walls: [], mechanics: [], stars: [1, 1], tier: t });
    expect(pointInPolygon(m(0, PITCH[t].h / 80), level.playable)).toBe(true);
  });
});
