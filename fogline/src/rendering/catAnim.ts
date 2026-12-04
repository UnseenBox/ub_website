// The cats in motion: each runner coat gets a sheet of drawn frames for its actions (running,
// leaping out of a cage, sitting with a swishing tail, licking a paw, cheering, meowing, hiding,
// arching in fright). catPose gives each frame's pose (pure, tested); paintCatSheet draws them.
// Units: feet at (0,0), facing right, a sitting cat about 100 tall.

import type Phaser from 'phaser';
import { type CatLook, LOOKS, RUNNERS, head, paintCageBars } from './catDesign';
import { INK, inked } from './comic/ink';

export const ANIMS = {
  run: { frames: 8, fps: 14 },
  leap: { frames: 4, fps: 8 },
  sit: { frames: 8, fps: 6 },
  lick: { frames: 6, fps: 7 },
  cheer: { frames: 8, fps: 12 },
  meow: { frames: 4, fps: 7 },
  hide: { frames: 6, fps: 8 },
  scared: { frames: 4, fps: 10 },
} as const;

export type CatAnim = keyof typeof ANIMS;

export const CELL = { w: 160, h: 128 } as const;
export const SHEET_COLS = 8;
/** The runners' coats; Juniper has a sheet of her own ('j'). */
export const COAT_LETTERS = ['a', 'b', 'c', 'd'] as const;
export const SHEET_LETTERS = [...COAT_LETTERS, 'j'] as const;

export const animKey = (letter: string): string => `cat_anim_${letter}`;
export const frameName = (anim: CatAnim, i: number): string => `${anim}_${i}`;

export interface CatPose {
  body: 'side' | 'sit' | 'crouch';
  /** Off the ground (negative is up). */
  lift: number;
  /** Leg phase in radians. */
  stride: number;
  /** Body length factor. */
  stretch: number;
  /** Back arched up (fright). */
  arch: number;
  headX: number;
  headY: number;
  /** Tail swing, -1..1. */
  tail: number;
  /** A front paw raised, 0..1. */
  paw: number;
  eyes: 'open' | 'blink' | 'happy' | 'wide';
  mouth: boolean;
  /** Ears laid flat. */
  flat: boolean;
  shake: number;
}

const BASE: CatPose = {
  body: 'sit', lift: 0, stride: 0, stretch: 1, arch: 0, headX: 0, headY: 0, tail: 0, paw: 0, eyes: 'open', mouth: false, flat: false, shake: 0,
};

const TAU = Math.PI * 2;
const r2 = (v: number): number => Math.round(v * 100) / 100;

export function catPose(anim: CatAnim, i: number): CatPose {
  const n = ANIMS[anim].frames;
  const a = (i / n) * TAU;
  switch (anim) {
    case 'run':
      return { ...BASE, body: 'side', stride: r2(a), lift: r2(-4 * Math.abs(Math.sin(a))), tail: r2(Math.sin(a)), headY: r2(2 * Math.cos(a)) };
    case 'leap':
      return [
        { ...BASE, body: 'side' as const, stretch: 0.82, headY: 8, stride: 0.2, tail: -0.5 },
        { ...BASE, body: 'side' as const, stretch: 1.2, lift: -14, stride: r2(Math.PI / 2), tail: 0.6, headX: 4 },
        { ...BASE, body: 'side' as const, stretch: 1.12, lift: -26, stride: r2(Math.PI), tail: 1, eyes: 'happy' as const, mouth: true },
        { ...BASE, body: 'side' as const, stretch: 0.9, lift: -3, stride: r2(Math.PI * 1.5), headY: 4, tail: 0.2 },
      ][i % 4];
    case 'sit':
      return { ...BASE, tail: r2(Math.sin(a)), eyes: i === 5 ? 'blink' : 'open', headY: i % 4 === 1 ? -1 : 0 };
    case 'lick': {
      const paw = [0.35, 0.75, 1, 0.85, 1, 0.55][i % 6];
      return { ...BASE, paw, headX: r2(paw * 4), headY: r2(paw * 6), eyes: paw > 0.8 ? 'blink' : 'open', mouth: i === 2 || i === 4, tail: r2(Math.sin(a) * 0.4) };
    }
    case 'cheer': {
      const lift = [0, -8, -17, -22, -17, -8, 0, -3][i % 8];
      return { ...BASE, lift, paw: [0, 0.5, 1, 1, 1, 0.5, 0, 0][i % 8], eyes: 'happy', mouth: i >= 1 && i <= 5, tail: r2(Math.sin(a * 2)) };
    }
    case 'meow':
      return { ...BASE, headY: [0, -3, -4, -1][i % 4], mouth: i === 1 || i === 2, eyes: i === 2 ? 'happy' : 'open', tail: r2(Math.sin(a) * 0.6) };
    case 'hide':
      return { ...BASE, body: 'crouch', eyes: 'wide', flat: true, headY: [0, -2, -6, -7, -3, 0][i % 6], shake: i % 2 ? 1 : -1, tail: r2(Math.sin(a * 3) * 0.2) };
    case 'scared':
      return { ...BASE, body: 'side', arch: [9, 13, 16, 12][i % 4], flat: true, eyes: 'wide', mouth: i % 2 === 1, tail: 1, stride: r2(0.4 + (i % 2) * 0.2), shake: i % 2 ? 1.2 : -1.2 };
  }
}

