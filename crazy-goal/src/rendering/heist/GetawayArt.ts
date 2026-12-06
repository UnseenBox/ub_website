import { clamp01, easeOutCubic, lerp, TAU } from '../../core/math';
import type { Goal } from '../../goal/Goal';
import type { HeistLook, Place } from '../../heist/places';
import { drawFootballer } from '../PlayerArt';
import { rgba } from '../Palette';
import { CREW_KIT } from '../playerLooks';
import { drawLootOf } from './LootArt';

/**
 * The getaway: a car idling in the street outside the exit door, its driver at the wheel, and a thief waiting in the
 * doorway for the loot. When the loot comes through the door he catches it, runs out, dives into the back seat and
 * the car tears off. Drawing only; `since` is real seconds since the goal, or null before it.
 */

const INK = '#141826';
const GLASS = '#26344f';
/** The car, seen from above: its length along the street and its width across it. */
const CAR_L = 150;
const CAR_W = 62;
const CAR_LIFT = 16;

/** Where the street's near kerb is, above the door. */
export const kerbY = (g: Goal): number => g.backY - 46;

/** The car's middle, waiting at the kerb a little right of the door so its back door lines up with it. */
export function carSpot(g: Goal): { x: number; y: number } {
  return { x: g.cx + 44, y: kerbY(g) - CAR_W / 2 - 8 };
}

/** The timeline after the goal, in real seconds. */
export const GETAWAY = {
  /** The loot leaves the doorway for his hands. */
  toss: 0.1,
  /** It is in them. */
  catch: 0.32,
  /** He sets off for the car. */
  run: 0.4,
  /** He reaches it. */
  board: 0.8,
  /** The door shuts and the car goes. */
  go: 0.96,
  /** It is out of sight. */
  gone: 2.2,
} as const;

/** Seconds the result card waits in a heist so the getaway is seen first. */
export const GETAWAY_LEAD = 1.2;

/** True once the loot has left the doorway for the catcher: the ball itself is no longer drawn. */
export const lootCaught = (since: number | null): boolean => since !== null && since >= GETAWAY.toss;

export function drawGetaway(ctx: CanvasRenderingContext2D, g: Goal, look: HeistLook, place: Place, since: number | null, time: number): void {
  const car = carSpot(g);
  const go = since === null ? 0 : Math.max(0, since - GETAWAY.go);
  // It pulls away hard: a short wheelspin, then it is gone down the street.
  const dx = go > 0 ? 900 * go * go + 120 * go : 0;
  const idle = since === null || go <= 0 ? Math.sin(time * 38) * 0.6 : 0;
  const cx = car.x + dx;
  const cy = car.y + idle;

  // Rubber laid on the road as it pulls off.
  if (go > 0) {
    ctx.strokeStyle = rgba('#0a0b10', 0.55 * clamp01(1.6 - go));
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(car.x - CAR_L * 0.3, car.y + s * CAR_W * 0.42);
      ctx.lineTo(Math.min(cx - CAR_L * 0.3, car.x + 260), car.y + s * CAR_W * 0.42);
      ctx.stroke();
    }
  }
  exhaust(ctx, cx - CAR_L / 2, cy + CAR_W * 0.28, time, since !== null && go > 0 ? go : -1);

  // The thief waiting on the pavement beside the door, waving for it; he catches it and runs for the car.
  const door = { x: g.cx - 78, y: g.backY - 16 };
  const rear = { x: car.x - CAR_L * 0.18, y: car.y + CAR_W / 2 + 12 };
  if (since === null || since < GETAWAY.board) {
    const run = since === null ? 0 : clamp01((since - GETAWAY.run) / (GETAWAY.board - GETAWAY.run));
    const k = easeOutCubic(run);
    const x = lerp(door.x, rear.x, k);
    const y = lerp(door.y, rear.y, k);
    const facing = run > 0 ? Math.atan2(rear.y - door.y, rear.x - door.x) : since === null ? Math.PI / 2 : 0;
    const pose = since === null ? 'call' : since < GETAWAY.run ? 'cheer' : 'run';
    drawFootballer(ctx, { x, y, facing, kit: CREW_KIT, pose, t: time, num: 7, outfit: 'crew' });
    if (since !== null && since >= GETAWAY.toss) {
      // Out of the doorway in a little arc to his hands, then held up over his head.
      const f = clamp01((since - GETAWAY.toss) / (GETAWAY.catch - GETAWAY.toss));
      const lx = lerp(g.cx, x, f);
      const ly = lerp(g.backY, y - 40, f) - Math.sin(f * Math.PI) * 46;
      drawLootOf(ctx, look.loot, lx, ly, lerp(12, 10, f), time);
    }
  }

  drawCar(ctx, cx, cy, place.car, since, time);
  // The back door, swung open for him until he is in.
  const open = since === null ? 0.25 : since < GETAWAY.go ? 1 : 0;
  if (open > 0 && go <= 0) backDoor(ctx, car.x - CAR_L * 0.18, car.y + CAR_W / 2, open, place.car);
  // He dives in: the last of him vanishing into the back seat.
  if (since !== null && since >= GETAWAY.board && since < GETAWAY.go) {
    const k = clamp01((since - GETAWAY.board) / (GETAWAY.go - GETAWAY.board));
    ctx.globalAlpha = 1 - k;
    drawFootballer(ctx, { x: rear.x + 4, y: lerp(rear.y, car.y + 6, k), facing: -Math.PI / 2, kit: CREW_KIT, pose: 'dive', t: time, num: 7, outfit: 'crew', shadow: false });
    ctx.globalAlpha = 1;
  }
}

