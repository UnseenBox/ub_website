import { mulberry32, range, intRange, pick, type Rng } from '../core/Random';
import {
  TAU,
  type Pt,
  blobPoints,
  blobPath,
  ellipse,
  roundRect,
  polygon,
  css,
  lighten,
  darken,
} from './paint';

export type ObstacleKind = 'boulder' | 'tire' | 'wheel' | 'door' | 'engine' | 'column';

/** Typical width / height of each buried obstacle kind. */
export const OBSTACLE_ASPECT: Record<ObstacleKind, number> = {
  boulder: 1.45,
  tire: 2.2,
  wheel: 1.15,
  door: 1.9,
  engine: 1.35,
  column: 2.6,
};

const OUTLINE = 'rgba(45,28,16,0.65)';

function outlineWidth(w: number): number {
  return Math.max(2, w * 0.018);
}

function linearFill(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: [number, string][],
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function radialFill(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  r0: number,
  x1: number,
  y1: number,
  r1: number,
  stops: [number, string][],
): CanvasGradient {
  const g = ctx.createRadialGradient(x0, y0, Math.max(0, r0), x1, y1, Math.max(0.1, r1));
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function blob(
  rng: Rng,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  count = 9,
  bump = 0.3,
  squash = 1,
): Path2D {
  return blobPath(blobPoints(rng, count, bump, squash), cx, cy, rx, ry);
}

function fillPoly(ctx: CanvasRenderingContext2D, pts: Pt[], style: string): void {
  polygon(ctx, pts);
  ctx.fillStyle = style;
  ctx.fill();
}

function crack(
  ctx: CanvasRenderingContext2D,
  rng: Rng,
  x: number,
  y: number,
  len: number,
  angle: number,
  color: string,
  width: number,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  let px = x;
  let py = y;
  let a = angle;
  const segs = intRange(rng, 2, 4);
  for (let i = 0; i < segs; i++) {
    a += range(rng, -0.55, 0.55);
    px += Math.cos(a) * len * range(rng, 0.7, 1.1);
    py += Math.sin(a) * len * range(rng, 0.7, 1.1);
    ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function speckle(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, style: string): void {
  ctx.fillStyle = style;
  ellipse(ctx, x, y, Math.max(0.4, rx), Math.max(0.4, ry), 0);
}

// ---------------------------------------------------------------- boulder

function paintBoulder(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng): void {
  const cx = w * 0.5;
  const cy = h * 0.52;
  const sx = w * 0.42;
  const sy = h * 0.4;
  const pts = blobPoints(rng, intRange(rng, 10, 12), 0.22, 1);
  const path = blobPath(pts, cx, cy, sx, sy);

  const variants = [
    { base: 0x8a9098, light: 0xc2c7cc, dark: 0x474c53 },
    { base: 0x948a7b, light: 0xc6bba9, dark: 0x554b3e },
    { base: 0x60666f, light: 0x8d949c, dark: 0x2e3238 },
  ];
  const v = pick(rng, variants);

  ctx.fillStyle = radialFill(
    ctx,
    cx - sx * 0.5,
    cy - sy * 0.55,
    sx * 0.12,
    cx - sx * 0.1,
    cy - sy * 0.1,
    Math.max(sx, sy) * 1.25,
    [
      [0, css(lighten(v.base, 0.42))],
      [0.38, css(v.base)],
      [0.75, css(darken(v.base, 0.18))],
      [1, css(darken(v.base, 0.42))],
    ],
  );
  ctx.fill(path);

  ctx.save();
  ctx.clip(path);

  ctx.fillStyle = linearFill(ctx, cx, cy - sy * 0.1, cx, cy + sy * 1.2, [
    [0, 'rgba(26,18,10,0)'],
    [1, 'rgba(24,17,10,0.62)'],
  ]);
  ctx.fillRect(cx - sx * 1.05, cy - sy * 0.1, sx * 2.1, sy * 1.3);

  const speckles = intRange(rng, 12, 18);
  for (let i = 0; i < speckles; i++) {
    const a = rng() * TAU;
    const rr = Math.sqrt(rng()) * 0.82;
    speckle(
      ctx,
      cx + Math.cos(a) * rr * sx,
      cy + Math.sin(a) * rr * sy,
      range(rng, w * 0.004, w * 0.011),
      range(rng, w * 0.003, w * 0.008),
      css(lighten(v.base, 0.55), range(rng, 0.18, 0.45)),
    );
  }

  const pits = intRange(rng, 4, 6);
  for (let i = 0; i < pits; i++) {
    const a = rng() * TAU;
    const rr = Math.sqrt(rng()) * 0.7;
    speckle(
      ctx,
      cx + Math.cos(a) * rr * sx,
      cy + Math.sin(a) * rr * sy,
      range(rng, w * 0.005, w * 0.012),
      range(rng, w * 0.004, w * 0.009),
      css(darken(v.base, 0.45), 0.35),
    );
  }

  const cracks = intRange(rng, 2, 3);
  for (let i = 0; i < cracks; i++) {
    const a = rng() * TAU;
    const rr = Math.sqrt(rng()) * 0.35;
    crack(
      ctx,
      rng,
      cx + Math.cos(a) * rr * sx,
      cy + Math.sin(a) * rr * sy,
      range(rng, w * 0.025, w * 0.045),
      rng() * TAU,
      'rgba(30,24,16,0.5)',
      Math.max(1, w * 0.008),
    );
  }

  ctx.fillStyle = radialFill(
    ctx,
    cx - sx * 0.5,
    cy - sy * 0.55,
    0,
    cx - sx * 0.5,
    cy - sy * 0.55,
    sx * 0.55,
    [
      [0, 'rgba(255,255,250,0.2)'],
      [1, 'rgba(255,255,250,0)'],
    ],
  );
  ellipse(ctx, cx - sx * 0.42, cy - sy * 0.48, sx * 0.38, sy * 0.3, -0.5);

  ctx.fillStyle = radialFill(
    ctx,
    cx - sx * 0.2,
    cy - sy * 0.68,
    0,
    cx - sx * 0.2,
    cy - sy * 0.68,
    sx * 0.3,
    [
      [0, 'rgba(255,255,250,0.14)'],
      [1, 'rgba(255,255,250,0)'],
    ],
  );
  ellipse(ctx, cx - sx * 0.18, cy - sy * 0.62, sx * 0.22, sy * 0.14, -0.4);

  ctx.restore();

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = outlineWidth(w);
  ctx.lineJoin = 'round';
  ctx.stroke(path);
}

// ---------------------------------------------------------------- tire

function paintTire(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rx = w * 0.385;
  const ry = h * 0.37;
  const rot = range(rng, -0.055, 0.055);
  const ow = outlineWidth(w);

  ctx.fillStyle = radialFill(ctx, cx - rx * 0.35, cy - ry * 0.45, rx * 0.2, cx, cy, rx * 1.05, [
    [0, css(0x57555c)],
    [0.35, css(0x2b2a2e)],
    [0.78, css(0x1c1b1f)],
    [1, css(0x111014)],
  ]);
  ellipse(ctx, cx, cy, rx, ry, rot);

  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.88, ry * 0.88, rot, Math.PI * 0.95, Math.PI * 1.5);
  ctx.strokeStyle = 'rgba(210,208,214,0.16)';
  ctx.lineWidth = Math.max(1.5, w * 0.012);
  ctx.stroke();

  const hx = rx * 0.44;
  const hy = ry * 0.44;
  ctx.fillStyle = css(0x141311);
  ellipse(ctx, cx, cy, hx, hy, rot);
  ctx.fillStyle = radialFill(ctx, cx - hx * 0.2, cy - hy * 0.25, hx * 0.1, cx, cy, hx, [
    [0, css(0x2a2622)],
    [0.6, css(0x131110)],
    [1, css(0x080706)],
  ]);
  ellipse(ctx, cx, cy, hx * 0.94, hy * 0.94, rot);

  ctx.beginPath();
  ctx.ellipse(cx, cy, hx, hy, rot, 0, TAU);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1.5, ow * 0.55);
  ctx.stroke();

  const treads = 20;
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  for (let i = 0; i < treads; i++) {
    const ang = (i / treads) * TAU;
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const tx = -uy;
    const ty = ux;
    const inner = 0.9;
    const outer = 1.0;
    const half = 0.058;
    const corners: Pt[] = [
      { x: inner * ux + half * tx, y: inner * uy + half * ty },
      { x: outer * ux + half * tx, y: outer * uy + half * ty },
      { x: outer * ux - half * tx, y: outer * uy - half * ty },
      { x: inner * ux - half * tx, y: inner * uy - half * ty },
    ];
    const pts = corners.map((p) => {
      const ex = p.x * rx;
      const ey = p.y * ry;
      return { x: cx + ex * cs - ey * sn, y: cy + ex * sn + ey * cs };
    });
    fillPoly(ctx, pts, i % 2 ? css(0x3a393f) : css(0x232227));
  }

  const smudges = intRange(rng, 4, 6);
  for (let i = 0; i < smudges; i++) {
    const ang = rng() * TAU;
    const rr = range(rng, 0.62, 0.9);
    const x = cx + Math.cos(ang) * rr * rx;
    const y = cy + Math.sin(ang) * rr * ry;
    ctx.fillStyle = css(0x7d6642, range(rng, 0.1, 0.22));
    ctx.fill(blob(rng, x, y, range(rng, w * 0.03, w * 0.07), range(rng, w * 0.02, w * 0.045), 7, 0.3));
  }

  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rot, 0, TAU);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();
}

// ---------------------------------------------------------------- wheel

function paintWheel(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const R = Math.min(w, h) * 0.44;
  const ow = outlineWidth(w);
  const rot = range(rng, -0.08, 0.08);
  const p = (r: number, ang: number): Pt => ({ x: cx + Math.cos(ang) * r * R, y: cy + Math.sin(ang) * r * R });

  ctx.fillStyle = radialFill(ctx, cx - R * 0.4, cy - R * 0.45, R * 0.15, cx, cy, R * 1.02, [
    [0, css(0xb9b9bd)],
    [0.4, css(0x87888d)],
    [0.72, css(0x5d5e63)],
    [1, css(0x3a3a3f)],
  ]);
  ellipse(ctx, cx, cy, R, R);

  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.94, 0, TAU);
  ctx.strokeStyle = css(0x35353a, 0.9);
  ctx.lineWidth = Math.max(1.5, R * 0.06);
  ctx.stroke();

  ctx.fillStyle = radialFill(ctx, cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 0.84, [
    [0, css(0x9a9b9f)],
    [0.55, css(0x74757a)],
    [1, css(0x4a4b50)],
  ]);
  ellipse(ctx, cx, cy, R * 0.84, R * 0.84);

  const slots = 5;
  for (let i = 0; i < slots; i++) {
    const a = rot + (i / slots) * TAU;
    const half = 0.3;
    const rIn = 0.3;
    const rOut = 0.7;
    fillPoly(
      ctx,
      [
        p(rIn, a - half),
        p(rIn + 0.03, a - half * 0.7),
        p(rOut - 0.02, a - half * 0.55),
        p(rOut, a - half * 0.25),
        p(rOut, a + half * 0.25),
        p(rOut - 0.02, a + half * 0.55),
        p(rIn + 0.03, a + half * 0.7),
        p(rIn, a + half),
      ],
      css(0x2b2b30),
    );
  }

  for (let i = 0; i < slots; i++) {
    const a = rot + (i / slots) * TAU + TAU / (slots * 2);
    const s = p(0.32, a);
    const e = p(0.66, a);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(e.x, e.y);
    ctx.strokeStyle = 'rgba(220,222,228,0.18)';
    ctx.lineWidth = Math.max(1, R * 0.05);
    ctx.stroke();
  }

  ctx.fillStyle = radialFill(ctx, cx - R * 0.08, cy - R * 0.1, R * 0.02, cx, cy, R * 0.26, [
    [0, css(0xa8a9ad)],
    [0.6, css(0x74767b)],
    [1, css(0x43444a)],
  ]);
  ellipse(ctx, cx, cy, R * 0.26, R * 0.26);

  ctx.fillStyle = css(0x5a5b60);
  ellipse(ctx, cx, cy, R * 0.12, R * 0.12);

  for (let i = 0; i < 5; i++) {
    const a = rot + (i / 5) * TAU + Math.PI / 5;
    const lx = cx + Math.cos(a) * R * 0.18;
    const ly = cy + Math.sin(a) * R * 0.18;
    ctx.fillStyle = css(0x1c1c20);
    ellipse(ctx, lx, ly, R * 0.036, R * 0.036);
  }

  const rust = intRange(rng, 6, 9);
  for (let i = 0; i < rust; i++) {
    const ang = rng() * TAU;
    const rr = Math.sqrt(rng()) * R * 0.78;
    ctx.fillStyle = css(0xa5622c, range(rng, 0.5, 0.8));
    ctx.fill(
      blob(
        rng,
        cx + Math.cos(ang) * rr,
        cy + Math.sin(ang) * rr,
        range(rng, R * 0.05, R * 0.14),
        range(rng, R * 0.04, R * 0.11),
        8,
        0.35,
      ),
    );
  }

  for (let i = 0; i < 6; i++) {
    const ang = rng() * TAU;
    const rr = Math.sqrt(rng()) * R * 0.8;
    speckle(ctx, cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, R * 0.02, R * 0.02, 'rgba(36,28,18,0.35)');
  }

  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();
}

