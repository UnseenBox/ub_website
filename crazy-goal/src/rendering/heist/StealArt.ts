import { clamp01, easeOutCubic, lerp, TAU } from '../../core/math';
import type { HeistLook, Place } from '../../heist/places';
import { rgba } from '../Palette';
import { shade } from './GetawayArt';
import { drawLootOf } from './LootArt';

/**
 * The lift, at the start of every try: the loot sits under glass on its display stand beside the thief's spot (in a
 * bank, in an open safe), the glass is cut and pops off, the loot is snatched down onto the spot, and the stand sinks
 * out of the way. Under a second, drawing only: the player can flick at any moment and the lift just stops.
 */

const INK = '#141826';

export const STEAL = {
  /** The cutter runs round the glass. */
  cut: 0.28,
  /** The glass pops off. */
  pop: 0.42,
  /** The loot lands on the spot. */
  land: 0.72,
  /** The stand is gone. */
  done: 1.15,
} as const;

/** True while the loot is still on its stand or in the air, so the ball itself is not drawn. */
export const stealing = (t: number | null): boolean => t !== null && t < STEAL.land;

/** Where the stand is: beside the spot, up the screen a little, so it never stands behind the thief. */
export const standOf = (spot: { x: number; y: number }): { x: number; y: number } => ({ x: spot.x + 58, y: spot.y - 16 });

/** `t` is seconds since the try began (negative while it waits for the camera). */
export function drawSteal(ctx: CanvasRenderingContext2D, spot: { x: number; y: number }, look: HeistLook, place: Place, t: number, time: number): void {
  if (t >= STEAL.done) return;
  const stand = standOf(spot);
  const fade = 1 - clamp01((t - STEAL.land) / (STEAL.done - STEAL.land));
  // The stand sinks into the floor once it is empty.
  const sink = 1 - fade;
  const lift = 34 * (1 - sink);
  ctx.save();
  ctx.globalAlpha = fade;
  if (place.kind === 'bank') safe(ctx, stand.x, stand.y, lift, clamp01(t / STEAL.cut));
  else plinth(ctx, stand.x, stand.y, lift, place);
  ctx.restore();

  const top = { x: stand.x, y: stand.y - lift - 10 };
  if (t < STEAL.pop) drawLootOf(ctx, look.loot, top.x, top.y, 14, time);
  if (place.kind !== 'bank') glass(ctx, top.x, top.y, t, fade);
  if (t >= STEAL.pop && t < STEAL.land) {
    // Snatched: a quick hop from the stand down onto the spot, with a swish behind it.
    const k = easeOutCubic((t - STEAL.pop) / (STEAL.land - STEAL.pop));
    const x = lerp(top.x, spot.x, k);
    const y = lerp(top.y, spot.y, k) - Math.sin(k * Math.PI) * 34;
    ctx.strokeStyle = rgba('#ffffff', 0.6 * (1 - k));
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const o of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(x + 14 + Math.abs(o), y + o - 6);
      ctx.lineTo(x + 34 + Math.abs(o), y + o - 14);
      ctx.stroke();
    }
    drawLootOf(ctx, look.loot, x, y, lerp(14, 13, k), time);
  }
}

/** A marble display stand from above, its top lifted up the screen. */
function plinth(ctx: CanvasRenderingContext2D, x: number, y: number, lift: number, place: Place): void {
  const s = 22;
  ctx.fillStyle = rgba('#000000', 0.28);
  ctx.fillRect(x - s + 5, y - s + 6, s * 2, s * 2);
  ctx.fillStyle = place.wall.side;
  ctx.fillRect(x - s, y - s - lift, s * 2, s * 2 + lift);
  ctx.fillStyle = place.wall.top;
  ctx.fillRect(x - s, y - s - lift, s * 2, s * 2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - s, y - s - lift, s * 2, s * 2 + lift);
  ctx.fillStyle = place.wall.rail;
  ctx.fillRect(x - s, y + s - lift - 3, s * 2, 3);
}

/** The glass dome over the loot: a cutter runs round it, then the cut disc flies off and shatters. */
function glass(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, fade: number): void {
  const r = 22;
  if (t < STEAL.pop) {
    ctx.fillStyle = rgba('#bfe8ff', 0.3);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba('#e6f7ff', 0.85);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - 5, y - 6, r * 0.55, Math.PI * 1.1, Math.PI * 1.5);
    ctx.stroke();
    // The cutter's bright line, running round.
    const k = clamp01(t / STEAL.cut);
    if (k > 0) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, r - 3, -Math.PI / 2, -Math.PI / 2 + k * TAU);
      ctx.stroke();
      const a = -Math.PI / 2 + k * TAU;
      ctx.fillStyle = '#fff6a8';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3), 3.5, 0, TAU);
      ctx.fill();
    }
    return;
  }
  // The disc flies up and off, and a few shards scatter.
  const k = clamp01((t - STEAL.pop) / 0.35);
  if (k >= 1) return;
  ctx.globalAlpha = (1 - k) * fade;
  ctx.fillStyle = rgba('#bfe8ff', 0.45);
  ctx.strokeStyle = rgba('#ffffff', 0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x + 20 * k, y - 40 * k, r * (1 - 0.3 * k), r * 0.6 * (1 - 0.3 * k), 0.6 * k, 0, TAU);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6 + 0.4;
    const d = 10 + 34 * k;
    ctx.fillStyle = rgba('#e6f7ff', 0.9);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d - 10 * k);
    ctx.lineTo(x + Math.cos(a + 0.2) * (d + 6), y + Math.sin(a + 0.2) * (d + 6) - 10 * k);
    ctx.lineTo(x + Math.cos(a - 0.15) * (d + 4), y + Math.sin(a - 0.15) * (d + 4) - 10 * k);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** A little steel safe from above, its door swinging open. */
function safe(ctx: CanvasRenderingContext2D, x: number, y: number, lift: number, open: number): void {
  const s = 23;
  ctx.fillStyle = rgba('#000000', 0.28);
  ctx.fillRect(x - s + 5, y - s + 6, s * 2, s * 2);
  ctx.fillStyle = '#4a5263';
  ctx.fillRect(x - s, y - s - lift, s * 2, s * 2 + lift);
  ctx.fillStyle = '#7d8798';
  ctx.fillRect(x - s, y - s - lift, s * 2, s * 2);
  ctx.fillStyle = '#262b36';
  ctx.fillRect(x - s + 5, y - s - lift + 5, s * 2 - 10, s * 2 - 10);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - s, y - s - lift, s * 2, s * 2 + lift);
  // The door, hinged on the left edge, swinging out and round.
  const a = -open * 1.9;
  ctx.save();
  ctx.translate(x - s, y + s - lift);
  ctx.rotate(a);
  ctx.fillStyle = shade('#7d8798', 0.15);
  ctx.fillRect(0, -4, s * 2, 6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0, -4, s * 2, 6);
  ctx.fillStyle = '#e8b931';
  ctx.fillRect(s * 1.4, -3, 4, 4);
  ctx.restore();
}
