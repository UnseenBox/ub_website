import { clamp, hashString, seededRandom, TAU } from '../core/math';
import type { Goal } from '../goal/Goal';
import type { Level } from '../levels/Level';
import type { LevelDefinition } from '../levels/LevelDefinition';
import type { Keeper } from '../mechanics/Keeper';
import type { Laser } from '../mechanics/Laser';
import type { Rival } from '../mechanics/Rival';
import type { ViewRect } from './Camera';
import { rgba } from './Palette';
import { pitchPath } from './PitchArt';
import { venueOf } from './VenueArt';

/**
 * The heist look. A museum level keeps the game's physics and only changes how things are drawn: a marble floor
 * instead of grass, the museum's halls round it, a vault for the goal, a security robot in it, a diamond for the
 * ball, and guards with flashlights. Every function here is drawing only.
 */

/** True for the levels drawn as a heist. */
export const isHeist = (def: LevelDefinition): boolean => venueOf(def) === 'museum';

/** The score card's football words, said the heist way. Anything not here reads the same in both. */
const HEIST_WORDS: Readonly<Record<string, string>> = {
  GOAL: 'IN THE VAULT',
  'PINBALL GOAL': 'PINBALL JOB',
  'OFF THE KEEPER': 'OFF THE ROBOT',
  'PAST THE KEEPER': 'PAST THE ROBOT',
  'LOB THE KEEPER': 'OVER THE ROBOT',
  'OFF THE DEFENDER': 'OFF A GUARD',
  'THROUGH BALL': 'THROUGH PASS',
  'LONG BALL': 'LONG THROW',
  'IN OFF THE POST': 'OFF THE VAULT DOOR',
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
const GOLD_DARK = '#9c7414';
const STEEL = '#aeb8c6';
const STEEL_DARK = '#5d6878';
const ALARM = '#ff3344';
const BEAM = '#ff2d55';
/** How far out from the boards the museum is drawn before the view's edge takes over. */
const BAND = 70;

// ─── The floor ──────────────────────────────────────────────────────────────────────────────────────────────────

/** The playing floor: chequered marble with a red carpet up the middle to the vault, and pools of gallery light. */
export function paintMarble(ctx: CanvasRenderingContext2D, level: Level): void {
  const { arena, goal } = level.def;
  const rng = seededRandom(hashString(level.def.id) ^ 0x3a8b1e);
  ctx.save();
  pitchPath(ctx, level);
  ctx.clip();

  const tile = 64;
  const x0 = arena.x - 40;
  const y0 = arena.y - 40;
  for (let y = y0, j = 0; y < arena.y + arena.h + 40; y += tile, j++) {
    for (let x = x0, i = 0; x < arena.x + arena.w + 40; x += tile, i++) {
      ctx.fillStyle = (i + j) % 2 === 0 ? '#efe9de' : '#d9d2c4';
      ctx.fillRect(x, y, tile, tile);
    }
  }
  // Veins in the stone: thin grey wisps that cross the tiles.
  ctx.strokeStyle = rgba('#8f8778', 0.28);
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    let x = arena.x + rng() * arena.w;
    let y = arena.y + rng() * arena.h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rng() - 0.3) * 60;
      y += (rng() - 0.5) * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Grout lines.
  ctx.strokeStyle = rgba('#a59c8a', 0.35);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = x0; x < arena.x + arena.w + 40; x += tile) {
    ctx.moveTo(x, y0);
    ctx.lineTo(x, arena.y + arena.h + 40);
  }
  for (let y = y0; y < arena.y + arena.h + 40; y += tile) {
    ctx.moveTo(x0, y);
    ctx.lineTo(arena.x + arena.w + 40, y);
  }
  ctx.stroke();

  // The red carpet: from the near end of the hall to the vault door, with a gold edge.
  const cw = Math.min(goal.width * 0.9, 150);
  ctx.fillStyle = '#9e1b2c';
  ctx.fillRect(goal.x - cw / 2, goal.lineY, cw, arena.y + arena.h + 40 - goal.lineY);
  ctx.fillStyle = rgba('#5e0c18', 0.35);
  for (let y = goal.lineY + 18; y < arena.y + arena.h + 40; y += 36) ctx.fillRect(goal.x - cw / 2 + 10, y, cw - 20, 3);
  ctx.fillStyle = GOLD;
  ctx.fillRect(goal.x - cw / 2, goal.lineY, 5, arena.y + arena.h + 40 - goal.lineY);
  ctx.fillRect(goal.x + cw / 2 - 5, goal.lineY, 5, arena.y + arena.h + 40 - goal.lineY);

  // Gallery lights: soft warm pools down each side, and the room's corners in shadow.
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 4; i++) {
    for (const side of [0.22, 0.78]) {
      const lx = arena.x + arena.w * side;
      const ly = arena.y + arena.h * (0.15 + i * 0.25);
      const g = ctx.createRadialGradient(lx, ly, 10, lx, ly, 190);
      g.addColorStop(0, rgba('#fff3c8', 0.3));
      g.addColorStop(1, rgba('#fff3c8', 0));
      ctx.fillStyle = g;
      ctx.fillRect(lx - 190, ly - 190, 380, 380);
    }
  }
  const vignette = ctx.createRadialGradient(
    arena.x + arena.w / 2,
    arena.y + arena.h / 2,
    Math.min(arena.w, arena.h) * 0.35,
    arena.x + arena.w / 2,
    arena.y + arena.h / 2,
    Math.hypot(arena.w, arena.h) * 0.62,
  );
  vignette.addColorStop(0, rgba('#1a1420', 0));
  vignette.addColorStop(1, rgba('#1a1420', 0.32));
  ctx.fillStyle = vignette;
  ctx.fillRect(arena.x - 40, arena.y - 40, arena.w + 80, arena.h + 80);

  // The ball's starting spot: a brass plate set in the floor.
  const spot = level.def.ballStart;
  ctx.fillStyle = rgba(GOLD_DARK, 0.7);
  ctx.beginPath();
  ctx.arc(spot.x, spot.y, 16, 0, TAU);
  ctx.fill();
  ctx.fillStyle = rgba(GOLD, 0.8);
  ctx.beginPath();
  ctx.arc(spot.x, spot.y, 11, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ─── The halls round the floor ──────────────────────────────────────────────────────────────────────────────────

/** Everything outside the boards: the far wall hung with paintings, columns and glass cases down the sides. */
export function paintMuseum(ctx: CanvasRenderingContext2D, view: ViewRect, level: Level): void {
  const rng = seededRandom(hashString(level.def.id) ^ 0x6d05e0);
  const { arena } = level.def;
  // A dark parquet floor round the hall.
  ctx.fillStyle = '#3b2a22';
  ctx.fillRect(view.x, view.y, view.w, view.h);
  ctx.strokeStyle = rgba('#24170f', 0.6);
  ctx.lineWidth = 2;
  ctx.beginPath();
  const plank = 26;
  for (let y = Math.floor(view.y / plank) * plank; y < view.y + view.h; y += plank) {
    ctx.moveTo(view.x, y);
    ctx.lineTo(view.x + view.w, y);
    const shift = (Math.round(y / plank) % 2) * 60;
    for (let x = Math.floor(view.x / 120) * 120 + shift; x < view.x + view.w; x += 120) {
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + plank);
    }
  }
  ctx.stroke();

  // The far wall, behind the vault: burgundy, with a gold rail and paintings in gold frames.
  const wallTop = view.y;
  const wallBottom = arena.y - BAND * 0.4;
  if (wallBottom > wallTop) {
    ctx.fillStyle = '#5a1a28';
    ctx.fillRect(view.x, wallTop, view.w, wallBottom - wallTop);
    // Damask: a quiet diamond pattern.
    ctx.fillStyle = rgba('#7a2a3a', 0.5);
    for (let y = wallBottom - 30; y > wallTop; y -= 34) {
      for (let x = Math.floor(view.x / 34) * 34 + ((Math.round(y / 34) % 2) * 17); x < view.x + view.w; x += 34) {
        ctx.beginPath();
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x + 5, y);
        ctx.lineTo(x, y + 6);
        ctx.lineTo(x - 5, y);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = GOLD_DARK;
    ctx.fillRect(view.x, wallBottom - 10, view.w, 10);
    ctx.fillStyle = GOLD;
    ctx.fillRect(view.x, wallBottom - 10, view.w, 3);
    // Paintings, hung away from the vault in the middle.
    const goalX = level.def.goal.x;
    for (let x = arena.x - 200; x < arena.x + arena.w + 200; x += 170 + rng() * 40) {
      if (Math.abs(x - goalX) < level.def.goal.width * 0.9 + 60) continue;
      const w = 74 + rng() * 34;
      const h = Math.min(54 + rng() * 26, wallBottom - wallTop - 30);
      if (h < 24) continue;
      paintPainting(ctx, x, wallBottom - 24 - h, w, h, rng);
    }
  }

  // Columns and glass cases down both sides of the hall.
  for (const side of [-1, 1]) {
    const cx = side < 0 ? arena.x - BAND * 0.5 : arena.x + arena.w + BAND * 0.5;
    for (let y = arena.y + 40, i = 0; y < arena.y + arena.h; y += 150, i++) {
      if (i % 2 === 0) paintColumn(ctx, cx, y);
      else paintCase(ctx, cx + side * 6, y, rng);
    }
    // Further out, more cases in the next hall.
    const fx = side < 0 ? arena.x - BAND - 80 : arena.x + arena.w + BAND + 80;
    for (let y = arena.y + 110; y < arena.y + arena.h; y += 220) paintCase(ctx, fx, y, rng);
  }

  // A velvet rope along the near end, between brass posts.
  const ry = arena.y + arena.h + BAND * 0.55;
  ctx.strokeStyle = '#8e1424';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const posts: number[] = [];
  for (let x = arena.x - BAND; x <= arena.x + arena.w + BAND; x += 110) posts.push(x);
  for (let i = 1; i < posts.length; i++) {
    ctx.beginPath();
    ctx.moveTo(posts[i - 1], ry - 14);
    ctx.quadraticCurveTo((posts[i - 1] + posts[i]) / 2, ry + 4, posts[i], ry - 14);
    ctx.stroke();
  }
  for (const x of posts) {
    ctx.fillStyle = rgba('#000000', 0.3);
    ctx.beginPath();
    ctx.ellipse(x + 4, ry + 4, 9, 4, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = GOLD_DARK;
    ctx.fillRect(x - 3, ry - 16, 6, 18);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(x, ry - 17, 5, 0, TAU);
    ctx.fill();
  }
}

function paintPainting(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rng: () => number): void {
  ctx.fillStyle = rgba('#000000', 0.35);
  ctx.fillRect(x + 4, y + 5, w, h);
  ctx.fillStyle = GOLD_DARK;
  ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
  ctx.fillStyle = GOLD;
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  const kind = Math.floor(rng() * 3);
  if (kind === 0) {
    // A landscape: sky, a hill, the sun.
    ctx.fillStyle = '#86b7d8';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#4d8a4a';
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.quadraticCurveTo(x + w * 0.45, y + h * 0.3, x + w, y + h * 0.7);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd86b';
    ctx.beginPath();
    ctx.arc(x + w * 0.78, y + h * 0.28, Math.min(w, h) * 0.12, 0, TAU);
    ctx.fill();
  } else if (kind === 1) {
    // A portrait: a dark ground and a head and shoulders.
    ctx.fillStyle = '#2d2a3a';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#6a3b2a';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h, w * 0.32, h * 0.32, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#e2b48c';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h * 0.45, Math.min(w, h) * 0.17, 0, TAU);
    ctx.fill();
  } else {
    // Modern art: three bold blocks of colour.
    ctx.fillStyle = '#f4efe2';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#d6332e';
    ctx.fillRect(x + w * 0.08, y + h * 0.1, w * 0.45, h * 0.5);
    ctx.fillStyle = '#2b59c3';
    ctx.fillRect(x + w * 0.6, y + h * 0.45, w * 0.3, h * 0.45);
    ctx.fillStyle = '#f2c14a';
    ctx.fillRect(x + w * 0.1, y + h * 0.7, w * 0.4, h * 0.2);
  }
}

function paintColumn(ctx: CanvasRenderingContext2D, x: number, y: number): void {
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
function paintCase(ctx: CanvasRenderingContext2D, x: number, y: number, rng: () => number): void {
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

// ─── The vault ──────────────────────────────────────────────────────────────────────────────────────────────────

/** The inside of the vault: a steel floor with gold bars stacked at the back. Painted once into the static layer. */
export function paintVaultFloor(ctx: CanvasRenderingContext2D, g: Goal): void {
  ctx.beginPath();
  ctx.moveTo(g.leftPostX, g.lineY);
  ctx.lineTo(g.leftPostX + g.taper, g.backY);
  ctx.lineTo(g.rightPostX - g.taper, g.backY);
  ctx.lineTo(g.rightPostX, g.lineY);
  ctx.closePath();
  ctx.fillStyle = '#262b36';
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Diamond plate.
  ctx.fillStyle = rgba('#4a5263', 0.6);
  for (let y = g.backY + 6; y < g.lineY; y += 12) {
    for (let x = g.leftPostX + ((Math.round(y / 12) % 2) * 9); x < g.rightPostX; x += 18) ctx.fillRect(x, y, 7, 2.5);
  }
  ctx.restore();
  // The back wall of the vault, with gold bars stacked against it.
  const left = g.leftPostX + g.taper;
  const right = g.rightPostX - g.taper;
  ctx.fillStyle = '#3a4150';
  ctx.fillRect(left, g.backTopY, right - left, g.backY - g.backTopY);
  const bw = 22;
  const bh = 9;
  for (let row = 0; row < 3; row++) {
    const n = Math.floor((right - left - 20) / (bw + 3)) - row;
    const start = (left + right) / 2 - (n * (bw + 3)) / 2;
    for (let i = 0; i < n; i++) {
      const bx = start + i * (bw + 3) + (row % 2) * 6;
      const by = g.backY - 4 - (row + 1) * bh;
      ctx.fillStyle = GOLD_DARK;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = GOLD;
      ctx.fillRect(bx + 2, by + 1.5, bw - 4, bh - 4);
    }
  }
}

function rivets(ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number): void {
  ctx.fillStyle = STEEL_DARK;
  for (let y = y0 + 8; y < y1 - 4; y += 14) {
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, TAU);
    ctx.fill();
  }
}

/**
 * The vault's steel frame and its round door swung open, in place of posts, bar and net. `flash` (0 to 1) lights it
 * gold when the loot goes in.
 */
export function drawVault(ctx: CanvasRenderingContext2D, g: Goal, flash: number, time: number): void {
  const top = g.barY;
  const r = g.postR;
  const glow = clamp(flash, 0, 1);

  // Side walls of the vault, from the front pillars to the back.
  for (const side of [-1, 1]) {
    const px = side < 0 ? g.leftPostX : g.rightPostX;
    const bx = px - side * g.taper;
    ctx.fillStyle = '#4a5263';
    ctx.beginPath();
    ctx.moveTo(px, g.postY);
    ctx.lineTo(bx, g.backY);
    ctx.lineTo(bx, g.backTopY);
    ctx.lineTo(px, top);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // The open door, hinged on the right pillar and swung back against the wall: a thick steel disc seen edge-on.
  const dx = g.rightPostX + r + 16;
  const dy = (top + g.postY) / 2;
  const ry = (g.postY - top) * 0.62;
  ctx.fillStyle = rgba('#000000', 0.3);
  ctx.beginPath();
  ctx.ellipse(dx + 6, g.postY + 2, 18, 6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = STEEL_DARK;
  ctx.beginPath();
  ctx.ellipse(dx + 5, dy, 15, ry, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = STEEL;
  ctx.beginPath();
  ctx.ellipse(dx, dy, 15, ry, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // The wheel on the door, turning slowly as if just spun open.
  const turn = time * 0.6;
  ctx.strokeStyle = STEEL_DARK;
  ctx.lineWidth = 2.5;
  for (let k = 0; k < 3; k++) {
    const a = turn + (k * TAU) / 6;
    ctx.beginPath();
    ctx.moveTo(dx - Math.cos(a) * 7, dy - Math.sin(a) * ry * 0.45);
    ctx.lineTo(dx + Math.cos(a) * 7, dy + Math.sin(a) * ry * 0.45);
    ctx.stroke();
  }
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.ellipse(dx, dy, 3, 5, 0, 0, TAU);
  ctx.fill();

  // The two front pillars: thick riveted steel.
  for (const px of [g.leftPostX, g.rightPostX]) {
    ctx.fillStyle = INK;
    ctx.fillRect(px - r - 2, top - 2, r * 2 + 4, g.postY - top + 4);
    ctx.fillStyle = glow > 0 ? mix(STEEL, GOLD, glow) : STEEL;
    ctx.fillRect(px - r, top, r * 2, g.postY - top);
    ctx.fillStyle = rgba('#ffffff', 0.45);
    ctx.fillRect(px - r + 2, top, 3, g.postY - top);
    ctx.fillStyle = rgba(INK, 0.25);
    ctx.fillRect(px + r * 0.3, top, r * 0.7, g.postY - top);
    rivets(ctx, px, top, g.postY);
  }
  // The lintel, with a gold plate in its middle.
  ctx.fillStyle = INK;
  ctx.fillRect(g.leftPostX - r - 2, top - 14, g.rightPostX - g.leftPostX + 2 * r + 4, 18);
  ctx.fillStyle = glow > 0 ? mix(STEEL, GOLD, glow) : STEEL;
  ctx.fillRect(g.leftPostX - r, top - 12, g.rightPostX - g.leftPostX + 2 * r, 14);
  ctx.fillStyle = rgba('#ffffff', 0.4);
  ctx.fillRect(g.leftPostX - r, top - 12, g.rightPostX - g.leftPostX + 2 * r, 3);
  ctx.fillStyle = GOLD_DARK;
  ctx.fillRect(g.cx - 24, top - 10, 48, 10);
  ctx.fillStyle = GOLD;
  ctx.fillRect(g.cx - 22, top - 9, 44, 7);
  // A keyhole on the plate.
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(g.cx, top - 6.5, 2, 0, TAU);
  ctx.fill();

  if (glow > 0) {
    // The gold inside lights the doorway.
    const gr = ctx.createRadialGradient(g.cx, (g.lineY + g.backY) / 2, 5, g.cx, (g.lineY + g.backY) / 2, g.width * 0.8);
    gr.addColorStop(0, rgba('#fff1a8', 0.55 * glow));
    gr.addColorStop(1, rgba('#fff1a8', 0));
    ctx.fillStyle = gr;
    ctx.fillRect(g.leftPostX - 40, g.backTopY - 30, g.rightPostX - g.leftPostX + 80, g.lineY - g.backTopY + 60);
  }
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

// ─── The loot ───────────────────────────────────────────────────────────────────────────────────────────────────

/** The diamond, seen from above: a brilliant cut that turns slowly, with a glow and a twinkle. */
export function drawLoot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number): void {
  if (r <= 0) return;
  const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.3);
  glow.addColorStop(0, rgba('#9ff4ff', 0.45));
  glow.addColorStop(1, rgba('#9ff4ff', 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.3, 0, TAU);
  ctx.fill();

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
  ctx.fillStyle = '#6fd8f0';
  ctx.fill();
  // Facets between the table and the girdle, light on the upper left and deeper on the lower right.
  for (let i = 0; i < n; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % n];
    const c = inner[i];
    const mid = spin + ((i + 0.5) * TAU) / n;
    const light = 0.5 + 0.5 * Math.cos(mid + Math.PI * 0.75);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.closePath();
    ctx.fillStyle = light > 0.5 ? rgba('#e9fdff', 0.35 + 0.5 * (light - 0.5)) : rgba('#1d7fa8', 0.25 + 0.5 * (0.5 - light));
    ctx.fill();
  }
  poly(inner);
  ctx.fillStyle = '#c8f6ff';
  ctx.fill();
  ctx.strokeStyle = rgba('#2a8fb5', 0.7);
  ctx.lineWidth = 1;
  ctx.stroke();
  // The twinkle: a four-pointed star that flares now and then.
  const tw = Math.max(0, Math.sin(time * 3.1)) ** 6;
  if (tw > 0.05) {
    const sx = x - r * 0.35;
    const sy = y - r * 0.4;
    const s = r * (0.5 + 0.7 * tw);
    ctx.fillStyle = rgba('#ffffff', 0.9 * tw);
    ctx.beginPath();
    ctx.moveTo(sx, sy - s);
    ctx.lineTo(sx + s * 0.18, sy - s * 0.18);
    ctx.lineTo(sx + s, sy);
    ctx.lineTo(sx + s * 0.18, sy + s * 0.18);
    ctx.lineTo(sx, sy + s);
    ctx.lineTo(sx - s * 0.18, sy + s * 0.18);
    ctx.lineTo(sx - s, sy);
    ctx.lineTo(sx - s * 0.18, sy - s * 0.18);
    ctx.closePath();
    ctx.fill();
  }
}

/** The loot's trail is a cold cyan sparkle, not chalk. */
export const LOOT_TRAIL = '#8ff1ff';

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

/** A colour between two `#rrggbb` colours. */
function mix(a: string, b: string, k: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number): number => Math.round(((pa >> shift) & 255) * (1 - k) + ((pb >> shift) & 255) * k);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
