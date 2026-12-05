import { hashString, seededRandom } from '../core/math';
import type { Venue } from '../../data/career';
import type { LevelDefinition } from '../levels/LevelDefinition';
import type { Level } from '../levels/Level';
import type { ViewRect } from './Camera';
import { paintStands } from './StadiumArt';

/**
 * THE DREAM's venues: what lies round the pitch. The street has pavement, plaster houses and trees; the dirt ground has
 * rough grass, a fence, a shed and blocks of flats. The stadium venues keep the stands. Drawing only: no physics.
 */

/** The venue a level is played at. A level without one is a stadium match. */
export const venueOf = (def: LevelDefinition): Venue => def.venue ?? 'stadium';

export type Surface = 'asphalt' | 'dirt' | 'grass' | 'marble';

/** What the playing ground is made of, from its venue. */
export const surfaceOf = (venue: Venue): Surface => (venue === 'street' ? 'asphalt' : venue === 'dirt' ? 'dirt' : venue === 'museum' ? 'marble' : 'grass');

/** How far out from the boards the surroundings are drawn. */
const BAND = 70;
const PLASTER = ['#e8d8c0', '#d9c2a3', '#cfd6dd', '#e3c9b0', '#d7cfc1'];
const SHIRTS = ['#2b59c3', '#c8102e', '#f2c14a', '#7b2cbf', '#00b8c4', '#f25c05'];

/** Everything outside the boards: the street, the dirt ground's surroundings, or today's stands. */
export function paintSurround(ctx: CanvasRenderingContext2D, view: ViewRect, level: Level, k: number): void {
  const venue = venueOf(level.def);
  if (venue === 'street') paintStreet(ctx, view, level);
  else if (venue === 'dirt') paintDirt(ctx, view, level);
  else paintStands(ctx, view, level, k);
}

/** The regions round the arena, each one a strip of the view outside the band: above, below, left and right. */
function regions(view: ViewRect, level: Level): [number, number, number, number][] {
  const { arena } = level.def;
  const top = arena.y - BAND;
  const bottom = arena.y + arena.h + BAND;
  const left = arena.x - BAND;
  const right = arena.x + arena.w + BAND;
  const viewRight = view.x + view.w;
  const viewBottom = view.y + view.h;
  return [
    [view.x, view.y, viewRight - view.x, top - view.y],
    [view.x, bottom, viewRight - view.x, viewBottom - bottom],
    [view.x, top, left - view.x, bottom - top],
    [right, top, viewRight - right, bottom - top],
  ];
}

function paintStreet(ctx: CanvasRenderingContext2D, view: ViewRect, level: Level): void {
  const rng = seededRandom(hashString(level.def.id) ^ 0x57ee7);
  const { arena } = level.def;
  // The pavement and the kerb round the pitch.
  ctx.fillStyle = '#9aa0a8';
  ctx.fillRect(view.x, view.y, view.w, view.h);
  ctx.fillStyle = '#7d838c';
  ctx.fillRect(arena.x - BAND, arena.y - BAND, arena.w + 2 * BAND, 6);
  ctx.fillRect(arena.x - BAND, arena.y + arena.h + BAND - 6, arena.w + 2 * BAND, 6);
  // Houses in a row along each side, with a water tank, a dish and a window grid.
  for (const [x, y, w, h] of regions(view, level)) {
    if (w <= 0 || h <= 0) continue;
    let cursor = x;
    while (cursor < x + w) {
      const hw = 150 + rng() * 90;
      const hh = Math.min(h, 120 + rng() * 40);
      const hx = cursor;
      const hy = y + (h - hh) / 2;
      ctx.fillStyle = PLASTER[Math.floor(rng() * PLASTER.length)];
      ctx.fillRect(hx, hy, Math.min(hw, x + w - hx), hh);
      ctx.fillStyle = '#7a6a58';
      ctx.fillRect(hx, hy, Math.min(hw, x + w - hx), 10);
      ctx.fillStyle = '#2d3a4a';
      for (let wx = hx + 18; wx < hx + hw - 18; wx += 40) for (let wy = hy + 24; wy < hy + hh - 24; wy += 44) ctx.fillRect(wx, wy, 14, 18);
      ctx.fillStyle = '#9fb3c8';
      ctx.beginPath();
      ctx.arc(hx + hw * 0.8, hy + 22, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4f4f4';
      ctx.beginPath();
      ctx.arc(hx + hw * 0.25, hy + 22, 5, 0, Math.PI * 2);
      ctx.fill();
      cursor += hw + 12 + rng() * 40;
    }
  }
  // Trees in planters along the kerb.
  for (let i = 0; i < 10; i++) {
    const tx = view.x + rng() * view.w;
    const ty = arena.y - BAND + 12 + rng() * (2 * BAND + arena.h - 24);
    if (tx > arena.x - BAND && tx < arena.x + arena.w + BAND && ty > arena.y - BAND && ty < arena.y + arena.h + BAND) continue;
    ctx.fillStyle = '#5c4a3a';
    ctx.fillRect(tx - 10, ty + 6, 20, 10);
    ctx.fillStyle = '#2f6b35';
    ctx.beginPath();
    ctx.arc(tx, ty - 2, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f8a46';
    ctx.beginPath();
    ctx.arc(tx - 5, ty - 7, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // A parked car by the pavement, in a colour of its own.
  ctx.fillStyle = SHIRTS[Math.floor(rng() * SHIRTS.length)];
  ctx.fillRect(arena.x + arena.w + BAND + 20, arena.y + 40, 70, 36);
  ctx.fillStyle = '#9fc4e8';
  ctx.fillRect(arena.x + arena.w + BAND + 30, arena.y + 46, 50, 12);
}

function paintDirt(ctx: CanvasRenderingContext2D, view: ViewRect, level: Level): void {
  const rng = seededRandom(hashString(level.def.id) ^ 0xd127);
  const { arena } = level.def;
  // Rough grass, with a fence round the ground.
  ctx.fillStyle = '#5f7f34';
  ctx.fillRect(view.x, view.y, view.w, view.h);
  ctx.strokeStyle = '#c9b48a';
  ctx.lineWidth = 4;
  ctx.strokeRect(arena.x - BAND + 12, arena.y - BAND + 12, arena.w + 2 * BAND - 24, arena.h + 2 * BAND - 24);
  ctx.fillStyle = '#b5a07a';
  for (let i = 0; i < 40; i++) {
    const x = view.x + rng() * view.w;
    const y = view.y + rng() * view.h;
    ctx.fillRect(x, y, 6, 3);
  }
  // Apartment blocks along the far edges, with rows of windows.
  for (const [x, y, w, h] of regions(view, level)) {
    if (w <= 0 || h <= 0 || rng() < 0.4) continue;
    const bw = Math.min(w, 220);
    const bh = Math.min(h, 110);
    ctx.fillStyle = '#c9b8a6';
    ctx.fillRect(x + (w - bw) / 2, y + (h - bh) / 2, bw, bh);
    ctx.fillStyle = '#5a4c40';
    for (let wx = x + (w - bw) / 2 + 14; wx < x + (w + bw) / 2 - 14; wx += 30) for (let wy = y + (h - bh) / 2 + 14; wy < y + (h + bh) / 2 - 14; wy += 30) ctx.fillRect(wx, wy, 10, 12);
  }
  // A shed, and a bench by the boards.
  ctx.fillStyle = '#8c949c';
  ctx.fillRect(view.x + 60, view.y + 60, 90, 60);
  ctx.fillStyle = '#6e4520';
  ctx.fillRect(arena.x - 40, arena.y + arena.h + 16, 70, 10);
}
