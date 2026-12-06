import { clamp01, hashString, seededRandom, TAU } from '../../core/math';
import type { Goal } from '../../goal/Goal';
import type { Place, PlaceId } from '../../heist/places';
import type { Level } from '../../levels/Level';
import type { ViewRect } from '../Camera';
import { paintCase, paintColumn } from '../HeistArt';
import { rgba } from '../Palette';
import { pitchPath } from '../PitchArt';
import { shade } from './GetawayArt';

/**
 * The room a job is played in, and what is round it. The floor is the building's own (marble, sandstone, a bank's
 * polished stone, a vault's steel plate); the rooms either side are seen dimly through the walls; above the room is
 * its exit door and, through it, the street where the getaway car waits. All of it is painted once, into the static
 * layer, except the door's frame and its sign, which are drawn every frame so things can pass behind them.
 */

const INK = '#141826';

interface Floor {
  /** The two tones of the tiles. */
  a: string;
  b: string;
  tile: number;
  /** Tiles set square, or turned 45 degrees. */
  pattern: 'square' | 'diamond' | 'plate';
  vein: string | null;
  grout: string;
  /** The runner up the middle to the door, and its edge. */
  runner: string;
  edge: string;
  /** The light of the lamps on the floor. */
  light: string;
}

const FLOORS: Readonly<Record<PlaceId, Floor>> = {
  'city-museum': { a: '#efe9de', b: '#d9d2c4', tile: 64, pattern: 'square', vein: '#8f8778', grout: '#a59c8a', runner: '#9e1b2c', edge: '#e8b931', light: '#fff3c8' },
  'royal-bank': { a: '#ece5d2', b: '#b7c2b1', tile: 56, pattern: 'diamond', vein: '#8d8a7d', grout: '#6c6a5e', runner: '#23357a', edge: '#e8b931', light: '#fff1d0' },
  'history-museum': { a: '#dcc28f', b: '#cdb07a', tile: 90, pattern: 'square', vein: '#9c8256', grout: '#a68d5f', runner: '#2f6b4f', edge: '#d9b45a', light: '#ffe6b0' },
  'gold-reserve': { a: '#6b7480', b: '#5d6570', tile: 48, pattern: 'plate', vein: null, grout: '#454c56', runner: '#2a2f38', edge: '#f2c14a', light: '#e8f4ff' },
};

// ─── The floor ──────────────────────────────────────────────────────────────────────────────────────────────────