/** The frame showing `t` seconds into an action. */
export function frameAt(anim: CatAnim, t: number): number {
  const { frames, fps } = ANIMS[anim];
  return Math.floor(Math.max(0, t) * fps + 1e-9) % frames;
}

/** Top-left of a frame's cell on its sheet. */
export function framePosition(anim: CatAnim, i: number): { x: number; y: number } {
  let n = 0;
  for (const key of Object.keys(ANIMS) as CatAnim[]) {
    if (key === anim) break;
    n += ANIMS[key].frames;
  }
  n += i;
  return { x: (n % SHEET_COLS) * CELL.w, y: Math.floor(n / SHEET_COLS) * CELL.h };
}

export function sheetSize(): { w: number; h: number } {
  const total = Object.values(ANIMS).reduce((s, a) => s + a.frames, 0);
  return { w: SHEET_COLS * CELL.w, h: Math.ceil(total / SHEET_COLS) * CELL.h };
}

function tail(g: CanvasRenderingContext2D, coat: string, pts: number[], wd: number): void {
  const path = (): void => {
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    g.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]);
  };
  g.lineCap = 'round';
  path();
  g.strokeStyle = INK;
  g.lineWidth = wd + 2.6;
  g.stroke();
  path();
  g.strokeStyle = coat;
  g.lineWidth = wd;
  g.stroke();
}

function stripes(g: CanvasRenderingContext2D, L: CatLook, at: [number, number][]): void {
  if (L.pattern !== 'tabby') return;
  g.strokeStyle = L.dark;
  g.lineWidth = 2.2;
  for (const [x, y] of at) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 4, y + 4, x - 1, y + 9);
    g.stroke();
  }
}

function patch(g: CanvasRenderingContext2D, L: CatLook, x: number, y: number, rx: number, ry: number): void {
  if (L.pattern !== 'calico') return;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0.3, 0, TAU);
  g.fillStyle = L.dark;
  g.fill();
}

/** Juniper's red collar and brass bell, under the chin. */
function collar(g: CanvasRenderingContext2D, L: CatLook, x: number, y: number, r: number): void {
  if (!L.gear?.includes('collar')) return;
  g.beginPath();
  g.ellipse(x, y, r, r * 0.3, 0, 0, Math.PI);
  g.strokeStyle = '#c0362a';
  g.lineWidth = 3.2;
  g.stroke();
  g.beginPath();
  g.arc(x + 1, y + r * 0.42, 2.6, 0, TAU);
  inked(g, '#e0b94a', 1);
}

