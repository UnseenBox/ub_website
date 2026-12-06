import { TAU } from '../../core/math';
import type { LootId } from '../../heist/places';
import { rgba } from '../Palette';

/**
 * The loot, seen from above, the size of the ball (`r` is the ball's radius). Each kind turns slowly and glints, so
 * it reads as treasure even when it sits still. Drawing only.
 */

const INK = '#141826';
const GOLD = '#f2c14a';
const GOLD_LIGHT = '#fff1a8';
const GOLD_DARK = '#a8761a';

interface GemColours {
  glow: string;
  body: string;
  light: string;
  deep: string;
  table: string;
  edge: string;
}

const DIAMOND: GemColours = { glow: '#9ff4ff', body: '#6fd8f0', light: '#e9fdff', deep: '#1d7fa8', table: '#c8f6ff', edge: '#2a8fb5' };
const RUBY: GemColours = { glow: '#ff8fa8', body: '#e0244a', light: '#ffd6df', deep: '#6e0a22', table: '#ff7d96', edge: '#9c1030' };

/** The colour of the trail the loot leaves in flight. */
export const LOOT_TRAILS: Readonly<Record<LootId, string>> = {
  diamond: '#8ff1ff',
  ruby: '#ff8fa8',
  crown: '#ffe27a',
  idol: '#ffe27a',
  gold: '#ffe27a',
  cash: '#b9f5a6',
};

export function drawLootOf(ctx: CanvasRenderingContext2D, loot: LootId, x: number, y: number, r: number, time: number): void {
  if (r <= 0) return;
  switch (loot) {
    case 'diamond':
      gem(ctx, x, y, r, time, DIAMOND);
      break;
    case 'ruby':
      gem(ctx, x, y, r, time, RUBY);
      break;
    case 'crown':
      crown(ctx, x, y, r, time);
      break;
    case 'idol':
      idol(ctx, x, y, r, time);
      break;
    case 'gold':
      goldBar(ctx, x, y, r, time);
      break;
    case 'cash':
      cashBag(ctx, x, y, r, time);
      break;
  }
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, k = 2.3): void {
  const g = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * k);
  g.addColorStop(0, rgba(colour, 0.45));
  g.addColorStop(1, rgba(colour, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * k, 0, TAU);
  ctx.fill();
}

/** A four-pointed glint that flares now and then. */
function twinkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number, speed = 3.1): void {
  const tw = Math.max(0, Math.sin(time * speed)) ** 6;
  if (tw <= 0.05) return;
  const s = r * (0.5 + 0.7 * tw);
  ctx.fillStyle = rgba('#ffffff', 0.9 * tw);
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.lineTo(x + s * 0.18, y - s * 0.18);
  ctx.lineTo(x + s, y);
  ctx.lineTo(x + s * 0.18, y + s * 0.18);
  ctx.lineTo(x, y + s);
  ctx.lineTo(x - s * 0.18, y + s * 0.18);
  ctx.lineTo(x - s, y);
  ctx.lineTo(x - s * 0.18, y - s * 0.18);
  ctx.closePath();
  ctx.fill();
}

/** A brilliant cut that turns slowly: facets light on the upper left, deeper on the lower right. */
function gem(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number, c: GemColours): void {
  glow(ctx, x, y, r, c.glow);
  const spin = time * 0.9;
  const n = 8;
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = spin + (i * TAU) / n;
    outer.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    inner.push([x + Math.cos(a + TAU / 16) * r * 0.52, y + Math.sin(a + TAU / 16) * r * 0.52]);
  }
  const poly = (pts: [number, number][]): void => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };
  poly(outer);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = c.body;
  ctx.fill();
  for (let i = 0; i < n; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % n];
    const m = inner[i];
    const mid = spin + ((i + 0.5) * TAU) / n;
    const light = 0.5 + 0.5 * Math.cos(mid + Math.PI * 0.75);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(m[0], m[1]);
    ctx.closePath();
    ctx.fillStyle = light > 0.5 ? rgba(c.light, 0.35 + 0.5 * (light - 0.5)) : rgba(c.deep, 0.25 + 0.5 * (0.5 - light));
    ctx.fill();
  }
  poly(inner);
  ctx.fillStyle = c.table;
  ctx.fill();
  ctx.strokeStyle = rgba(c.edge, 0.7);
  ctx.lineWidth = 1;
  ctx.stroke();
  twinkle(ctx, x - r * 0.35, y - r * 0.4, r, time);
}