/** The room's floor, inside its walls: tiles, a runner up the middle to the door, pools of lamplight. */
export function paintFloor(ctx: CanvasRenderingContext2D, level: Level, place: Place): void {
  const { arena, goal } = level.def;
  const f = FLOORS[place.id];
  const rng = seededRandom(hashString(level.def.id) ^ 0x3a8b1e);
  const x0 = arena.x - 60;
  const y0 = arena.y - 60;
  const x1 = arena.x + arena.w + 60;
  const y1 = arena.y + arena.h + 60;
  ctx.save();
  pitchPath(ctx, level);
  ctx.clip();
  tiles(ctx, f, x0, y0, x1, y1);
  if (f.vein) {
    // Veins in the stone: thin wisps that cross the tiles.
    ctx.strokeStyle = rgba(f.vein, 0.28);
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
  }
  if (place.id === 'history-museum') rosette(ctx, arena.x + arena.w / 2, arena.y + arena.h * 0.55, Math.min(arena.w, arena.h) * 0.22);
  if (place.id === 'gold-reserve') hazardEdges(ctx, arena);

  // The runner from the near end of the room to the door.
  const cw = Math.min(goal.width * 0.9, 150);
  ctx.fillStyle = f.runner;
  ctx.fillRect(goal.x - cw / 2, goal.lineY, cw, y1 - goal.lineY);
  ctx.fillStyle = rgba('#000000', 0.18);
  for (let y = goal.lineY + 18; y < y1; y += 36) ctx.fillRect(goal.x - cw / 2 + 10, y, cw - 20, 3);
  ctx.fillStyle = f.edge;
  ctx.fillRect(goal.x - cw / 2, goal.lineY, 5, y1 - goal.lineY);
  ctx.fillRect(goal.x + cw / 2 - 5, goal.lineY, 5, y1 - goal.lineY);

  // Lamps down each side throw warm pools; the corners sink into the dark.
  for (let i = 0; i < 4; i++) {
    for (const side of [0.22, 0.78]) {
      const lx = arena.x + arena.w * side;
      const ly = arena.y + arena.h * (0.15 + i * 0.25);
      const g = ctx.createRadialGradient(lx, ly, 10, lx, ly, 190);
      g.addColorStop(0, rgba(f.light, 0.3));
      g.addColorStop(1, rgba(f.light, 0));
      ctx.fillStyle = g;
      ctx.fillRect(lx - 190, ly - 190, 380, 380);
    }
  }
  const cx = arena.x + arena.w / 2;
  const cy = arena.y + arena.h / 2;
  const vignette = ctx.createRadialGradient(cx, cy, Math.min(arena.w, arena.h) * 0.35, cx, cy, Math.hypot(arena.w, arena.h) * 0.62);
  vignette.addColorStop(0, rgba('#1a1420', 0));
  vignette.addColorStop(1, rgba('#1a1420', 0.34));
  ctx.fillStyle = vignette;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

  // Where the loot is lifted from: a brass plate set in the floor.
  const spot = level.def.ballStart;
  ctx.fillStyle = rgba('#9c7414', 0.7);
  ctx.beginPath();
  ctx.arc(spot.x, spot.y, 16, 0, TAU);
  ctx.fill();
  ctx.fillStyle = rgba('#e8b931', 0.8);
  ctx.beginPath();
  ctx.arc(spot.x, spot.y, 11, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function tiles(ctx: CanvasRenderingContext2D, f: Floor, x0: number, y0: number, x1: number, y1: number): void {
  const t = f.tile;
  if (f.pattern === 'diamond') {
    // A chequer turned on its point, as in an old banking hall.
    ctx.fillStyle = f.a;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = f.b;
    for (let y = y0, j = 0; y < y1 + t; y += t / 2, j++) {
      for (let x = x0 + (j % 2) * (t / 2); x < x1 + t; x += t) {
        ctx.beginPath();
        ctx.moveTo(x, y - t / 4);
        ctx.lineTo(x + t / 4, y);
        ctx.lineTo(x, y + t / 4);
        ctx.lineTo(x - t / 4, y);
        ctx.closePath();
        ctx.fill();
      }
    }
    return;
  }
  for (let y = y0, j = 0; y < y1; y += t, j++) {
    for (let x = x0, i = 0; x < x1; x += t, i++) {
      ctx.fillStyle = (i + j) % 2 === 0 ? f.a : f.b;
      ctx.fillRect(x, y, t, t);
    }
  }
  if (f.pattern === 'plate') {
    // Steel tread plate: little raised bars, alternately turned.
    ctx.fillStyle = rgba('#9aa4b1', 0.45);
    for (let y = y0 + 6, j = 0; y < y1; y += 12, j++) {
      for (let x = x0 + (j % 2) * 9; x < x1; x += 18) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((j + Math.round(x / 18)) % 2 === 0 ? 0.6 : -0.6);
        ctx.fillRect(-4, -1.2, 8, 2.4);
        ctx.restore();
      }
    }
  }
  ctx.strokeStyle = rgba(f.grout, 0.4);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = x0; x < x1; x += t) {
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y1);
  }
  for (let y = y0; y < y1; y += t) {
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
  }
  ctx.stroke();
}

/** An old mosaic compass in the stone. */
function rosette(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.strokeStyle = rgba('#7a5a2e', 0.55);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.8, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    const long = i % 2 === 0 ? 0.78 : 0.5;
    ctx.fillStyle = rgba(i % 2 === 0 ? '#a0522d' : '#2f6b4f', 0.45);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * long, y + Math.sin(a) * r * long);
    ctx.lineTo(x + Math.cos(a + 0.25) * r * 0.16, y + Math.sin(a + 0.25) * r * 0.16);
    ctx.lineTo(x + Math.cos(a - 0.25) * r * 0.16, y + Math.sin(a - 0.25) * r * 0.16);
    ctx.closePath();
    ctx.fill();
  }
}