/** The getaway car from above, facing right along the street, the driver's beanie seen through the windscreen. */
function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, paint: string, since: number | null, time: number): void {
  const hl = CAR_L / 2;
  const hw = CAR_W / 2;
  // Shadow.
  ctx.fillStyle = rgba('#000000', 0.35);
  roundRect(ctx, x - hl + 6, y - hw + 8, CAR_L, CAR_W, 18);
  ctx.fill();
  // Headlights throw light down the street ahead.
  const beam = ctx.createLinearGradient(x + hl, 0, x + hl + 180, 0);
  beam.addColorStop(0, rgba('#fff3b0', 0.38));
  beam.addColorStop(1, rgba('#fff3b0', 0));
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x + hl, y - hw * 0.8);
  ctx.lineTo(x + hl + 180, y - hw * 1.6);
  ctx.lineTo(x + hl + 180, y + hw * 1.6);
  ctx.lineTo(x + hl, y + hw * 0.8);
  ctx.closePath();
  ctx.fill();
  // Wheels on the ground.
  ctx.fillStyle = '#0d0f15';
  for (const sx of [-0.3, 0.3]) {
    for (const sy of [-1, 1]) {
      roundRect(ctx, x + sx * CAR_L - 15, y + sy * hw - (sy < 0 ? 4 : 5), 30, 9, 4);
      ctx.fill();
    }
  }
  // The body's side, then its top lifted up the screen.
  ctx.fillStyle = shade(paint, -0.38);
  roundRect(ctx, x - hl, y - hw - CAR_LIFT + 4, CAR_L, CAR_W + CAR_LIFT - 4, 18);
  ctx.fill();
  const top = y - CAR_LIFT;
  roundRect(ctx, x - hl, top - hw, CAR_L, CAR_W, 18);
  ctx.fillStyle = paint;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Cabin: rear window, roof, windscreen; the bonnet is at +x.
  const ch = CAR_W * 0.78;
  roundRect(ctx, x - CAR_L * 0.3, top - ch / 2, CAR_L * 0.56, ch, 12);
  ctx.fillStyle = GLASS;
  ctx.fill();
  // The driver: a red beanie and the white of his mask behind the windscreen.
  const lean = since !== null && since > GETAWAY.go ? 3 : 0;
  ctx.fillStyle = '#d6332e';
  ctx.beginPath();
  ctx.arc(x + CAR_L * 0.12 - lean, top + hw * 0.32, 8.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(x + CAR_L * 0.12 - lean + 2, top + hw * 0.32 - 7, 4, 14);
  // The roof, over the back seats.
  roundRect(ctx, x - CAR_L * 0.22, top - ch / 2 + 2, CAR_L * 0.3, ch - 4, 8);
  ctx.fillStyle = shade(paint, 0.12);
  ctx.fill();
  ctx.fillStyle = rgba('#ffffff', 0.3);
  ctx.fillRect(x - CAR_L * 0.2, top - ch / 2 + 5, CAR_L * 0.26, 3);
  ctx.fillRect(x + CAR_L * 0.3, top - hw + 6, CAR_L * 0.14, 3);
  // Two racing stripes over the bonnet and boot.
  ctx.fillStyle = rgba('#ffffff', 0.75);
  ctx.fillRect(x + CAR_L * 0.27, top - 6, CAR_L * 0.22, 4);
  ctx.fillRect(x + CAR_L * 0.27, top + 2, CAR_L * 0.22, 4);
  ctx.fillRect(x - hl + 6, top - 6, CAR_L * 0.15, 4);
  ctx.fillRect(x - hl + 6, top + 2, CAR_L * 0.15, 4);
  // Lights.
  ctx.fillStyle = '#fff3b0';
  for (const sy of [-1, 1]) {
    roundRect(ctx, x + hl - 9, top + sy * hw * 0.62 - 6, 7, 12, 3);
    ctx.fill();
  }
  const brake = since !== null && since < GETAWAY.go ? 1 : 0.55 + 0.45 * Math.max(0, Math.sin(time * 3));
  ctx.fillStyle = rgba('#ff2d3a', brake);
  for (const sy of [-1, 1]) {
    roundRect(ctx, x - hl + 2, top + sy * hw * 0.62 - 6, 6, 12, 3);
    ctx.fill();
  }
}

/** The back door on the near side, swung open toward the pavement. */
function backDoor(ctx: CanvasRenderingContext2D, x: number, y: number, open: number, paint: string): void {
  const a = open * 1.1;
  const len = 34;
  ctx.save();
  ctx.translate(x - len / 2, y - CAR_LIFT + 2);
  ctx.rotate(a);
  ctx.fillStyle = INK;
  ctx.fillRect(-1, -4, len + 2, 8);
  ctx.fillStyle = paint;
  ctx.fillRect(0, -3, len, 6);
  ctx.fillStyle = GLASS;
  ctx.fillRect(len * 0.2, -1.5, len * 0.55, 3);
  ctx.restore();
}

/** Grey puffs from the exhaust: lazy while it idles, a thick cloud as it pulls away. */
function exhaust(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, go: number): void {
  const n = go >= 0 ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const age = go >= 0 ? clamp01(go * 1.6 - i * 0.08) : (time * 0.9 + i / n) % 1;
    if (age <= 0 || age >= 1) continue;
    const r = (go >= 0 ? 16 : 7) + age * (go >= 0 ? 26 : 12);
    ctx.fillStyle = rgba('#c9ccd6', (1 - age) * (go >= 0 ? 0.5 : 0.35));
    ctx.beginPath();
    ctx.arc(x - age * (go >= 0 ? 70 : 30) - i * 6, y - age * 10 + (i % 2) * 6, r, 0, TAU);
    ctx.fill();
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A `#rrggbb` colour made lighter (k > 0) or darker (k < 0). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number): number => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
