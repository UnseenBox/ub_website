import { describe, expect, it } from 'vitest';
import { AWAY_KEEPER, CLUBS, HOME_KEEPER, type Kit } from '../../data/clubs';
import { drawFootballer, drawFootballerShadow, type Footballer, type Pose } from './PlayerArt';

const POSES: readonly Pose[] = ['idle', 'run', 'call', 'kick', 'cheer', 'dive', 'jump', 'slide'];
const KITS: readonly Kit[] = [...Object.values(CLUBS).map((c) => c.kit), HOME_KEEPER, AWAY_KEEPER];

interface Trace {
  /** Every point a path was taken through, with the radius round it for arcs and ellipses. */
  marks: { x: number; y: number; r: number }[];
  numbers: number[];
  fills: string[];
  texts: string[];
  depth: number;
}

/** A canvas that draws nothing and remembers what it was asked to draw, in the coordinates it was given. */
function recorder(): { ctx: CanvasRenderingContext2D; trace: Trace } {
  const trace: Trace = { marks: [], numbers: [], fills: [], texts: [], depth: 0 };
  const state: Record<string, unknown> = {};
  const note = (...n: number[]): void => void trace.numbers.push(...n);
  const mark = (x: number, y: number, r = 0): void => void trace.marks.push({ x, y, r });
  const methods: Record<string, (...a: never[]) => unknown> = {
    save: () => trace.depth++,
    restore: () => trace.depth--,
    beginPath: () => {},
    closePath: () => {},
    stroke: () => {},
    clip: () => {},
    fill: () => trace.fills.push(String(state.fillStyle)),
    fillText: (s: string, x: number, y: number) => {
      trace.texts.push(s);
      note(x, y);
    },
    moveTo: (x: number, y: number) => {
      note(x, y);
      mark(x, y);
    },
    lineTo: (x: number, y: number) => {
      note(x, y);
      mark(x, y);
    },
    quadraticCurveTo: (a: number, b: number, x: number, y: number) => {
      note(a, b, x, y);
      mark(x, y);
    },
    arc: (x: number, y: number, r: number, from: number, to: number) => {
      note(x, y, r, from, to);
      mark(x, y, r);
    },
    ellipse: (x: number, y: number, rx: number, ry: number, rot: number, from: number, to: number) => {
      note(x, y, rx, ry, rot, from, to);
      mark(x, y, Math.max(rx, ry));
    },
  };
  const ctx = new Proxy(state, {
    get: (s, key: string) => methods[key] ?? s[key],
    set: (s, key: string, value) => {
      if (typeof value === 'number') note(value);
      s[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, trace };
}

const player = (over: Partial<Footballer> = {}): Footballer => ({ x: 400, y: 600, facing: -Math.PI / 2, kit: CLUBS.kora.kit, pose: 'idle', t: 1.3, num: 10, ...over });

/** The farthest any part of the drawing reaches from where the player stands. */
const reach = (trace: Trace, p: Footballer): number => Math.max(...trace.marks.map((m) => Math.hypot(m.x - p.x, m.y - p.y) + m.r));

/** How far each pose may reach, for a player of radius 22. A raised arm or a flying body goes further than a standing one. */
const LIMIT: Readonly<Record<Pose, number>> = { idle: 34, run: 36, kick: 40, jump: 44, dive: 42, slide: 42, call: 54, cheer: 54 };

describe('drawFootballer', () => {
  it.each(POSES)('draws the %s pose soundly: finite numbers, a balanced canvas and a compact figure', (pose) => {
    for (const kit of KITS) {
      for (let f = 0; f < 8; f++) {
        for (const t of [0, 0.13, 0.7, 2.9, 611.4]) {
          const p = player({ pose, kit, t, facing: (f * Math.PI) / 4, num: 1 + f });
          const { ctx, trace } = recorder();
          drawFootballer(ctx, p);
          expect(trace.numbers.every(Number.isFinite)).toBe(true);
          expect(trace.depth).toBe(0);
          expect(reach(trace, p)).toBeLessThanOrEqual(LIMIT[pose]);
        }
      }
    }
  });

  it('lays a shadow unless the caller has laid it already', () => {
    const shadows = (p: Footballer): number => {
      const { ctx, trace } = recorder();
      drawFootballer(ctx, p);
      return trace.fills.filter((f) => f.startsWith('rgba(44,52,112')).length;
    };
    expect(shadows(player())).toBe(1);
    expect(shadows(player({ shadow: false }))).toBe(0);
    const { ctx, trace } = recorder();
    drawFootballerShadow(ctx, player());
    expect(trace.fills).toHaveLength(1);
    expect(trace.fills[0].startsWith('rgba(44,52,112')).toBe(true);
  });

  it('puts the number on the shirt, and none on a player without one', () => {
    const { ctx, trace } = recorder();
    drawFootballer(ctx, player({ num: 10 }));
    expect(trace.texts).toEqual(['10']);
    const bare = recorder();
    drawFootballer(bare.ctx, player({ num: undefined }));
    expect(bare.trace.texts).toEqual([]);
  });

  it('raises one arm to call and two to cheer', () => {
    // How many separate things reach well above a player who faces the goal: his raised hands.
    const handsUp = (pose: Pose): number => {
      const p = player({ pose });
      const { ctx, trace } = recorder();
      drawFootballer(ctx, p);
      const high = trace.marks.filter((m) => m.r > 0 && m.r <= 6 && m.y < p.y - 32);
      return new Set(high.map((m) => Math.sign(m.x - p.x))).size;
    };
    expect(handsUp('idle')).toBe(0);
    expect(handsUp('call')).toBe(1);
    expect(handsUp('cheer')).toBe(2);
  });

  it('draws a jumper higher off the ground the higher he is', () => {
    const top = (air: number): number => {
      const p = player({ pose: 'jump', air });
      const { ctx, trace } = recorder();
      drawFootballer(ctx, { ...p, shadow: false });
      return Math.min(...trace.marks.map((m) => m.y - m.r));
    };
    expect(top(1)).toBeLessThan(top(0.5));
    expect(top(0.5)).toBeLessThan(top(0));
  });
});
