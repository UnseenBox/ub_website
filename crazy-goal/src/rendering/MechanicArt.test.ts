import { describe, expect, it } from 'vitest';
import { m, pitchOf } from '../../data/levels/pitch';
import { Ball } from '../ball/Ball';
import { ChanceState, touchesFor } from '../core/Chance';
import { Level } from '../levels/Level';
import type { LevelDefinition } from '../levels/LevelDefinition';
import { MATE } from '../mechanics/Mate';
import { drawMechanicGround, drawMechanicSolid, PASS_RING } from './MechanicArt';
import type { PitchScene } from './playerLooks';

/** The starter, two mates and a tyre. */
function scene(over: Partial<LevelDefinition> = {}): PitchScene {
  const level = new Level({
    id: 'rings',
    name: 'rings',
    hint: '',
    ...pitchOf(1),
    ballStart: m(0, 12),
    walls: [],
    mechanics: [{ type: 'mate', ...m(4, 8) }, { type: 'mate', ...m(-4, 8) }, { type: 'tyre', ...m(0, 5) }],
    stars: [1, 1],
    tier: 1,
    ...over,
  });
  return { level, ball: new Ball(level.def.ballStart.x, level.def.ballStart.y), chance: new ChanceState(touchesFor(level.def)), state: 'aiming', aimed: -1 };
}

interface Ring {
  x: number;
  y: number;
  r: number;
  colour: string;
}

/**
 * What a drawing routine puts down, in order: the circles it strokes in a ring colour, and the fills in the players'
 * shadow colour.
 */
function record(draw: (ctx: CanvasRenderingContext2D) => void): { rings: Ring[]; order: ('ring' | 'shadow')[] } {
  const rings: Ring[] = [];
  const order: ('ring' | 'shadow')[] = [];
  const colours: string[] = [PASS_RING.open, PASS_RING.aimed];
  let arc: Omit<Ring, 'colour'> | null = null;
  const own: Record<string, (...a: number[]) => void> = {
    beginPath: () => void (arc = null),
    arc: (x, y, r) => void (arc = { x, y, r }),
    stroke: () => {
      const colour = String(state.strokeStyle);
      if (!arc || !colours.includes(colour)) return;
      rings.push({ ...arc, colour });
      order.push('ring');
    },
    fill: () => {
      if (String(state.fillStyle).startsWith('rgba(44,52,112')) order.push('shadow');
    },
  };
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (s, key: string) => own[key] ?? s[key] ?? (() => {}),
    set: (s, key: string, value) => {
      s[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  draw(ctx);
  return { rings, order };
}

/** The rings laid on the ground by every mechanic of the scene. */
const rings = (s: PitchScene, time = 0): Ring[] => record((ctx) => s.level.mechanics.forEach((x) => drawMechanicGround(ctx, x, time, s))).rings;

describe('pass rings', () => {
  it('lie under each mate who can receive the next kick, as wide as his reach, and under nobody else', () => {
    const s = scene();
    const [, a, b] = s.level.mates;
    const found = rings(s);
    expect(found.map((r) => [r.x, r.y, r.colour])).toEqual([
      [a.x, a.y, PASS_RING.open],
      [b.x, b.y, PASS_RING.open],
    ]);
    for (const r of found) expect(Math.abs(r.r - MATE.control)).toBeLessThanOrEqual(3);
  });

  it('turn green for the mate the aim line reaches, and only for him', () => {
    const s = scene();
    s.aimed = 2;
    expect(PASS_RING.aimed).not.toBe(PASS_RING.open);
    expect(rings(s).map((r) => r.colour)).toEqual([PASS_RING.open, PASS_RING.aimed]);
  });

  it('are gone when only one touch is left, and while the ball is not waiting or flying', () => {
    expect(rings(scene({ touches: 1 }))).toEqual([]);
    const s = scene();
    s.state = 'goal';
    expect(rings(s)).toEqual([]);
  });

  it('go by the receive rule, not by whether the mate is open this step', () => {
    const s = scene();
    s.state = 'ready';
    for (const mate of s.level.mates) mate.enabled = false;
    expect(rings(s)).toHaveLength(2);
    s.state = 'received';
    for (const mate of s.level.mates) mate.enabled = true;
    expect(rings(s)).toEqual([]);
  });

  it('follow a runner', () => {
    const s = scene();
    const mate = s.level.mates[1];
    mate.x += 120;
    expect(rings(s)[0].x).toBe(mate.x);
  });

  it('pulse', () => {
    const s = scene();
    const sizes = [0, 0.2, 0.4, 0.6, 0.8].map((t) => rings(s, t)[0].r);
    expect(new Set(sizes).size).toBeGreaterThan(1);
    for (const r of sizes) expect(Math.abs(r - MATE.control)).toBeLessThanOrEqual(3);
  });

  it('are on the ground, before his shadow, and never drawn again with the players', () => {
    const s = scene();
    const mate = s.level.mates[1];
    expect(record((ctx) => drawMechanicGround(ctx, mate, 0, s)).order).toEqual(['ring', 'shadow']);
    expect(record((ctx) => s.level.mechanics.forEach((x) => drawMechanicSolid(ctx, x, 0, s))).rings).toEqual([]);
  });
});