// ---------------------------------------------------------------- door

function paintDoor(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng): void {
  const ow = outlineWidth(w);
  const x0 = w * 0.1;
  const y0 = h * 0.13;
  const bw = w * 0.8;
  const bh = h * 0.74;
  const r = Math.min(bw * 0.06, h * 0.1);
  const base = pick(rng, [0xa8493a, 0x3f7c76, 0xd6c6a0]);
  const lift = range(rng, -0.03, 0.03);

  ctx.fillStyle = linearFill(ctx, x0, y0, x0 + bw * 0.55, y0 + bh, [
    [0, css(lighten(base, 0.24))],
    [0.4, css(base)],
    [1, css(darken(base, 0.28))],
  ]);
  roundRect(ctx, x0, y0, bw, bh, r);
  ctx.fill();

  ctx.save();
  roundRect(ctx, x0, y0, bw, bh, r);
  ctx.clip();

  ctx.fillStyle = linearFill(ctx, x0, y0 + bh * 0.4, x0, y0 + bh, [
    [0, 'rgba(40,26,16,0)'],
    [1, 'rgba(40,26,16,0.34)'],
  ]);
  ctx.fillRect(x0, y0, bw, bh);

  ctx.fillStyle = 'rgba(255,236,200,0.14)';
  ellipse(ctx, x0 + bw * 0.24, y0 + bh * 0.22, bw * 0.22, bh * 0.15, -0.35 + lift);

  const dents = intRange(rng, 2, 4);
  for (let i = 0; i < dents; i++) {
    const dx = x0 + range(rng, 0.14, 0.86) * bw;
    const dy = y0 + range(rng, 0.32, 0.88) * bh;
    ctx.fillStyle = css(darken(base, range(rng, 0.24, 0.36)), 0.5);
    ctx.fill(blob(rng, dx, dy, range(rng, bw * 0.05, bw * 0.11), range(rng, bh * 0.06, bh * 0.11), 7, 0.3));
    ctx.strokeStyle = 'rgba(255,240,210,0.16)';
    ctx.lineWidth = Math.max(1, w * 0.006);
    ctx.beginPath();
    ctx.arc(dx, dy, Math.min(bw * 0.09, bh * 0.1), Math.PI * 1.05, Math.PI * 1.8);
    ctx.stroke();
  }

  const wx = x0 + bw * 0.11;
  const wy = y0 + bh * 0.1;
  const ww = bw * 0.78;
  const wh = bh * 0.34;
  ctx.fillStyle = css(0x2a2724);
  roundRect(ctx, wx, wy, ww, wh, Math.min(ww, wh) * 0.12);
  ctx.fill();

  const gx = wx + ww * 0.055;
  const gy = wy + wh * 0.09;
  const gw = ww * 0.89;
  const gh = wh * 0.82;
  ctx.fillStyle = linearFill(ctx, gx, gy, gx + gw * 0.6, gy + gh, [
    [0, css(0x8fa6ab, 0.9)],
    [0.35, css(0x465a60)],
    [1, css(0x1f2a2e)],
  ]);
  roundRect(ctx, gx, gy, gw, gh, Math.min(gw, gh) * 0.1);
  ctx.fill();

  ctx.fillStyle = 'rgba(240,248,250,0.18)';
  ctx.beginPath();
  ctx.moveTo(gx + gw * 0.12, gy + gh * 0.85);
  ctx.lineTo(gx + gw * 0.42, gy + gh * 0.12);
  ctx.lineTo(gx + gw * 0.56, gy + gh * 0.12);
  ctx.lineTo(gx + gw * 0.26, gy + gh * 0.85);
  ctx.closePath();
  ctx.fill();

  crack(
    ctx,
    rng,
    gx + gw * range(rng, 0.5, 0.72),
    gy + gh * 0.16,
    gh * 0.2,
    1.2,
    'rgba(222,240,245,0.5)',
    Math.max(1, w * 0.005),
  );

  roundRect(ctx, wx, wy, ww, wh, Math.min(ww, wh) * 0.12);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1.5, ow * 0.6);
  ctx.stroke();

  ctx.fillStyle = 'rgba(46,32,20,0.22)';
  ctx.fillRect(x0 + bw * 0.04, y0 + bh * 0.53, bw * 0.92, Math.max(1.5, h * 0.014));

  const rust = intRange(rng, 3, 6);
  for (let i = 0; i < rust; i++) {
    const rx = x0 + range(rng, 0.06, 0.94) * bw;
    const ry = y0 + (rng() < 0.5 ? range(rng, 0.62, 0.94) : range(rng, 0.08, 0.3)) * bh;
    ctx.fillStyle = css(0x8a4e26, range(rng, 0.4, 0.72));
    ctx.fill(blob(rng, rx, ry, range(rng, w * 0.014, w * 0.04), range(rng, w * 0.01, w * 0.028), 7, 0.35));
  }

  for (let i = 0; i < 3; i++) {
    const sx = x0 + range(rng, 0.08, 0.86) * bw;
    const sy = y0 + range(rng, 0.58, 0.9) * bh;
    ctx.strokeStyle = 'rgba(255,240,215,0.18)';
    ctx.lineWidth = Math.max(1, w * 0.005);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + range(rng, 0.04, 0.11) * w, sy + range(rng, -0.01, 0.01) * w);
    ctx.stroke();
  }

  const hx = x0 + bw * 0.78;
  const hy = y0 + bh * 0.56;
  const hw = bw * 0.13;
  const hh = bh * 0.07;
  ctx.fillStyle = css(lighten(base, 0.45));
  roundRect(ctx, hx, hy, hw, hh, hh * 0.4);
  ctx.fill();
  ctx.fillStyle = 'rgba(40,28,18,0.55)';
  ellipse(ctx, hx + hw * 0.24, hy + hh * 0.5, hh * 0.16, hh * 0.16);
  roundRect(ctx, hx, hy, hw, hh, hh * 0.4);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1.5, ow * 0.55);
  ctx.stroke();

  ctx.restore();

  roundRect(ctx, x0, y0, bw, bh, r);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();
}

