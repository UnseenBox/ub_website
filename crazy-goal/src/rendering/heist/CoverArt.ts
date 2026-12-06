import { TAU } from '../../core/math';
import type { Place } from '../../heist/places';
import type { LevelDefinition } from '../../levels/LevelDefinition';
import { paintCase } from '../HeistArt';
import { rgba } from '../Palette';
import { shade } from './GetawayArt';

/**
 * Where the crew hide. Every crewmate starts tucked in behind something the building has in it, on the side the
 * guards are (up the screen, toward the exit), so from where the guards stand he is out of sight. Drawing only.
 */

const INK = '#141826';

/** How far up the screen from a crewmate his cover stands. */
const GAP = 30;

export interface Cover {
  x: number;
  y: number;
  /** Which of the building's things it is. */
  kind: number;
}

/** One piece of cover behind each crewmate's starting spot. */
export function coversOf(def: LevelDefinition): Cover[] {
  const out: Cover[] = [];
  let i = 0;
  for (const m of def.mechanics) {
    if (m.type !== 'mate') continue;
    out.push({ x: m.x, y: m.y - GAP, kind: i++ });
  }
  return out;
}

export function drawCover(ctx: CanvasRenderingContext2D, c: Cover, place: Place): void {
  const k = c.kind % 3;
  if (place.kind === 'museum') {
    if (k === 0) statue(ctx, c.x, c.y, place);
    else if (k === 1) planter(ctx, c.x, c.y);
    else paintCase(ctx, c.x, c.y, () => 0.5);
  } else if (place.id === 'gold-reserve') {
    crates(ctx, c.x, c.y);
  } else if (k === 1) {
    planter(ctx, c.x, c.y);
  } else {
    cashCart(ctx, c.x, c.y);
  }
}

/** A box seen in the game's oblique view: its front face, then its top lifted up the screen. */
function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, d: number, lift: number, top: string, side: string): void {
  ctx.fillStyle = rgba('#000000', 0.28);
  ctx.fillRect(x - w / 2 + 6, y - d / 2 + 6, w, d);
  ctx.fillStyle = side;
  ctx.fillRect(x - w / 2, y - d / 2 - lift, w, d + lift);
  ctx.fillStyle = top;
  ctx.fillRect(x - w / 2, y - d / 2 - lift, w, d);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - w / 2, y - d / 2 - lift, w, d + lift);
}

/** A bust on a tall plinth. */
function statue(ctx: CanvasRenderingContext2D, x: number, y: number, place: Place): void {
  box(ctx, x, y, 34, 26, 30, place.wall.top, place.wall.side);
  const hy = y - 30 - 10;
  ctx.fillStyle = '#d8d2c6';
  ctx.beginPath();
  ctx.ellipse(x, hy + 4, 14, 8, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ece7dc';
  ctx.beginPath();
  ctx.arc(x, hy - 8, 9, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = rgba('#ffffff', 0.6);
  ctx.beginPath();
  ctx.arc(x - 3, hy - 11, 3, 0, TAU);
  ctx.fill();
}

/** A big potted palm. */
function planter(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  box(ctx, x, y, 30, 26, 18, '#5b3a24', '#3f2818');
  ctx.fillStyle = '#3a2618';
  ctx.fillRect(x - 11, y - 13 - 18 + 2, 22, 18);
  const leaves = 7;
  for (let i = 0; i < leaves; i++) {
    const a = (i * TAU) / leaves + 0.3;
    ctx.fillStyle = i % 2 === 0 ? '#2f7d4f' : '#3f9a5f';
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * 15, y - 30 + Math.sin(a) * 11, 15, 6, a, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(INK, 0.6);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

/** Two wooden crates, one on the other. */
function crates(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  box(ctx, x, y, 44, 30, 22, '#b07a45', '#7a4f31');
  box(ctx, x + 4, y - 4, 30, 22, 40, '#c48a50', '#8a5a36');
  ctx.strokeStyle = rgba('#5b3a24', 0.8);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 11, y - 15 - 40 + 2);
  ctx.lineTo(x + 19, y + 7 - 40 - 2);
  ctx.stroke();
}

/** A bank's trolley piled with bundles of notes. */
function cashCart(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  box(ctx, x, y, 44, 26, 20, '#9aa4b1', '#5d6878');
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const bx = x - 18 + i * 13;
      const by = y - 13 - 20 + 3 + j * 10;
      ctx.fillStyle = '#8fd17a';
      ctx.fillRect(bx, by, 11, 8);
      ctx.fillStyle = shade('#8fd17a', -0.3);
      ctx.fillRect(bx + 4, by, 2.5, 8);
    }
  }
}