function sideCat(g: CanvasRenderingContext2D, L: CatLook, p: CatPose): void {
  const s = Math.sin(p.stride), c = Math.cos(p.stride);
  const wd = p.flat ? 7 : 3.4;
  tail(g, L.coat, [-28 * p.stretch, -50 - p.arch * 0.5, -48, -60 - p.arch - p.tail * 8, -54 + p.tail * 4, -66 - p.arch, -62, -66 - p.arch - p.tail * 12], wd);
  const leg = (x: number, y: number, a: number): void => {
    const kx = x + Math.sin(a) * 13, ky = y + Math.cos(a) * 13;
    const fx = kx + Math.sin(a * 0.4 - 0.3) * 11, fy = ky + Math.cos(a * 0.4 - 0.3) * 11;
    for (const [col, w] of [[INK, 7], [L.coat, 4.4]] as [string, number][]) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(kx, ky);
      g.lineTo(fx, fy);
      g.strokeStyle = col;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.stroke();
    }
  };
  leg(-18 * p.stretch, -40, 0.9 * s - 0.2);
  leg(-11 * p.stretch, -38, -0.8 * s - 0.4);
  leg(15 * p.stretch, -40, 0.9 * c + 0.1);
  leg(22 * p.stretch, -38, -0.8 * c + 0.2);
  const k = p.stretch;
  const torso = (): void => {
    g.beginPath();
    g.moveTo(-30 * k, -46);
    g.bezierCurveTo(-28 * k, -64 - p.arch * 1.4, 18 * k, -64 - p.arch * 1.4, 30 * k, -50);
    g.bezierCurveTo(32 * k, -38, 14 * k, -34, 0, -35 - p.arch * 0.7);
    g.bezierCurveTo(-16 * k, -34, -32 * k, -34, -30 * k, -46);
    g.closePath();
  };
  torso();
  inked(g, L.coat, 1.8, [-64 - p.arch, -34]);
  g.beginPath();
  g.ellipse(14 * k, -41, 12, 5, 0, 0, TAU);
  g.fillStyle = L.pale;
  g.globalAlpha = 0.7;
  g.fill();
  g.globalAlpha = 1;
  stripes(g, L, [[-14 * k, -60 - p.arch], [-3 * k, -62 - p.arch], [9 * k, -60 - p.arch]]);
  patch(g, L, -12 * k, -50 - p.arch * 0.5, 9, 6);
  head(g, 36 * k + p.headX, -62 + p.headY, 14, L, [], p.flat, { eyes: p.eyes, mouth: p.mouth });
  collar(g, L, 32 * k + p.headX, -50 + p.headY, 9);
}

function sitCat(g: CanvasRenderingContext2D, L: CatLook, p: CatPose): void {
  tail(g, L.coat, [-20, -8, -46 - p.tail * 6, -8, -52 + p.tail * 12, -36, -38 + p.tail * 16, -56 - Math.abs(p.tail) * 6], 6);
  g.beginPath();
  g.moveTo(-24, -6);
  g.bezierCurveTo(-34, -30, -18, -56, 6, -58);
  g.bezierCurveTo(22, -58, 30, -46, 28, -32);
  g.bezierCurveTo(26, -18, 20, -8, 14, -2);
  g.lineTo(-21, -2);
  g.closePath();
  inked(g, L.coat, 1.8, [-58, 0]);
  g.beginPath();
  g.ellipse(18, -25, 9, 15, 0.25, 0, TAU);
  g.fillStyle = L.pale;
  g.globalAlpha = L.pattern === 'tuxedo' ? 1 : 0.7;
  g.fill();
  g.globalAlpha = 1;
  g.beginPath();
  g.ellipse(-8, -17, 16, 14, -0.2, 0, TAU);
  inked(g, L.coat, 1.5);
  stripes(g, L, [[-18, -34], [-10, -37], [-2, -36]]);
  patch(g, L, -4, -40, 9, 7);
  // Front paws; one comes up to lick or cheer.
  const frontPaw = (x: number, up: number): void => {
    if (up > 0.05) {
      for (const [col, w] of [[INK, 10], [L.coat, 7.4]] as [string, number][]) {
        g.beginPath();
        g.moveTo(x - 2, -18);
        g.quadraticCurveTo(x + 14, -22 - up * 14, x + 8 + up * 4, -14 - up * 36);
        g.strokeStyle = col;
        g.lineWidth = w;
        g.lineCap = 'round';
        g.stroke();
      }
      return;
    }
    g.beginPath();
    g.ellipse(x, -8, 6, 8, 0, 0, TAU);
    inked(g, L.coat, 1.3);
    g.beginPath();
    g.ellipse(x + 2, -2, 7, 3.4, 0, 0, TAU);
    g.fillStyle = L.pale;
    g.fill();
  };
  frontPaw(10, 0);
  head(g, 24 + p.headX, -70 + p.headY, 16, L, [], p.flat, { eyes: p.eyes, mouth: p.mouth });
  collar(g, L, 23 + p.headX, -55 + p.headY, 11);
  frontPaw(22, p.paw);
}