// ---------------------------------------------------------------- engine

function paintEngine(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng): void {
  const ow = outlineWidth(w);
  const x0 = w * 0.11;
  const bw = w * 0.74;
  const bx = x0 + bw;
  const y0 = h * 0.36;
  const bh = h * 0.46;
  const n = intRange(rng, 3, 4);
  const gap = bw * 0.035;
  const cw = (bw - gap * (n - 1)) / n;
  const top = h * 0.2;

  const px = bx - bw * 0.04;
  const pw = w * 0.94 - px;
  const py = y0 + bh * 0.3;
  const ph = h * 0.11;
  ctx.fillStyle = linearFill(ctx, px, py, px, py + ph, [
    [0, css(0x8a8b90)],
    [0.5, css(0x5a5b60)],
    [1, css(0x34353a)],
  ]);
  roundRect(ctx, px, py, pw, ph, ph * 0.45);
  ctx.fill();
  ctx.fillStyle = css(0x3c3d42);
  ellipse(ctx, px + pw - ph * 0.45, py + ph * 0.5, ph * 0.16, ph * 0.42);
  roundRect(ctx, px, py, pw, ph, ph * 0.45);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1.5, ow * 0.7);
  ctx.stroke();

  for (let i = 0; i < n; i++) {
    const cx = x0 + i * (cw + gap);
    const cy = top + (i % 2 ? h * 0.018 : 0);
    const ch = y0 - cy + bh * 0.14;
    ctx.fillStyle = linearFill(ctx, cx, cy, cx + cw * 0.7, cy + ch, [
      [0, css(0x6e6f75)],
      [0.45, css(0x4a4b50)],
      [1, css(0x2a2b2f)],
    ]);
    roundRect(ctx, cx, cy, cw, ch, cw * 0.24);
    ctx.fill();
    ctx.fillStyle = 'rgba(235,235,240,0.14)';
    ellipse(ctx, cx + cw * 0.32, cy + ch * 0.16, cw * 0.22, ch * 0.09, -0.2);
    roundRect(ctx, cx, cy, cw, ch, cw * 0.24);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = Math.max(1.5, ow * 0.75);
    ctx.stroke();
  }

  ctx.fillStyle = linearFill(ctx, x0, y0, x0 + bw * 0.6, y0 + bh, [
    [0, css(0x6b6c72)],
    [0.4, css(0x47484d)],
    [0.8, css(0x2c2d31)],
    [1, css(0x212226)],
  ]);
  roundRect(ctx, x0, y0, bw, bh, Math.min(bw, bh) * 0.07);
  ctx.fill();

  ctx.save();
  roundRect(ctx, x0, y0, bw, bh, Math.min(bw, bh) * 0.07);
  ctx.clip();

  ctx.fillStyle = radialFill(ctx, x0 + bw * 0.3, y0 + bh * 0.22, bw * 0.05, x0 + bw * 0.3, y0 + bh * 0.24, bw * 0.6, [
    [0, 'rgba(240,240,245,0.16)'],
    [1, 'rgba(240,240,245,0)'],
  ]);
  ctx.fillRect(x0, y0, bw, bh);

  ctx.fillStyle = linearFill(ctx, 0, y0 + bh * 0.45, 0, y0 + bh, [
    [0, 'rgba(20,18,16,0)'],
    [1, 'rgba(20,18,16,0.42)'],
  ]);
  ctx.fillRect(x0, y0, bw, bh);

  const stains = intRange(rng, 3, 5);
  for (let i = 0; i < stains; i++) {
    const sx = x0 + range(rng, 0.1, 0.9) * bw;
    const sy = y0 + range(rng, 0.4, 0.9) * bh;
    ctx.fillStyle = css(0x14130f, range(rng, 0.28, 0.5));
    ctx.fill(blob(rng, sx, sy, range(rng, w * 0.035, w * 0.08), range(rng, h * 0.03, h * 0.075), 8, 0.35));
  }

  const rustSpots = intRange(rng, 3, 6);
  for (let i = 0; i < rustSpots; i++) {
    const rx = x0 + range(rng, 0.06, 0.94) * bw;
    const ry = y0 + range(rng, 0.12, 0.92) * bh;
    ctx.fillStyle = css(0x9a5a2c, range(rng, 0.4, 0.7));
    ctx.fill(blob(rng, rx, ry, range(rng, w * 0.012, w * 0.035), range(rng, w * 0.01, w * 0.03), 7, 0.35));
  }

  ctx.strokeStyle = 'rgba(30,28,24,0.4)';
  ctx.lineWidth = Math.max(1.2, w * 0.008);
  ctx.beginPath();
  ctx.moveTo(x0 + bw * 0.06, y0 + bh * 0.42);
  ctx.lineTo(x0 + bw * 0.94, y0 + bh * 0.42);
  ctx.stroke();

  const bolts = 6;
  for (let i = 0; i < bolts; i++) {
    const bxp = x0 + bw * (0.1 + (i % 3) * 0.38);
    const byp = y0 + bh * (i < 3 ? 0.14 : 0.74);
    ctx.fillStyle = css(0x8f9096);
    ellipse(ctx, bxp, byp, w * 0.011, w * 0.011);
    ctx.fillStyle = 'rgba(235,236,240,0.5)';
    ellipse(ctx, bxp - w * 0.003, byp - w * 0.003, w * 0.004, w * 0.004);
  }

  ctx.restore();

  roundRect(ctx, x0, y0, bw, bh, Math.min(bw, bh) * 0.07);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();
}