/** Yellow and black stripes along a vault's walls. */
function hazardEdges(ctx: CanvasRenderingContext2D, arena: { x: number; y: number; w: number; h: number }): void {
  const band = 16;
  ctx.save();
  ctx.beginPath();
  ctx.rect(arena.x, arena.y, arena.w, arena.h);
  ctx.rect(arena.x + band, arena.y + band, arena.w - band * 2, arena.h - band * 2);
  ctx.clip('evenodd');
  ctx.fillStyle = '#f2c14a';
  ctx.fillRect(arena.x, arena.y, arena.w, arena.h);
  ctx.fillStyle = INK;
  for (let k = -arena.h; k < arena.w + arena.h; k += 28) {
    ctx.beginPath();
    ctx.moveTo(arena.x + k, arena.y);
    ctx.lineTo(arena.x + k + 14, arena.y);
    ctx.lineTo(arena.x + k + 14 - arena.h, arena.y + arena.h);
    ctx.lineTo(arena.x + k - arena.h, arena.y + arena.h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ─── Round the room ─────────────────────────────────────────────────────────────────────────────────────────────

/** Everything outside the room's walls: the street above, the dim rooms either side, the hall below. */
export function paintSurrounds(ctx: CanvasRenderingContext2D, view: ViewRect, level: Level, place: Place): void {
  const { arena, goal } = level.def;
  const g = level.goal;
  const f = FLOORS[place.id];
  const rng = seededRandom(hashString(level.def.id) ^ 0x6d05e0);

  // The next rooms: the same floor, in the dark.
  ctx.save();
  ctx.beginPath();
  ctx.rect(view.x, g.backY, view.w, view.y + view.h - g.backY);
  ctx.clip();
  tiles(ctx, f, Math.floor(view.x / f.tile) * f.tile, Math.floor(g.backY / f.tile) * f.tile, view.x + view.w, view.y + view.h);
  for (const side of [-1, 1]) {
    const cx = side < 0 ? arena.x - 60 : arena.x + arena.w + 60;
    const fx = side < 0 ? arena.x - 210 : arena.x + arena.w + 210;
    for (let y = arena.y + 70, i = 0; y < arena.y + arena.h; y += 160, i++) neighbour(ctx, place, cx, y, i, rng);
    for (let y = arena.y + 150, i = 1; y < arena.y + arena.h; y += 230, i++) neighbour(ctx, place, fx, y, i, rng);
  }
  ctx.fillStyle = rgba('#070912', 0.5);
  ctx.fillRect(view.x, g.backY, view.w, view.y + view.h - g.backY);
  ctx.restore();

  // The building's front wall: thick stone the door is cut through.
  ctx.fillStyle = place.wall.top;
  ctx.fillRect(view.x, g.backY, view.w, arena.y - g.backY);
  ctx.fillStyle = shade(place.wall.top, -0.12);
  for (let x = Math.floor(view.x / 48) * 48; x < view.x + view.w; x += 48) ctx.fillRect(x, g.backY, 2, arena.y - g.backY);
  ctx.fillStyle = place.wall.rail;
  ctx.fillRect(view.x, g.backY, view.w, 4);
  ctx.fillStyle = place.wall.side;
  ctx.fillRect(view.x, g.backY - 10, view.w, 10);

  street(ctx, view, goal.x, g.backY - 10, rng);
}

/** One thing standing in a neighbouring room. */
function neighbour(ctx: CanvasRenderingContext2D, place: Place, x: number, y: number, i: number, rng: () => number): void {
  if (place.kind === 'museum') {
    if (i % 2 === 0) paintColumn(ctx, x, y);
    else paintCase(ctx, x, y, rng);
  } else if (place.id === 'gold-reserve') {
    goldStack(ctx, x, y);
  } else if (i % 2 === 0) {
    paintColumn(ctx, x, y);
  } else {
    bankDesk(ctx, x, y);
  }
}

/** A banker's desk from above: wood, a green lamp, a ledger. */
function bankDesk(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = rgba('#000000', 0.3);
  ctx.fillRect(x - 34, y - 16, 72, 40);
  ctx.fillStyle = '#5b3a24';
  ctx.fillRect(x - 38, y - 22, 76, 40);
  ctx.fillStyle = '#7a4f31';
  ctx.fillRect(x - 35, y - 19, 70, 34);
  ctx.fillStyle = '#2f7d4f';
  ctx.beginPath();
  ctx.ellipse(x + 20, y - 8, 11, 6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#efe6cf';
  ctx.fillRect(x - 24, y - 10, 26, 18);
  ctx.strokeStyle = rgba('#5b3a24', 0.6);
  ctx.lineWidth = 1;
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    ctx.moveTo(x - 21, y - 6 + k * 4);
    ctx.lineTo(x - 1, y - 6 + k * 4);
    ctx.stroke();
  }
}

/** Gold bars stacked on a pallet. */
function goldStack(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = rgba('#000000', 0.3);
  ctx.fillRect(x - 30, y - 18, 68, 46);
  ctx.fillStyle = '#7a5a2e';
  ctx.fillRect(x - 34, y - 24, 68, 46);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 3 - (row === 2 ? 1 : 0); i++) {
      const bx = x - 30 + i * 21 + (row === 2 ? 10 : 0);
      const by = y - 20 + row * 13;
      ctx.fillStyle = '#a8761a';
      ctx.fillRect(bx, by, 19, 11);
      ctx.fillStyle = '#f2c14a';
      ctx.fillRect(bx + 2, by + 2, 15, 6);
    }
  }
}

/** The street outside the exit: pavement, kerb, the road with its line, lamps, and shopfronts across the way. */
function street(ctx: CanvasRenderingContext2D, view: ViewRect, doorX: number, wallY: number, rng: () => number): void {
  const kerb = wallY - 36;
  const top = view.y;
  // The pavement, in square slabs.
  ctx.fillStyle = '#7f8590';
  ctx.fillRect(view.x, kerb, view.w, wallY - kerb);
  ctx.strokeStyle = rgba('#5d626c', 0.8);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = Math.floor(view.x / 36) * 36; x < view.x + view.w; x += 36) {
    ctx.moveTo(x, kerb);
    ctx.lineTo(x, wallY);
  }
  ctx.moveTo(view.x, kerb + (wallY - kerb) / 2);
  ctx.lineTo(view.x + view.w, kerb + (wallY - kerb) / 2);
  ctx.stroke();
  // The kerb stone.
  ctx.fillStyle = '#c5c9d1';
  ctx.fillRect(view.x, kerb - 5, view.w, 5);
  if (kerb - 5 <= top) return;

  // The road, at night.
  const roadTop = Math.max(top, kerb - 5 - 250);
  ctx.fillStyle = '#2b2f3a';
  ctx.fillRect(view.x, roadTop, view.w, kerb - 5 - roadTop);
  ctx.fillStyle = rgba('#3a3f4c', 0.6);
  for (let i = 0; i < 60; i++) ctx.fillRect(view.x + rng() * view.w, roadTop + rng() * (kerb - 5 - roadTop), 3, 2);
  // The middle line.
  const mid = kerb - 5 - 125;
  if (mid > top) {
    ctx.fillStyle = rgba('#f4efe2', 0.75);
    for (let x = Math.floor(view.x / 70) * 70; x < view.x + view.w; x += 70) ctx.fillRect(x, mid - 3, 38, 6);
  }
  // Across the road: the far pavement and the fronts of the shops, their windows lit.
  const far = kerb - 5 - 250;
  if (far > top) {
    ctx.fillStyle = '#c5c9d1';
    ctx.fillRect(view.x, far - 5, view.w, 5);
    ctx.fillStyle = '#6f7580';
    ctx.fillRect(view.x, far - 45, view.w, 40);
    ctx.fillStyle = '#3a2f3f';
    ctx.fillRect(view.x, top, view.w, far - 45 - top);
    const colours = ['#d6332e', '#2f7d4f', '#2b59c3', '#f2b81f'];
    for (let x = Math.floor(view.x / 150) * 150, i = 0; x < view.x + view.w; x += 150, i++) {
      ctx.fillStyle = rgba('#ffe7a0', 0.85);
      ctx.fillRect(x + 20, far - 70, 80, 22);
      ctx.fillStyle = colours[Math.abs(Math.round(x / 150)) % colours.length];
      for (let k = 0; k < 5; k++) ctx.fillRect(x + 18 + k * 17, far - 50, 9, 6);
    }
  }
  // Street lamps on the near pavement, either side of the door, each with its pool of light.
  for (const s of [-1, 1]) {
    for (let k = 1; k <= 3; k++) {
      const lx = doorX + s * (230 + (k - 1) * 380);
      const ly = kerb + 8;
      const pool = ctx.createRadialGradient(lx, ly - 30, 6, lx, ly - 30, 150);
      pool.addColorStop(0, rgba('#ffe7a0', 0.32));
      pool.addColorStop(1, rgba('#ffe7a0', 0));
      ctx.fillStyle = pool;
      ctx.fillRect(lx - 150, ly - 180, 300, 300);
      ctx.fillStyle = rgba('#000000', 0.35);
      ctx.beginPath();
      ctx.ellipse(lx + 5, ly + 4, 9, 4, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2a2d36';
      ctx.fillRect(lx - 3, ly - 22, 6, 24);
      ctx.fillStyle = '#fff3c8';
      ctx.beginPath();
      ctx.arc(lx, ly - 24, 6, 0, TAU);
      ctx.fill();
    }
  }
}

// ─── The exit ───────────────────────────────────────────────────────────────────────────────────────────────────

/** The floor of the doorway through the wall, with a mat, and the two doors swung open onto the pavement. */
export function paintDoorway(ctx: CanvasRenderingContext2D, g: Goal, place: Place): void {
  const f = FLOORS[place.id];
  ctx.beginPath();
  ctx.moveTo(g.leftPostX, g.lineY);
  ctx.lineTo(g.leftPostX + g.taper, g.backY);
  ctx.lineTo(g.rightPostX - g.taper, g.backY);
  ctx.lineTo(g.rightPostX, g.lineY);
  ctx.closePath();
  ctx.fillStyle = f.b;
  ctx.fill();
  // A doormat.
  const mw = g.width * 0.6;
  ctx.fillStyle = '#7a3b2e';
  ctx.fillRect(g.cx - mw / 2, g.backY + 14, mw, g.lineY - g.backY - 24);
  ctx.strokeStyle = rgba('#7a6352', 0.8);
  ctx.lineWidth = 2;
  ctx.strokeRect(g.cx - mw / 2 + 4, g.backY + 18, mw - 8, g.lineY - g.backY - 32);
  // The doors, open outwards onto the pavement.
  const leaf = (g.width - 2 * g.taper) / 2;
  for (const s of [-1, 1]) {
    const hx = s < 0 ? g.leftPostX + g.taper : g.rightPostX - g.taper;
    const a = s < 0 ? -Math.PI * 0.62 : -Math.PI * 0.38;
    const ex = hx + Math.cos(a) * leaf * 0.72;
    const ey = g.backY + Math.sin(a) * leaf * 0.72;
    // A wooden door seen from above: its top edge, thick, with a strip of glass.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 12;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(hx, g.backY);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.strokeStyle = '#7a4f31';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = rgba('#bfe8ff', 0.7);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lerpN(hx, ex, 0.25), lerpN(g.backY, ey, 0.25));
    ctx.lineTo(lerpN(hx, ex, 0.8), lerpN(g.backY, ey, 0.8));
    ctx.stroke();
    ctx.fillStyle = place.wall.rail;
    ctx.beginPath();
    ctx.arc((hx + ex) / 2 + s * 2, (g.backY + ey) / 2, 2.2, 0, TAU);
    ctx.fill();
  }
}

/**
 * The door frame and the exit sign over it, in place of goal posts, bar and net. `flash` (0 to 1) lights the sign
 * up when the loot goes through.
 */
export function drawExitDoor(ctx: CanvasRenderingContext2D, g: Goal, place: Place, flash: number, time: number): void {
  const top = g.barY;
  const r = g.postR + 4;
  const wall = place.wall;
  // The jambs: the wall's own stone either side of the opening.
  for (const s of [-1, 1]) {
    const px = s < 0 ? g.leftPostX : g.rightPostX;
    const bx = px - s * g.taper;
    ctx.fillStyle = shade(wall.side, -0.15);
    ctx.beginPath();
    ctx.moveTo(px, g.postY);
    ctx.lineTo(bx, g.backY);
    ctx.lineTo(bx, g.backTopY);
    ctx.lineTo(px, top);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillRect(px - r - 2, top - 2, r * 2 + 4, g.postY - top + 4);
    ctx.fillStyle = wall.side;
    ctx.fillRect(px - r, top, r * 2, g.postY - top);
    ctx.fillStyle = wall.top;
    ctx.fillRect(px - r, top, r * 2, 8);
    ctx.fillStyle = rgba('#ffffff', 0.3);
    ctx.fillRect(px - r + 2, top + 8, 3, g.postY - top - 8);
  }
  // The lintel.
  ctx.fillStyle = INK;
  ctx.fillRect(g.leftPostX - r - 2, top - 14, g.rightPostX - g.leftPostX + 2 * r + 4, 18);
  ctx.fillStyle = wall.top;
  ctx.fillRect(g.leftPostX - r, top - 12, g.rightPostX - g.leftPostX + 2 * r, 14);
  ctx.fillStyle = wall.rail;
  ctx.fillRect(g.leftPostX - r, top - 3, g.rightPostX - g.leftPostX + 2 * r, 3);

  // The exit sign: green, lit, a running man and an arrow, no words.
  const lit = clamp01(flash);
  const pulse = 0.85 + 0.15 * Math.sin(time * 3);
  const sw = 56;
  const sh = 24;
  const sx = g.cx - sw / 2;
  const sy = top - 34;
  const glow = ctx.createRadialGradient(g.cx, sy + sh / 2, 4, g.cx, sy + sh / 2, 70 + 50 * lit);
  glow.addColorStop(0, rgba(place.sign, 0.35 * pulse + 0.4 * lit));
  glow.addColorStop(1, rgba(place.sign, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(g.cx - 130, sy - 100, 260, 200);
  ctx.fillStyle = INK;
  ctx.fillRect(sx - 2, sy - 2, sw + 4, sh + 4);
  ctx.fillStyle = lit > 0 ? shade(place.sign, 0.5 * lit) : place.sign;
  ctx.fillRect(sx, sy, sw, sh);
  runningMan(ctx, sx + 16, sy + sh / 2, '#ffffff');
  // The arrow, pointing out through the door.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(sx + sw - 20, sy + 8);
  ctx.lineTo(sx + sw - 8, sy + sh / 2);
  ctx.lineTo(sx + sw - 20, sy + sh - 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(sx + sw - 30, sy + sh / 2 - 2, 12, 4);
}

const lerpN = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The little running man of an exit sign. */
function runningMan(ctx: CanvasRenderingContext2D, x: number, y: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x + 3, y - 7, 2.6, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  // Body, legs mid-stride, arms swinging.
  ctx.moveTo(x + 2, y - 3);
  ctx.lineTo(x - 1, y + 3);
  ctx.lineTo(x - 6, y + 8);
  ctx.moveTo(x - 1, y + 3);
  ctx.lineTo(x + 4, y + 6);
  ctx.lineTo(x + 5, y + 10);
  ctx.moveTo(x - 5, y - 1);
  ctx.lineTo(x + 1, y - 2);
  ctx.lineTo(x + 7, y + 1);
  ctx.stroke();
}

