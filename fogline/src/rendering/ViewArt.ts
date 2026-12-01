// The places the line is held from, besides the bunker: a rooftop, the broken edge of a
// floor, a watchtower, a house window and a street barricade. Each is painted as the cover
// in front, what stands at the sides and overhead, and what fills the margins of a screen
// wider or taller than the design. Pictures are painted once, when first fought from.
//
// Whatever the place, the cover's top edge sits where the bunker's does, so it stops shots
// at the same height, and nothing at the sides reaches past the bunker's jambs low down.

import Phaser from 'phaser';
import type { ViewId } from '../data/viewpoints';
import { VIEW } from '../game/config';
import { BLEED, MAX_SCREEN } from '../game/screen';
import {
  Rng, bloodStain, cylinderGradient, hex, makeCanvas, mix, mulberry32, rand, scratches, shadeColor, softCircle, speckle,
} from './CanvasUtil';

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];

export type PaintedView = Exclude<ViewId, 'bunker'>;

/** The cover's picture starts here on the screen; its solid top is `LIP` further down. */
export const COVER_TOP = VIEW.wallTop - 26;
const LIP = 26;
const COVER_H = VIEW.height - COVER_TOP;
const W = VIEW.width, H = VIEW.height;

// ------------------------------------------------------------ materials

function path(ctx: Ctx, pts: Pt[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
  ctx.closePath();
}

/** Paints `fill` inside a shape, then restores. */
function inside(ctx: Ctx, pts: Pt[], fill: (x: number, y: number, w: number, h: number) => void): void {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  ctx.save();
  path(ctx, pts);
  ctx.clip();
  fill(x, y, Math.max(...xs) - x, Math.max(...ys) - y);
  ctx.restore();
}

function box(x: number, y: number, w: number, h: number): Pt[] {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

function bricks(ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number, base = 0x7a4a38): void {
  ctx.fillStyle = '#2c2420';
  ctx.fillRect(x, y, w, h);
  const bw = 46, bh = 18;
  for (let row = 0; row * bh < h + bh; row++) {
    for (let bx = x - (row % 2 ? bw / 2 : 0); bx < x + w; bx += bw) {
      const c = mix(base, rng() < 0.2 ? 0x4a3a34 : 0x8a5a44, rng() * 0.7);
      ctx.fillStyle = hex(shadeColor(c, rand(rng, -0.25, 0.08)));
      ctx.fillRect(bx + 1.5, y + row * bh + 1.5, bw - 3, bh - 3);
      ctx.fillStyle = 'rgba(255,230,200,0.08)';
      ctx.fillRect(bx + 1.5, y + row * bh + 1.5, bw - 3, 2);
    }
  }
  const area = (w * h) / 1000;
  speckle(ctx, rng, x, y, w, h, Math.round(area * 2), '#0e0a08', 2.2, 0.1, 0.55);
  speckle(ctx, rng, x, y, w, h, Math.round(area * 0.4), '#c0b8a8', 1.4, 0.05, 0.2);
}

function concrete(ctx: Ctx, rng: Rng, pts: Pt[], top = 0x55574f, bottom = 0x3a3c36): void {
  inside(ctx, pts, (x, y, w, h) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, hex(top));
    g.addColorStop(1, hex(bottom));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    const area = (w * h) / 1000;
    speckle(ctx, rng, x, y, w, h, Math.round(area * 2.4), '#121210', 2.4, 0.1, 0.5);
    speckle(ctx, rng, x, y, w, h, Math.round(area * 0.9), '#8a8a80', 1.6, 0.05, 0.25);
    scratches(ctx, rng, x, y, w, h, Math.round(area * 0.25), '#0c0c0a', 26, 0.45, true);
  });
}