// ---------------------------------------------------------------- column

function paintColumn(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng): void {
  const ow = outlineWidth(w);
  const cy = h * 0.5;
  const x0 = w * 0.09;
  const x1 = w * 0.9;
  const ry = h * 0.3;
  const capCx = x0 + ry * 0.9;

  const path = new Path2D();
  path.moveTo(capCx, cy - ry);
  path.quadraticCurveTo(x0 - ry * 0.35, cy - ry * 0.7, x0 - ry * 0.35, cy);
  path.quadraticCurveTo(x0 - ry * 0.35, cy + ry * 0.7, capCx, cy + ry);
  path.lineTo(x1 - ry * 0.1, cy + ry * 0.92);
  path.lineTo(x1 - ry * 0.65, cy + ry * 0.55);
  path.lineTo(x1 - ry * 0.18, cy + ry * 0.15);
  path.lineTo(x1 - ry * 0.78, cy - ry * 0.18);
  path.lineTo(x1 - ry * 0.22, cy - ry * 0.55);
  path.lineTo(x1 - ry * 0.6, cy - ry * 0.9);
  path.lineTo(x1 - ry * 0.1, cy - ry * 0.95);
  path.closePath();

  ctx.fillStyle = linearFill(ctx, x0, cy - ry, x0 + (x1 - x0) * 0.85, cy + ry, [
    [0, css(0xd9e2e6)],
    [0.45, css(0xaebec7)],
    [1, css(0x6c7f8b)],
  ]);
  ctx.fill(path);

  ctx.save();
  ctx.clip(path);

  ctx.fillStyle = radialFill(ctx, x0 + ry * 0.9, cy - ry * 0.55, ry * 0.1, x0 + ry, cy - ry * 0.5, ry * 1.5, [
    [0, 'rgba(255,255,255,0.22)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = linearFill(ctx, 0, cy + ry * 0.15, 0, cy + ry * 1.2, [
    [0, 'rgba(30,45,55,0)'],
    [1, 'rgba(30,45,55,0.4)'],
  ]);
  ctx.fillRect(0, 0, w, h);

  const flutes = 6;
  for (let i = 0; i < flutes; i++) {
    const fy = cy - ry * 0.82 + (i / (flutes - 1)) * ry * 1.64;
    const bowY = fy + range(rng, -ry * 0.05, ry * 0.05);
    const startX = x0 + ry * 0.55;
    const endX = x1 - ry * 0.6;
    ctx.strokeStyle = 'rgba(78,96,108,0.55)';
    ctx.lineWidth = Math.max(1, w * 0.007);
    ctx.beginPath();
    ctx.moveTo(startX, fy);
    ctx.quadraticCurveTo((startX + endX) * 0.5, bowY, endX, fy);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(238,244,247,0.22)';
    ctx.lineWidth = Math.max(1, w * 0.005);
    ctx.beginPath();
    ctx.moveTo(startX, fy + h * 0.014);
    ctx.quadraticCurveTo((startX + endX) * 0.5, bowY + h * 0.014, endX, fy + h * 0.014);
    ctx.stroke();
  }

  const face: Pt[] = [
    { x: x1 - ry * 0.58, y: cy - ry * 0.72 },
    { x: x1 - ry * 0.24, y: cy - ry * 0.5 },
    { x: x1 - ry * 0.52, y: cy - ry * 0.1 },
    { x: x1 - ry * 0.26, y: cy + ry * 0.35 },
    { x: x1 - ry * 0.5, y: cy + ry * 0.7 },
    { x: x1 - ry * 0.2, y: cy + ry * 0.86 },
    { x: x1 - ry * 0.86, y: cy + ry * 0.4 },
    { x: x1 - ry * 1.0, y: cy - ry * 0.3 },
  ];
  fillPoly(ctx, face, 'rgba(228,236,239,0.55)');

  const chips = intRange(rng, 3, 5);
  for (let i = 0; i < chips; i++) {
    const chx = range(rng, x0 + ry, x1 - ry);
    const chy = cy + range(rng, -0.7, 0.7) * ry;
    ctx.fillStyle = css(0xe6edf0, range(rng, 0.35, 0.6));
    ctx.fill(blob(rng, chx, chy, range(rng, w * 0.012, w * 0.03), range(rng, h * 0.03, h * 0.07), 6, 0.4));
  }

  crack(ctx, rng, x0 + (x1 - x0) * range(rng, 0.2, 0.55), cy - ry * 0.3, w * 0.03, 0.9, 'rgba(84,100,110,0.5)', Math.max(1, w * 0.006));
  crack(ctx, rng, x0 + (x1 - x0) * range(rng, 0.3, 0.6), cy + ry * 0.25, w * 0.025, -0.6, 'rgba(84,100,110,0.42)', Math.max(1, w * 0.005));

  ctx.restore();

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke(path);
}

// ---------------------------------------------------------------- public

export function paintObstacle(
  ctx: CanvasRenderingContext2D,
  kind: ObstacleKind,
  w: number,
  h: number,
  seed: number,
): void {
  if (w < 2 || h < 2) return;
  const rng = mulberry32(seed >>> 0);
  switch (kind) {
    case 'boulder':
      paintBoulder(ctx, w, h, rng);
      break;
    case 'tire':
      paintTire(ctx, w, h, rng);
      break;
    case 'wheel':
      paintWheel(ctx, w, h, rng);
      break;
    case 'door':
      paintDoor(ctx, w, h, rng);
      break;
    case 'engine':
      paintEngine(ctx, w, h, rng);
      break;
    case 'column':
      paintColumn(ctx, w, h, rng);
      break;
  }
}
