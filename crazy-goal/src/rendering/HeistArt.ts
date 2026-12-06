import { clamp, TAU } from '../core/math';
import type { LevelDefinition } from '../levels/LevelDefinition';
import type { Keeper } from '../mechanics/Keeper';
import type { Laser } from '../mechanics/Laser';
import type { Rival } from '../mechanics/Rival';
import { rgba } from './Palette';
import { venueOf } from './VenueArt';

/**
 * The heist look's shared pieces. A heist level keeps the game's physics and only changes how things are drawn: the
 * room, its exit door, the street and the getaway are in heist/RoomArt.ts and heist/GetawayArt.ts, the loot in
 * heist/LootArt.ts; here are the score card's words, the security robot, the guards' flashlights and the lasers.
 * Every function here is drawing only.
 */

/** True for the levels drawn as a heist. */
export const isHeist = (def: LevelDefinition): boolean => venueOf(def) === 'museum';

/** The score card's football words, said the heist way. Anything not here reads the same in both. */
const HEIST_WORDS: Readonly<Record<string, string>> = {
  GOAL: 'OUT THE DOOR',
  'PINBALL GOAL': 'PINBALL JOB',
  'OFF THE KEEPER': 'OFF THE ROBOT',
  'PAST THE KEEPER': 'PAST THE ROBOT',
  'LOB THE KEEPER': 'OVER THE ROBOT',
  'OFF THE DEFENDER': 'OFF A GUARD',
  'THROUGH BALL': 'THROUGH PASS',
  'LONG BALL': 'LONG THROW',
  'IN OFF THE POST': 'OFF THE DOOR FRAME',
  'CRAZY SCORE': 'LOOT VALUE',
  'x{n} CRAZY COMBO': 'x{n} SNEAKY COMBO',
  // The star tasks.
  'SMASH THE GLASS AND SCORE': 'SMASH A CASE',
  'USE EVERY TEAMMATE': 'USE THE WHOLE CREW',
  'TOUCH NO DEFENDER': 'TOUCH NO GUARD',
  'OFF A DEFENDER': 'OFF A GUARD',
  'SOLO GOAL': 'ONE FLICK',
};

/** A score card word for this level: the heist's own word in the museum, the football one everywhere else. */
export const cardWord = (def: LevelDefinition, label: string): string => (isHeist(def) ? (HEIST_WORDS[label] ?? label) : label);

const INK = '#141826';
const GOLD = '#e8b931';
const STEEL = '#aeb8c6';
const STEEL_DARK = '#5d6878';
const ALARM = '#ff3344';
const BEAM = '#ff2d55';

// ─── Museum props, also used round the room (heist/RoomArt.ts) ───────────────────────────────────────────────────

export function paintColumn(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const r = 24;
  ctx.fillStyle = rgba('#000000', 0.32);
  ctx.beginPath();
  ctx.ellipse(x + 10, y + 8, r * 1.15, r * 0.8, 0, 0, TAU);
  ctx.fill();
  // The square plinth, then the round shaft seen from above, its capital lit.
  ctx.fillStyle = '#cfc6b4';
  ctx.fillRect(x - r - 4, y - r - 4, (r + 4) * 2, (r + 4) * 2);
  ctx.fillStyle = '#f3eee3';
  ctx.beginPath();
  ctx.arc(x, y - 4, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rgba('#a89f8c', 0.7);
  ctx.lineWidth = 1.5;
  for (let a = 0; a < TAU; a += TAU / 12) {
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.55, y - 4 + Math.sin(a) * r * 0.55);
    ctx.lineTo(x + Math.cos(a) * r * 0.95, y - 4 + Math.sin(a) * r * 0.95);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x - 6, y - 10, r * 0.4, 0, TAU);
  ctx.fill();
}