/** A board with grain along its longer side, and a nail near each end. */
function plank(ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number, base = 0x5a4630, nails = true): void {
  const flat = w >= h;
  const g = flat ? ctx.createLinearGradient(0, y, 0, y + h) : ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, hex(shadeColor(base, 0.16)));
  g.addColorStop(0.5, hex(base));
  g.addColorStop(1, hex(shadeColor(base, -0.45)));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = 'rgba(20,12,6,0.5)';
  const long = flat ? w : h, across = flat ? h : w;
  for (let i = 0; i < across / 3; i++) {
    const at = rng() * across, from = rng() * long, len = rand(rng, long * 0.1, long * 0.5);
    ctx.lineWidth = rand(rng, 0.5, 1.4);
    ctx.beginPath();
    if (flat) {
      ctx.moveTo(x + from, y + at);
      ctx.quadraticCurveTo(x + from + len / 2, y + at + rand(rng, -3, 3), x + from + len, y + at);
    } else {
      ctx.moveTo(x + at, y + from);
      ctx.quadraticCurveTo(x + at + rand(rng, -3, 3), y + from + len / 2, x + at, y + from + len);
    }
    ctx.stroke();
  }
  speckle(ctx, rng, x, y, w, h, Math.round((w * h) / 700), '#140c06', 2, 0.1, 0.45);
  ctx.restore();
  ctx.strokeStyle = 'rgba(8,5,2,0.8)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  if (!nails) return;
  ctx.fillStyle = '#8c867a';
  for (const k of [0.04, 0.96]) {
    ctx.beginPath();
    ctx.arc(flat ? x + w * k : x + w / 2, flat ? y + h / 2 : y + h * k, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Painted or bare sheet steel with ridges, rivets and rust. */
function sheet(ctx: Ctx, rng: Rng, pts: Pt[], base = 0x46504c, ridge = 22): void {
  inside(ctx, pts, (x, y, w, h) => {
    ctx.fillStyle = hex(base);
    ctx.fillRect(x, y, w, h);
    for (let rx = x; rx < x + w; rx += ridge) {
      ctx.fillStyle = cylinderGradient(ctx, rx, rx + ridge, base, 0.22, 0.45);
      ctx.fillRect(rx, y, ridge, h);
    }
    speckle(ctx, rng, x, y, w, h, Math.round((w * h) / 420), '#6a3a1c', 3.4, 0.12, 0.6);
    scratches(ctx, rng, x, y, w, h, Math.round((w * h) / 2400), '#a8aca4', 16, 0.25);
    ctx.fillStyle = 'rgba(190,192,184,0.75)';
    for (let ry = y + 10; ry < y + h; ry += 56) for (let rx = x + ridge / 2; rx < x + w; rx += ridge * 2) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.strokeStyle = 'rgba(8,8,6,0.85)';
  ctx.lineWidth = 2;
  path(ctx, pts);
  ctx.stroke();
}

function barb(ctx: Ctx, x: number, y: number, a: number): void {
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * 5, y - Math.sin(a) * 5);
  ctx.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5);
  ctx.moveTo(x - Math.cos(a + 1.5) * 4, y - Math.sin(a + 1.5) * 4);
  ctx.lineTo(x + Math.cos(a + 1.5) * 4, y + Math.sin(a + 1.5) * 4);
  ctx.stroke();
}

/** A coil of razor wire along a line: leaning loops with barbs. */
function wireCoil(ctx: Ctx, rng: Rng, from: number, to: number, mid: number, radius: number, step = 13): void {
  ctx.lineCap = 'round';
  for (const pass of [{ c: 'rgba(20,22,20,0.75)', w: 3.2, dy: 1.5 }, { c: 'rgba(204,206,196,0.92)', w: 1.3, dy: 0 }]) {
    const r2 = mulberry32(Math.round(mid * 7 + radius));
    ctx.strokeStyle = pass.c;
    ctx.lineWidth = pass.w;
    for (let x = from; x < to; x += step) {
      const ry = radius * rand(r2, 0.85, 1.1), lean = rand(r2, 0.28, 0.6);
      ctx.beginPath();
      ctx.ellipse(x, mid + pass.dy, radius * 0.72, ry, lean, 0, Math.PI * 2);
      ctx.stroke();
      barb(ctx, x + rand(r2, -radius, radius) * 0.5, mid + pass.dy + rand(r2, -ry, ry) * 0.8, rng() * 3);
    }
  }
}

/** A sagging strand of barbed wire between two points. */
function strand(ctx: Ctx, rng: Rng, a: Pt, b: Pt, sag: number): void {
  const at = (t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + Math.sin(Math.PI * t) * sag];
  for (const pass of [{ c: 'rgba(14,14,12,0.8)', w: 3.4, dy: 1.5 }, { c: 'rgba(196,196,184,0.95)', w: 1.4, dy: 0 }]) {
    ctx.strokeStyle = pass.c;
    ctx.lineWidth = pass.w;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const p = at(i / 24);
      if (i === 0) ctx.moveTo(p[0], p[1] + pass.dy);
      else ctx.lineTo(p[0], p[1] + pass.dy);
    }
    ctx.stroke();
  }
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  ctx.strokeStyle = 'rgba(206,206,196,0.95)';
  ctx.lineWidth = 1.4;
  for (let d = 14; d < length; d += 24) {
    const p = at(d / length);
    barb(ctx, p[0], p[1], rng() * 3);
  }
}

function rebar(ctx: Ctx, rng: Rng, x: number, y: number, dx: number, dy: number): void {
  ctx.lineCap = 'round';
  for (const pass of [{ c: '#150d08', w: 5 }, { c: '#6a4226', w: 2.6 }]) {
    ctx.strokeStyle = pass.c;
    ctx.lineWidth = pass.w;
    const r2 = mulberry32(Math.round(x + y * 3));
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * 0.5 + rand(r2, -9, 9), y + dy * 0.5 + rand(r2, -9, 9), x + dx, y + dy);
    ctx.stroke();
  }
  speckle(ctx, rng, x - 3, y + Math.min(0, dy), 6, Math.abs(dy), 4, '#b06a30', 1.4, 0.3, 0.7);
}