function crouchCat(g: CanvasRenderingContext2D, L: CatLook, p: CatPose): void {
  tail(g, L.coat, [-26, -8, -46, -4, -56, -10 - p.tail * 20, -62, -6], 4);
  g.beginPath();
  g.moveTo(-28, -3);
  g.bezierCurveTo(-36, -30, -6, -36, 14, -31);
  g.bezierCurveTo(30, -28, 36, -14, 30, -3);
  g.closePath();
  inked(g, L.coat, 1.6, [-36, 0]);
  stripes(g, L, [[-16, -30], [-4, -33], [8, -31]]);
  patch(g, L, -10, -20, 9, 6);
  for (const x of [16, 30]) {
    g.beginPath();
    g.ellipse(x, -3, 8, 4, 0, 0, TAU);
    inked(g, L.pale, 1.2);
  }
  head(g, 34 + p.headX, -26 + p.headY, 13, L, [], p.flat, { eyes: p.eyes, mouth: p.mouth });
  collar(g, L, 32 + p.headX, -14 + p.headY, 8);
}

/** Draws one pose at (0,0), feet on the ground. */
export function drawPose(g: CanvasRenderingContext2D, L: CatLook, p: CatPose): void {
  g.save();
  g.translate(p.shake, p.lift);
  if (p.body === 'side') sideCat(g, L, p);
  else if (p.body === 'sit') sitCat(g, L, p);
  else crouchCat(g, L, p);
  g.restore();
}

/** Every frame of coat `index` (0..3) on one sheet. */
export function paintCatSheet(g: CanvasRenderingContext2D, index: number): void {
  const L = index >= RUNNERS.length ? LOOKS.juniper : RUNNERS[index];
  for (const anim of Object.keys(ANIMS) as CatAnim[]) {
    for (let i = 0; i < ANIMS[anim].frames; i++) {
      const at = framePosition(anim, i);
      g.save();
      g.translate(at.x + CELL.w / 2 + 6, at.y + CELL.h - 6);
      g.scale(1.05, 1.05);
      drawPose(g, L, catPose(anim, i));
      g.restore();
    }
  }
}

/** Builds the four coats' sheets as textures with named frames (once, at boot). */
export function buildCatAnimSheets(textures: Phaser.Textures.TextureManager): void {
  // The cages' bars alone, so the live cats show behind them.
  for (const gold of [false, true]) {
    const key = gold ? 'cage_bars_gold' : 'cage_bars';
    if (textures.exists(key)) continue;
    const tex = textures.createCanvas(key, 256, 256);
    if (!tex) continue;
    paintCageBars(tex.getContext(), 256, 256, gold);
    tex.refresh();
  }
  const { w, h } = sheetSize();
  SHEET_LETTERS.forEach((letter, index) => {
    const key = animKey(letter);
    if (textures.exists(key)) return;
    const tex = textures.createCanvas(key, w, h);
    if (!tex) return;
    paintCatSheet(tex.getContext(), index);
    tex.refresh();
    for (const anim of Object.keys(ANIMS) as CatAnim[]) {
      for (let i = 0; i < ANIMS[anim].frames; i++) {
        const at = framePosition(anim, i);
        tex.add(frameName(anim, i), 0, at.x, at.y, CELL.w, CELL.h);
      }
    }
  });
}