/** A treasure the Baron has not got round to yet: a glass case on a pedestal with something precious inside. */
export function paintCase(ctx: CanvasRenderingContext2D, x: number, y: number, rng: () => number): void {
  const s = 30;
  ctx.fillStyle = rgba('#000000', 0.32);
  ctx.fillRect(x - s + 8, y - s + 10, s * 2, s * 2);
  ctx.fillStyle = '#2c2433';
  ctx.fillRect(x - s, y - s, s * 2, s * 2);
  ctx.fillStyle = '#463a52';
  ctx.fillRect(x - s + 4, y - s + 4, s * 2 - 8, s * 2 - 8);
  const kind = Math.floor(rng() * 3);
  if (kind === 0) {
    // A crown.
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(x - 12, y + 6);
    ctx.lineTo(x - 12, y - 6);
    ctx.lineTo(x - 6, y);
    ctx.lineTo(x, y - 9);
    ctx.lineTo(x + 6, y);
    ctx.lineTo(x + 12, y - 6);
    ctx.lineTo(x + 12, y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = ALARM;
    ctx.beginPath();
    ctx.arc(x, y + 2, 2.5, 0, TAU);
    ctx.fill();
  } else if (kind === 1) {
    // A vase.
    ctx.fillStyle = '#2f7fb8';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 9, 11, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f4efe2';
    ctx.fillRect(x - 9, y, 18, 3);
  } else {
    // An egg of gold and jewels.
    ctx.fillStyle = '#c9a227';
    ctx.beginPath();
    ctx.ellipse(x, y, 8, 11, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4ad7d1';
    ctx.fillRect(x - 8, y - 1, 16, 2.5);
  }
  // The glass: a pale sheen with a bright edge.
  ctx.fillStyle = rgba('#bfe8ff', 0.22);
  ctx.fillRect(x - s + 4, y - s + 4, s * 2 - 8, s * 2 - 8);
  ctx.strokeStyle = rgba('#e6f7ff', 0.75);
  ctx.lineWidth = 2;
  ctx.strokeRect(x - s + 4, y - s + 4, s * 2 - 8, s * 2 - 8);
  ctx.beginPath();
  ctx.moveTo(x - s + 9, y + s - 14);
  ctx.lineTo(x - s + 22, y - s + 9);
  ctx.stroke();
}

// ─── The robot in the vault ─────────────────────────────────────────────────────────────────────────────────────

/** The security robot that keeps the vault: a squat steel body on a hover-skirt, one red eye, two paddle arms. */
export function drawRobot(ctx: CanvasRenderingContext2D, keeper: Keeper, time: number): void {
  const { x, y } = keeper.body;
  const lean = clamp(keeper.lean, -1, 1);
  const dive = clamp(keeper.dive, 0, 1);
  const hover = Math.sin(time * 4) * 1.5;
  const bodyY = y - 14 + hover;

  // Shadow and the hover glow under him.
  ctx.fillStyle = rgba('#000000', 0.3);
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 6, 30, 10, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = rgba('#4ad7ff', 0.35 + 0.15 * Math.sin(time * 8));
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 22, 6, 0, 0, TAU);
  ctx.fill();

  // Arms: paddles on telescopic arms. Diving, the arm on the lean side shoots out.
  const side = lean === 0 ? 1 : Math.sign(lean);
  for (const s of [-1, 1]) {
    const reach = 26 + (s === side ? dive * 34 : 0);
    const ax = x + s * reach;
    const ay = bodyY - 6 - (s === side ? dive * 6 : 0);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + s * 18, bodyY - 4);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.strokeStyle = STEEL_DARK;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(ax, ay, 7.5, 11.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffcc33';
    ctx.beginPath();
    ctx.ellipse(ax, ay, 5.5, 9.5, 0, 0, TAU);
    ctx.fill();
  }

  // Body: a rounded steel box.
  roundRect(ctx, x - 22, bodyY - 22, 44, 30, 9);
  ctx.fillStyle = INK;
  ctx.fill();
  roundRect(ctx, x - 20, bodyY - 20, 40, 26, 8);
  ctx.fillStyle = STEEL;
  ctx.fill();
  ctx.fillStyle = rgba('#ffffff', 0.5);
  ctx.fillRect(x - 15, bodyY - 18, 22, 3);
  // A hazard stripe across his front.
  ctx.fillStyle = '#ffcc33';
  ctx.fillRect(x - 20, bodyY - 1, 40, 5);
  ctx.fillStyle = INK;
  for (let k = -18; k < 20; k += 8) {
    ctx.beginPath();
    ctx.moveTo(x + k, bodyY + 4);
    ctx.lineTo(x + k + 4, bodyY - 1);
    ctx.lineTo(x + k + 7, bodyY - 1);
    ctx.lineTo(x + k + 3, bodyY + 4);
    ctx.closePath();
    ctx.fill();
  }
  // Head dome with the visor; the eye sweeps from side to side and follows his lean.
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x, bodyY - 22, 15, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = STEEL;
  ctx.beginPath();
  ctx.arc(x, bodyY - 22, 13, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = '#1b1f2c';
  ctx.fillRect(x - 11, bodyY - 30, 22, 7);
  const eye = x + clamp(lean * 0.8 + Math.sin(time * 2.4) * 0.35, -1, 1) * 7;
  ctx.fillStyle = rgba(ALARM, 0.45);
  ctx.beginPath();
  ctx.arc(eye, bodyY - 26.5, 6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = ALARM;
  ctx.beginPath();
  ctx.arc(eye, bodyY - 26.5, 3, 0, TAU);
  ctx.fill();
  // Antenna with a blinking tip.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 6, bodyY - 35);
  ctx.lineTo(x + 9, bodyY - 44);
  ctx.stroke();
  ctx.fillStyle = Math.sin(time * 6) > 0 ? ALARM : '#6a1820';
  ctx.beginPath();
  ctx.arc(x + 9, bodyY - 45, 2.8, 0, TAU);
  ctx.fill();
}

// ─── The guards' flashlights ────────────────────────────────────────────────────────────────────────────────────

/** Segments along the rim of a sight cone. */
const CONE_STEPS = 12;

/**
 * The outline of a guard's lit cone: his position first, then the rim from one edge to the other, at the range he
 * can see. Empty for a guard without a flashlight.
 */
export function conePoints(rival: Rival): { x: number; y: number }[] {
  const s = rival.sight;
  if (!s) return [];
  const { x, y } = rival.body;
  const pts = [{ x, y }];
  for (let i = 0; i <= CONE_STEPS; i++) {
    const a = rival.facing - s.spread + (2 * s.spread * i) / CONE_STEPS;
    pts.push({ x: x + Math.cos(a) * s.range, y: y + Math.sin(a) * s.range });
  }
  return pts;
}

/** The lit cone on the floor: warm yellow while he watches, red once he has seen the loot. */
export function drawCone(ctx: CanvasRenderingContext2D, rival: Rival, time: number): void {
  const pts = conePoints(rival);
  if (pts.length === 0 || !rival.sight) return;
  const { x, y } = pts[0];
  const colour = rival.alerted ? ALARM : '#ffe27a';
  const flicker = rival.alerted ? 0.75 + 0.25 * Math.sin(time * 14) : 0.92 + 0.08 * Math.sin(time * 9.7);
  const g = ctx.createRadialGradient(x, y, 8, x, y, rival.sight.range);
  g.addColorStop(0, rgba(colour, 0.5 * flicker));
  g.addColorStop(0.75, rgba(colour, 0.22 * flicker));
  g.addColorStop(1, rgba(colour, 0));
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  // The cone's two edges, faint, so its reach reads even where the light is weak.
  ctx.strokeStyle = rgba(colour, 0.35 * flicker);
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(pts[1].x, pts[1].y);
  ctx.lineTo(x, y);
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** The red "!" over a guard who has seen the loot: it pops up, then bobs. */
export function drawAlarm(ctx: CanvasRenderingContext2D, rival: Rival, time: number): void {
  if (!rival.alerted) return;
  const { x, y } = rival.body;
  const bob = Math.sin(time * 9) * 2.5;
  const cy = y - 66 + bob;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x, cy, 15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = ALARM;
  ctx.beginPath();
  ctx.arc(x, cy, 12.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 2.3, cy - 8, 4.6, 10);
  ctx.beginPath();
  ctx.arc(x, cy + 6, 2.5, 0, TAU);
  ctx.fill();
}

// ─── Lasers ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** How high the beam runs above the floor, on the screen. */
const BEAM_LIFT = 14;

/** A laser: an emitter post at each end and the beam between, lit, flickering before it lights, or dark. */
export function drawLaser(ctx: CanvasRenderingContext2D, laser: Laser, time: number): void {
  const { x1, y1, x2, y2 } = laser.def;
  // Where the beam crosses the floor, always: a dotted track, so the player knows where it will be.
  ctx.strokeStyle = rgba(BEAM, laser.lit ? 0.35 : 0.22);
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 7]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (laser.lit) {
    const pulse = 0.85 + 0.15 * Math.sin(time * 30);
    // A red glow on the floor under it.
    ctx.strokeStyle = rgba(BEAM, 0.18);
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    beam(ctx, x1, y1 - BEAM_LIFT, x2, y2 - BEAM_LIFT, pulse);
  } else if (laser.warn && Math.sin(time * 70) > 0) {
    // About to light: a thin flickering thread.
    ctx.strokeStyle = rgba(BEAM, 0.6);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1 - BEAM_LIFT);
    ctx.lineTo(x2, y2 - BEAM_LIFT);
    ctx.stroke();
  }
  emitter(ctx, x1, y1, laser.lit || laser.warn, time);
  emitter(ctx, x2, y2, laser.lit || laser.warn, time);
}

function beam(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, pulse: number): void {
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(BEAM, 0.3 * pulse);
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = rgba(BEAM, 0.9);
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.strokeStyle = rgba('#ffe1e8', pulse);
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function emitter(ctx: CanvasRenderingContext2D, x: number, y: number, on: boolean, time: number): void {
  ctx.fillStyle = rgba('#000000', 0.3);
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 3, 10, 5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillRect(x - 7, y - BEAM_LIFT - 9, 14, BEAM_LIFT + 11);
  ctx.fillStyle = STEEL_DARK;
  ctx.fillRect(x - 5, y - BEAM_LIFT - 7, 10, BEAM_LIFT + 7);
  ctx.fillStyle = on ? BEAM : '#5a1a24';
  ctx.beginPath();
  ctx.arc(x, y - BEAM_LIFT, on ? 4 + Math.sin(time * 20) * 0.6 : 3.5, 0, TAU);
  ctx.fill();
}

// ─── Small helpers ──────────────────────────────────────────────────────────────────────────────────────────────

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