/** A soft shadow along a shape's edge, so near things stand clear of the field. */
function castShadow(ctx: Ctx, paint: () => void): void {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 4;
  paint();
  ctx.restore();
}

function solid(ctx: Ctx, pts: Pt[], color = '#17140f'): void {
  castShadow(ctx, () => {
    ctx.fillStyle = color;
    path(ctx, pts);
    ctx.fill();
  });
}

function vignette(ctx: Ctx, strength: number): void {
  const v = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.4, W / 2, H * 0.45, H * 0.98);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${strength})`);
  // only over what has been painted, so open sky stays open
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// ------------------------------------------------------------ the five places

interface Painters {
  /** Sides and overhead, over the field (1280×720, clear where the field shows). */
  frame(ctx: Ctx, rng: Rng): void;
  /** The cover in front (1280 wide, from COVER_TOP to the bottom of the screen). */
  cover(ctx: Ctx, rng: Rng): void;
  /** The left margin of a wide screen, its right edge meeting the design area. */
  side(ctx: Ctx, rng: Rng, w: number, h: number): void;
  /** The margin above a tall screen, its bottom edge meeting the design area. */
  top(ctx: Ctx, rng: Rng, w: number, h: number): void;
}

const sky = (ctx: Ctx, _rng: Rng, w: number, h: number): void => {
  ctx.fillStyle = '#1f2327';
  ctx.fillRect(0, 0, w, h);
};

const roof: Painters = {
  frame(ctx, rng) {
    // a chimney stack on the left, with its pots
    const stack = box(-4, 318, 92, 402);
    solid(ctx, stack);
    inside(ctx, stack, () => bricks(ctx, rng, -4, 318, 92, 402));
    concrete(ctx, rng, box(-6, 296, 106, 26), 0x8a8a80, 0x55554c);
    for (const [px, ph] of [[8, 54], [50, 40]] as const) {
      ctx.fillStyle = cylinderGradient(ctx, px, px + 30, 0x8a4a30, 0.2, 0.55);
      ctx.fillRect(px, 296 - ph, 30, ph);
      ctx.fillStyle = '#1a0e08';
      ctx.fillRect(px - 3, 296 - ph - 6, 36, 8);
    }
    // an air unit on the right, with louvres, a duct and a drum fan
    const unit = box(1188, 392, 96, 328);
    solid(ctx, unit);
    sheet(ctx, rng, unit, 0x5c645e, 96);
    ctx.fillStyle = 'rgba(10,12,10,0.85)';
    for (let y = 414; y < 500; y += 13) ctx.fillRect(1200, y, 66, 6);
    ctx.fillStyle = '#14160f';
    ctx.beginPath();
    ctx.arc(1233, 372, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6a706a';
    ctx.lineWidth = 3;
    for (let a = 0; a < Math.PI; a += Math.PI / 5) {
      ctx.beginPath();
      ctx.moveTo(1233 - Math.cos(a) * 22, 372 - Math.sin(a) * 22);
      ctx.lineTo(1233 + Math.cos(a) * 22, 372 + Math.sin(a) * 22);
      ctx.stroke();
    }
    // the aerial and its slack cable
    ctx.strokeStyle = '#14130f';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(1252, 392); ctx.lineTo(1252, 70); ctx.stroke();
    ctx.lineWidth = 2.5;
    for (const [y, half] of [[84, 34], [112, 26], [140, 18]] as const) {
      ctx.beginPath(); ctx.moveTo(1252 - half, y); ctx.lineTo(1252 + half, y); ctx.stroke();
    }
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(1252, 70); ctx.quadraticCurveTo(900, 74, 640, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 120); ctx.quadraticCurveTo(160, 96, 300, -6); ctx.stroke();
    vignette(ctx, 0.5);
  },
  cover(ctx, rng) {
    // the parapet: brick under a stone cap, tarred roof at its foot
    bricks(ctx, rng, 0, LIP + 18, W, 76);
    for (let x = -30; x < W; x += 142) concrete(ctx, rng, box(x + 1, LIP, 140, 22), 0xa8a69a, 0x66645a);
    ctx.fillStyle = 'rgba(8,6,4,0.6)';
    ctx.fillRect(0, LIP + 22, W, 5);
    ctx.fillStyle = '#17181a';
    ctx.fillRect(0, LIP + 94, W, COVER_H);
    speckle(ctx, rng, 0, LIP + 94, W, COVER_H - LIP - 94, 900, '#6a6660', 2, 0.08, 0.35);
    // a drain pipe and a coil of rope against the wall
    ctx.fillStyle = cylinderGradient(ctx, 236, 258, 0x4a5450, 0.3, 0.55);
    ctx.fillRect(236, LIP + 12, 22, COVER_H);
    bloodStain(ctx, rng, 930, LIP + 40, 16, 4, 0.7);
    wireCoil(ctx, rng, -10, W + 20, LIP - 6, 17);
  },
  side(ctx, rng, w, h) {
    bricks(ctx, rng, 0, 0, w, h, 0x5a382c);
    const g = ctx.createLinearGradient(w, 0, 0, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  },
  top: sky,
};

const ledge: Painters = {
  frame(ctx, rng) {
    // what is left of the wall on the left, its edge torn
    const wall: Pt[] = [[0, 0], [84, 0], [62, 60], [88, 128], [58, 196], [80, 262], [66, 330], [96, 404], [72, 470], [94, 548], [80, 640], [104, 720], [0, 720]];
    solid(ctx, wall);
    concrete(ctx, rng, wall, 0x6a665c, 0x45423a);
    inside(ctx, [[0, 230], [60, 244], [74, 330], [44, 372], [0, 360]], () => bricks(ctx, rng, 0, 230, 80, 150));
    // the ceiling, fallen away to a stub across one corner
    const slab: Pt[] = [[0, 0], [372, 0], [330, 16], [292, 10], [236, 32], [168, 30], [130, 52], [84, 46], [0, 78]];
    solid(ctx, slab);
    concrete(ctx, rng, slab, 0x33312b, 0x55524a);
    for (const [x, y, dx, dy] of [[130, 50, -8, 44], [236, 30, 10, 58], [330, 15, 26, 30], [70, 330, 34, 22], [84, 550, 30, -18]] as const) rebar(ctx, rng, x, y, dx, dy);
    // a stump of wall on the right
    const stump: Pt[] = [[1280, 352], [1236, 378], [1212, 366], [1196, 442], [1216, 500], [1188, 580], [1208, 650], [1182, 720], [1280, 720]];
    solid(ctx, stump);
    concrete(ctx, rng, stump, 0x625e54, 0x3c3a32);
    for (const [x, y, dx, dy] of [[1236, 378, -6, -66], [1258, 366, 10, -48], [1196, 442, -26, -12], [1150, 0, 6, 62], [1186, 0, -14, 40]] as const) rebar(ctx, rng, x, y, dx, dy);
    vignette(ctx, 0.52);
  },
  cover(ctx, rng) {
    // the broken lip of the floor
    const edge: Pt[] = [[0, LIP + 6]];
    for (let x = 0; x <= W; x += 34) edge.push([x, LIP + rand(rng, -5, 9)]);
    edge.push([W, LIP + 6]);
    const lip: Pt[] = [...edge, [W, LIP + 66]];
    for (let x = W; x >= 0; x -= 52) lip.push([x, LIP + 62 + rand(rng, -10, 16)]);
    // below it, the dark of the floor under your feet and what has fallen there
    ctx.fillStyle = '#191712';
    ctx.fillRect(0, LIP + 30, W, COVER_H);
    solid(ctx, lip);
    concrete(ctx, rng, lip, 0x8c887c, 0x4c493f);
    ctx.strokeStyle = 'rgba(226,222,204,0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    edge.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
    // cracks
    ctx.strokeStyle = 'rgba(12,10,8,0.8)';
    for (let i = 0; i < 9; i++) {
      let x = rand(rng, 40, W - 40), y = LIP + 4;
      ctx.lineWidth = rand(rng, 1.2, 2.8);
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += rand(rng, -18, 18);
        y += rand(rng, 6, 16);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 34; i++) {
      const x = rand(rng, 0, W), y = rand(rng, LIP + 80, COVER_H - 10), r = rand(rng, 6, 24);
      const chunk: Pt[] = Array.from({ length: 6 }, (_, k): Pt => {
        const a = (k / 6) * Math.PI * 2;
        return [x + Math.cos(a) * r * rand(rng, 0.6, 1.2), y + Math.sin(a) * r * 0.6 * rand(rng, 0.6, 1.2)];
      });
      concrete(ctx, rng, chunk, 0x5c594f, 0x2c2a24);
    }
    // bent bars along the edge, and wire strung between them
    const posts = [40, 262, 486, 744, 988, 1236];
    for (const x of posts) rebar(ctx, rng, x, LIP + 14, rand(rng, -8, 8), -34);
    for (let i = 1; i < posts.length; i++) {
      strand(ctx, rng, [posts[i - 1], LIP - 16], [posts[i], LIP - 16], 9);
      strand(ctx, rng, [posts[i - 1], LIP - 2], [posts[i], LIP - 2], 6);
    }
  },
  side(ctx, rng, w, h) {
    concrete(ctx, rng, box(0, 0, w, h), 0x3a3830, 0x23221d);
    for (let y = 120; y < h; y += 230) rebar(ctx, rng, w - 60, y, 44, rand(rng, -30, 30));
  },
  top(ctx, rng, w, h) {
    concrete(ctx, rng, box(0, 0, w, h), 0x1c1b17, 0x35332d);
  },
};

const tower: Painters = {
  frame(ctx, rng) {
    // the tin roof overhead and the beam that carries it
    sheet(ctx, rng, box(-4, -4, W + 8, 24), 0x45463e, 28);
    castShadow(ctx, () => plank(ctx, rng, -4, 18, W + 8, 24, 0x4c3a26));
    // a post at each side, braced to the beam
    for (const [x, dir] of [[22, 1], [1192, -1]] as const) {
      castShadow(ctx, () => plank(ctx, rng, x, 20, 66, 706, 0x57432c));
      const from = dir > 0 ? x + 60 : x + 6;
      ctx.save();
      ctx.translate(from, 150);
      ctx.rotate(dir > 0 ? -0.74 : 0.74 - Math.PI);
      castShadow(ctx, () => plank(ctx, rng, 0, -11, 156, 22, 0x4a3722));
      ctx.restore();
      ctx.fillStyle = '#1b1a16';
      for (const y of [32, 150, 360, 560]) ctx.fillRect(x + 12, y, 42, 10);
    }
    // outer boards beyond the posts
    for (const x of [-4, 1260]) plank(ctx, rng, x, 40, 24, 690, 0x33281a, false);
    // a lamp hanging from the beam
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(1130, 40); ctx.lineTo(1130, 66); ctx.stroke();
    softCircle(ctx, 1130, 84, 46, 'rgba(255,206,120,0.34)', 'rgba(255,206,120,0)');
    ctx.fillStyle = '#24211a';
    ctx.fillRect(1117, 64, 26, 7);
    ctx.fillRect(1117, 97, 26, 7);
    ctx.fillStyle = 'rgba(255,214,130,0.85)';
    ctx.fillRect(1121, 71, 18, 26);
    ctx.strokeStyle = '#24211a';
    ctx.strokeRect(1121, 71, 18, 26);
    vignette(ctx, 0.5);
  },
  cover(ctx, rng) {
    ctx.fillStyle = '#16110a';
    ctx.fillRect(0, LIP + 22, W, COVER_H);
    // boards of the breastwork
    for (let y = LIP + 24, i = 0; y < LIP + 112; y += 29, i++) {
      for (let x = -rand(rng, 0, 200); x < W; ) {
        const len = rand(rng, 220, 380);
        plank(ctx, rng, x, y + rand(rng, -1.5, 1.5), len - 3, 27, mix(0x5a4630, 0x42321f, rng()));
        x += len;
      }
    }
    // the deck underfoot
    for (let x = -20; x < W; x += 96) plank(ctx, rng, x, LIP + 114, 92, COVER_H - LIP - 114, 0x332717);
    // posts and the rail on top of them
    for (let x = 60; x < W; x += 232) castShadow(ctx, () => plank(ctx, rng, x, LIP - 2, 30, 124, 0x4e3b25));
    castShadow(ctx, () => plank(ctx, rng, -6, LIP, W + 12, 22, 0x6a5236));
    for (let x = 60; x < W; x += 232) {
      strand(ctx, rng, [x + 15, LIP - 20], [x + 247, LIP - 20], 11);
      strand(ctx, rng, [x + 15, LIP - 6], [x + 247, LIP - 6], 7);
    }
    strand(ctx, rng, [-170, LIP - 20], [75, LIP - 20], 11);
  },
  side(ctx, rng, w, h) {
    for (let x = 0; x < w; x += 52) plank(ctx, rng, x, 0, 50, h, 0x241b10, false);
    const g = ctx.createLinearGradient(w, 0, 0, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.25)');
    g.addColorStop(1, 'rgba(0,0,0,0.8)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  },
  top(ctx, rng, w, h) {
    sheet(ctx, rng, box(0, 0, w, h), 0x1e201a, 28);
  },
};

/** Faded striped wallpaper over plaster, for the house window. */
function wallpaper(ctx: Ctx, rng: Rng, pts: Pt[]): void {
  inside(ctx, pts, (x, y, w, h) => {
    ctx.fillStyle = '#4a4438';
    ctx.fillRect(x, y, w, h);
    for (let sx = Math.floor(x / 30) * 30; sx < x + w; sx += 30) {
      ctx.fillStyle = 'rgba(112,96,70,0.45)';
      ctx.fillRect(sx, y, 12, h);
      ctx.fillStyle = 'rgba(160,140,100,0.18)';
      ctx.fillRect(sx + 17, y, 2, h);
    }
    speckle(ctx, rng, x, y, w, h, Math.round((w * h) / 380), '#1c160e', 4, 0.06, 0.35);
    // torn patches show the plaster
    for (let i = 0; i < (w * h) / 26000; i++) {
      const px = x + rng() * w, py = y + rng() * h;
      path(ctx, [[px, py], [px + rand(rng, 12, 44), py + rand(rng, -6, 10)], [px + rand(rng, 6, 30), py + rand(rng, 14, 40)], [px - rand(rng, 0, 16), py + rand(rng, 10, 26)]]);
      ctx.fillStyle = 'rgba(146,138,120,0.7)';
      ctx.fill();
    }
  });
}

function shard(ctx: Ctx, pts: Pt[]): void {
  path(ctx, pts);
  ctx.fillStyle = 'rgba(160,196,204,0.28)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(224,242,246,0.75)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

const house: Painters = {
  frame(ctx, rng) {
    // the wall around the opening
    const left: Pt[] = [[0, 0], [62, 0], [86, 720], [0, 720]];
    const right: Pt[] = [[W, 0], [W - 62, 0], [W - 86, 720], [W, 720]];
    for (const side of [left, right]) {
      solid(ctx, side);
      wallpaper(ctx, rng, side);
    }
    // the timber frame: two jambs and the lintel
    for (const [a, b, c, d] of [[[40, 0], [66, 0], [108, 720], [76, 720]], [[W - 40, 0], [W - 66, 0], [W - 108, 720], [W - 76, 720]]] as Pt[][]) {
      const jamb = [a, b, c, d];
      solid(ctx, jamb, '#3a2a1a');
      inside(ctx, jamb, (x, y, w, h) => plank(ctx, rng, x, y, w, h, 0x6a563c, false));
    }
    castShadow(ctx, () => plank(ctx, rng, 52, -2, W - 104, 30, 0x66523a));
    // glass left in the corners
    shard(ctx, [[66, 28], [196, 28], [124, 46], [104, 104], [88, 60], [67, 74]]);
    shard(ctx, [[W - 66, 28], [W - 150, 28], [W - 112, 52], [W - 96, 132], [W - 84, 74], [W - 68, 88]]);
    shard(ctx, [[78, 480], [104, 430], [101, 506], [118, 526], [80, 528]]);
    shard(ctx, [[W - 80, 440], [W - 112, 520], [W - 86, 504], [W - 81, 524]]);
    // a torn curtain on one side
    ctx.save();
    const cloth = ctx.createLinearGradient(50, 0, 190, 0);
    for (let i = 0; i <= 6; i++) cloth.addColorStop(i / 6, i % 2 ? 'rgba(106,44,34,0.94)' : 'rgba(58,22,18,0.94)');
    ctx.fillStyle = cloth;
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(52, 26);
    ctx.lineTo(214, 26);
    ctx.quadraticCurveTo(128, 120, 118, 226);
    ctx.lineTo(132, 262);
    ctx.lineTo(104, 276);
    ctx.lineTo(112, 340);
    ctx.lineTo(84, 316);
    ctx.lineTo(78, 392);
    ctx.lineTo(58, 350);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#2a1c10';
    ctx.fillRect(48, 22, 184, 7);
    // boards nailed across the other top corner
    for (const [y, tilt] of [[62, 0.34], [112, 0.2]] as const) {
      ctx.save();
      ctx.translate(W - 190, y - 30);
      ctx.rotate(tilt);
      castShadow(ctx, () => plank(ctx, rng, 0, 0, 220, 26, 0x5c482e));
      ctx.restore();
    }
    vignette(ctx, 0.55);
  },
  cover(ctx, rng) {
    wallpaper(ctx, rng, box(0, LIP + 36, W, COVER_H - LIP - 36));
    // the sill, its paint peeling, and the board below it
    castShadow(ctx, () => plank(ctx, rng, -6, LIP, W + 12, 30, 0x9a9484));
    speckle(ctx, rng, 0, LIP, W, 30, 260, '#5a4630', 5, 0.3, 0.8);
    plank(ctx, rng, -6, LIP + 30, W + 12, 14, 0x5c4a32, false);
    plank(ctx, rng, -6, COVER_H - 36, W + 12, 40, 0x2a2014, false);
    const g = ctx.createLinearGradient(0, LIP + 44, 0, COVER_H);
    g.addColorStop(0, 'rgba(0,0,0,0.2)');
    g.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(0, LIP + 44, W, COVER_H);
    for (let i = 0; i < 46; i++) {
      const x = rand(rng, 0, W), y = LIP + rand(rng, -1, 8), s = rand(rng, 4, 16);
      shard(ctx, [[x, y + 6], [x + s * 0.4, y + 6 - s], [x + s, y + 7]]);
    }
    bloodStain(ctx, rng, 330, LIP + 18, 13, 5, 0.75);
    // wire stapled across the foot of the window
    for (let x = -20; x < W; x += 320) {
      strand(ctx, rng, [x, LIP - 18], [x + 320, LIP - 18], 8);
      strand(ctx, rng, [x, LIP - 3], [x + 320, LIP - 18], 3);
      strand(ctx, rng, [x, LIP - 18], [x + 320, LIP - 3], 3);
      ctx.fillStyle = '#c8c4b4';
      ctx.fillRect(x - 3, LIP - 22, 6, 26);
    }
  },
  side(ctx, rng, w, h) {
    wallpaper(ctx, rng, box(0, 0, w, h));
    const g = ctx.createLinearGradient(w, 0, 0, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.4)');
    g.addColorStop(1, 'rgba(0,0,0,0.82)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  },
  top(ctx, rng, w, h) {
    concrete(ctx, rng, box(0, 0, w, h), 0x1e1b16, 0x37322a);
  },
};

/** A worn lorry tyre seen edge on, for the stack. */
function tyre(ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number): void {
  castShadow(ctx, () => {
    ctx.fillStyle = cylinderGradient(ctx, x, x + w, 0x1c1c1a, 0.14, 0.6);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2.2);
    ctx.fill();
  });
  ctx.strokeStyle = 'rgba(120,118,108,0.4)';
  ctx.lineWidth = 3;
  for (let tx = x + 12; tx < x + w - 8; tx += 12) {
    ctx.beginPath();
    ctx.moveTo(tx, y + 7);
    ctx.lineTo(tx - 5, y + h - 7);
    ctx.stroke();
  }
  speckle(ctx, rng, x, y, w, h, 40, '#6a5a44', 2, 0.1, 0.4);
}

const barricade: Painters = {
  frame(ctx, rng) {
    // a sheet of rusty iron propped on the left, hazard striped
    const prop: Pt[] = [[-4, 262], [62, 244], [100, 720], [-4, 720]];
    solid(ctx, prop);
    sheet(ctx, rng, prop, 0x5a463a, 26);
    inside(ctx, [[0, 318], [72, 302], [76, 340], [0, 356]], () => {
      ctx.fillStyle = '#c29a24';
      ctx.fillRect(-4, 290, 90, 80);
      ctx.fillStyle = '#16140e';
      for (let x = -60; x < 100; x += 24) path(ctx, [[x, 370], [x + 12, 370], [x + 52, 290], [x + 40, 290]]), ctx.fill();
    });
    // a post with a warning plate
    castShadow(ctx, () => plank(ctx, rng, 20, 150, 22, 120, 0x4a3822, false));
    path(ctx, [[31, 108], [76, 184], [-14, 184]]);
    ctx.fillStyle = '#c29a24';
    ctx.fill();
    ctx.strokeStyle = '#15120c';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#15120c';
    ctx.fillRect(27, 134, 8, 28);
    ctx.fillRect(27, 168, 8, 8);
    // tyres stacked on the right, and a lamp on a pole above them
    ctx.fillStyle = '#17150f';
    ctx.fillRect(1240, 120, 12, 270);
    softCircle(ctx, 1228, 128, 52, 'rgba(255,196,110,0.3)', 'rgba(255,196,110,0)');
    ctx.fillStyle = '#2a261c';
    ctx.fillRect(1206, 112, 46, 14);
    ctx.fillStyle = 'rgba(255,210,130,0.9)';
    ctx.fillRect(1212, 126, 30, 7);
    for (let y = 668, i = 0; y > 360; y -= 54, i++) tyre(ctx, rng, 1190 + (i % 2) * 9, y, 108, 52);
    vignette(ctx, 0.48);
  },
  cover(ctx, rng) {
    ctx.fillStyle = '#17120c';
    ctx.fillRect(0, LIP + 18, W, COVER_H);
    // a patchwork of steel sheets and pallets
    for (let x = -30, i = 0; x < W; i++) {
      const w = rand(rng, 150, 250), top = LIP + rand(rng, -2, 10);
      if (i % 2 === 0) {
        sheet(ctx, rng, [[x, top], [x + w, top + rand(rng, -6, 6)], [x + w + 4, COVER_H], [x - 4, COVER_H]], i % 4 === 0 ? 0x3e5048 : 0x6a4632, 24);
      } else {
        for (let px = x; px < x + w - 10; px += 36) plank(ctx, rng, px + 2, top + rand(rng, -4, 8), 30, COVER_H, mix(0x66502f, 0x453520, rng()), false);
        for (const dy of [22, 76]) plank(ctx, rng, x, top + dy, w, 18, 0x57432a);
      }
      x += w - 4;
    }
    // old paint
    ctx.fillStyle = 'rgba(226,214,180,0.7)';
    ctx.font = 'bold 44px "Saira Stencil One", sans-serif';
    ctx.fillText('KEEP OUT', 292, LIP + 66);
    bloodStain(ctx, rng, 900, LIP + 34, 18, 5, 0.75);
    const g = ctx.createLinearGradient(0, LIP, 0, COVER_H);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.65)');
    ctx.fillStyle = g;
    ctx.fillRect(0, LIP, W, COVER_H);
    wireCoil(ctx, rng, -10, W + 20, LIP - 3, 20, 15);
  },
  side(ctx, rng, w, h) {
    sheet(ctx, rng, box(0, 0, w, h), 0x252a24, 30);
    const g = ctx.createLinearGradient(w, 0, 0, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0.82)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  },
  top: sky,
};

const PAINTERS: Record<PaintedView, Painters> = { roof, ledge, tower, window: house, barricade };

export interface ViewTextures {
  frame: string;
  cover: string;
  side: string;
  top: string;
}

/** Paints a place's pictures if they are not painted yet, and returns their texture keys. */
export function viewTextures(scene: Phaser.Scene, view: PaintedView): ViewTextures {
  const keys: ViewTextures = { frame: `view:${view}:frame`, cover: `view:${view}:cover`, side: `view:${view}:side`, top: `view:${view}:top` };
  const painters = PAINTERS[view];
  const seed = [...view].reduce((n, c) => n * 31 + c.charCodeAt(0), 7);
  const make = (key: string, w: number, h: number, paint: (ctx: Ctx, rng: Rng) => void): void => {
    if (scene.textures.exists(key)) return;
    const { canvas, ctx } = makeCanvas(w, h);
    paint(ctx, mulberry32(seed + key.length));
    scene.textures.addCanvas(key, canvas);
  };
  make(keys.frame, W, H, painters.frame);
  make(keys.cover, W, COVER_H, painters.cover);
  make(keys.side, BLEED.x, MAX_SCREEN.height, (ctx, rng) => painters.side(ctx, rng, BLEED.x, MAX_SCREEN.height));
  make(keys.top, MAX_SCREEN.width, BLEED.y, (ctx, rng) => painters.top(ctx, rng, MAX_SCREEN.width, BLEED.y));
  return keys;
}