/** A king's crown from above: a gold band with five points round a red velvet cap and a jewel on top. */
function crown(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number): void {
  glow(ctx, x, y, r, GOLD_LIGHT);
  const spin = time * 0.5;
  const points = 5;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = spin + (i * TAU) / (points * 2);
    const k = i % 2 === 0 ? 1.12 : 0.82;
    const px = x + Math.cos(a) * r * k;
    const py = y + Math.sin(a) * r * k;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.fill();
  // Pearls on the points.
  for (let i = 0; i < points; i++) {
    const a = spin + (i * TAU) / points;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1, r * 0.13, 0, TAU);
    ctx.fill();
  }
  // The velvet cap inside the band.
  ctx.fillStyle = '#9e1b2c';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.62, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Gold arches over the cap and the jewel where they meet.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.6, y);
  ctx.lineTo(x + r * 0.6, y);
  ctx.moveTo(x, y - r * 0.6);
  ctx.lineTo(x, y + r * 0.6);
  ctx.stroke();
  ctx.fillStyle = '#3f8cff';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  twinkle(ctx, x - r * 0.4, y - r * 0.5, r, time, 2.6);
}

/** A little golden idol from above: a round head with a carved face on a stubby body, ruby eyes. */
function idol(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number): void {
  glow(ctx, x, y, r, GOLD_LIGHT);
  const bob = Math.sin(time * 2) * 0.5;
  // Body.
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.35 + bob, r * 0.85, r * 0.7, 0, 0, TAU);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = GOLD_DARK;
  ctx.fill();
  // Head.
  ctx.beginPath();
  ctx.arc(x, y - r * 0.25 + bob, r * 0.72, 0, TAU);
  ctx.stroke();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.55, r * 0.1, x, y - r * 0.25, r * 0.8);
  g.addColorStop(0, GOLD_LIGHT);
  g.addColorStop(1, GOLD);
  ctx.fillStyle = g;
  ctx.fill();
  // The face: brow, ruby eyes, a straight mouth.
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.42, y - r * 0.42 + bob);
  ctx.lineTo(x + r * 0.42, y - r * 0.42 + bob);
  ctx.moveTo(x - r * 0.22, y + r * 0.08 + bob);
  ctx.lineTo(x + r * 0.22, y + r * 0.08 + bob);
  ctx.stroke();
  ctx.fillStyle = '#e0244a';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + s * r * 0.24, y - r * 0.2 + bob, r * 0.11, 0, TAU);
    ctx.fill();
  }
  twinkle(ctx, x - r * 0.35, y - r * 0.6, r, time, 2.2);
}

/** A gold bar from above: a stamped ingot with bevelled edges, turning slowly. */
function goldBar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number): void {
  glow(ctx, x, y, r, GOLD_LIGHT);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(time * 0.8) * 0.35);
  const w = r * 2.2;
  const h = r * 1.3;
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = GOLD_DARK;
  ctx.fill();
  // The top face, smaller than the base: the bevel shows round it.
  const iw = w * 0.74;
  const ih = h * 0.62;
  const g = ctx.createLinearGradient(-iw / 2, -ih / 2, iw / 2, ih / 2);
  g.addColorStop(0, GOLD_LIGHT);
  g.addColorStop(1, GOLD);
  ctx.fillStyle = g;
  ctx.fillRect(-iw / 2, -ih / 2, iw, ih);
  ctx.strokeStyle = rgba(GOLD_DARK, 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [ax, ay, bx, by] of [
    [-w / 2, -h / 2, -iw / 2, -ih / 2],
    [w / 2, -h / 2, iw / 2, -ih / 2],
    [w / 2, h / 2, iw / 2, ih / 2],
    [-w / 2, h / 2, -iw / 2, ih / 2],
  ]) {
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
  }
  ctx.stroke();
  // The stamp.
  ctx.strokeStyle = rgba(GOLD_DARK, 0.9);
  ctx.lineWidth = 1.3;
  ctx.strokeRect(-iw * 0.28, -ih * 0.25, iw * 0.56, ih * 0.5);
  ctx.restore();
  twinkle(ctx, x - r * 0.5, y - r * 0.35, r, time, 2.8);
}

/** A bag of cash from above: a fat canvas sack tied at the neck, a dollar sign on it. */
function cashBag(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number): void {
  glow(ctx, x, y, r, '#c8f7b6', 2);
  const squash = 1 + Math.sin(time * 3) * 0.03;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.15, r * 1.05 * squash, r * 0.95 / squash, 0, 0, TAU);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.2, r * 0.1, x, y, r * 1.1);
  g.addColorStop(0, '#f1dfae');
  g.addColorStop(1, '#c9a464');
  ctx.fillStyle = g;
  ctx.fill();
  // The tied neck and its knot.
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.78, r * 0.42, r * 0.26, 0, 0, TAU);
  ctx.fillStyle = '#b48d4e';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = '#7a3e1c';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.4, y - r * 0.55);
  ctx.lineTo(x + r * 0.4, y - r * 0.55);
  ctx.stroke();
  // The dollar sign.
  ctx.fillStyle = '#2f7d4f';
  ctx.font = `900 ${Math.round(r * 1.05)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', x, y + r * 0.2);
  // A note peeking out of the neck.
  ctx.fillStyle = '#8fd17a';
  ctx.fillRect(x + r * 0.1, y - r * 1.05, r * 0.45, r * 0.28);
}
