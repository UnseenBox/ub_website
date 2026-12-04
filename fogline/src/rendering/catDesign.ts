// The cats, drawn in code: one design per cat, so they read as cats in play. Each is painted under
// its catArt key (CatPlaceholders runs it for every cat, cage and soldier picture). Scenes, the
// Snatcher and the vehicles keep their stand-ins. Units: a sitting cat is about 100 units tall,
// feet on (0,0), facing right; a head is drawn around a centre with radius r.

import type { CatArt } from '../data/catArt';
import { INK, PAL, halftone, inked } from './comic/ink';

export type Pattern = 'solid' | 'tabby' | 'calico' | 'tuxedo' | 'persian' | 'points';

export interface CatLook {
  coat: string;
  /** The lighter fur: chest, muzzle, belly. */
  pale: string;
  /** The darker fur: stripes, shadow. */
  dark: string;
  eyes: string;
  /** The other eye, when the two differ. */
  eyeRight?: string;
  pattern: Pattern;
  gear?: string[];
}

const EAR_IN = '#d9908a';
const NOSE = '#d88a86';
const BRASS = '#c9a24a';

/** The soldiers and Juniper, by id. */
export const LOOKS: Record<string, CatLook> = {
  juniper: { coat: '#1b1b1d', pale: '#f4f0e8', dark: '#0c0c0e', eyes: '#f0cf4a', pattern: 'tuxedo', gear: ['collar'] },
  dot: { coat: '#f1ece2', pale: '#e8a04a', dark: '#1d1b19', eyes: '#c9e05a', pattern: 'calico', gear: ['goggles', 'belt', 'spanner'] },
  mara: { coat: '#f2f1ec', pale: '#ffffff', dark: '#9a9a94', eyes: '#5fb3e6', eyeRight: '#6fd39a', pattern: 'solid', gear: ['hood', 'rifle'] },
  brick: { coat: '#e3862f', pale: '#f3c58a', dark: '#9a4f17', eyes: '#f0cf4a', pattern: 'tabby', gear: ['belt-gun'] },
  kestrel: { coat: '#7d8792', pale: '#c4cbd3', dark: '#4a525b', eyes: '#f0cf4a', pattern: 'solid', gear: ['helmet', 'scarf'] },
  rook: { coat: '#202022', pale: '#3a3a3e', dark: '#0b0b0c', eyes: '#f0cf4a', pattern: 'solid', gear: ['eyepatch', 'bandolier'] },
  vesna: { coat: '#b9b6b0', pale: '#e9e6df', dark: '#7b7872', eyes: '#f0a24a', pattern: 'persian', gear: ['pearls', 'mortar'] },
  hale: { coat: '#d0782e', pale: '#c9c3b8', dark: '#8a4a18', eyes: '#f0cf4a', pattern: 'tabby', gear: ['beret', 'torn-ear'] },
  varga: { coat: '#efe3cf', pale: '#ffffff', dark: '#4a3528', eyes: '#5fb3e6', pattern: 'points', gear: ['spectacles'] },
  diesel: { coat: '#8a5a33', pale: '#c79b67', dark: '#3d2716', eyes: '#f0cf4a', pattern: 'tabby', gear: ['cap', 'toothpick', 'scar'] },
};

/** The runners, a to d: ginger, grey tabby, black, white with brown patches. */
export const RUNNERS: CatLook[] = [
  { coat: '#d17a2e', pale: '#f0b77a', dark: '#8a4a18', eyes: '#f0cf4a', pattern: 'tabby' },
  { coat: '#8b8d8a', pale: '#c9cbc6', dark: '#4e504d', eyes: '#f0cf4a', pattern: 'tabby' },
  { coat: '#1d1d1f', pale: '#3a3a3e', dark: '#0b0b0c', eyes: '#f0cf4a', pattern: 'solid' },
  { coat: '#efe9dd', pale: '#ffffff', dark: '#8a5a33', eyes: '#f0cf4a', pattern: 'calico' },
];

type Design =
  | { kind: 'runner'; index: number }
  | { kind: 'hide' }
  | { kind: 'icon' }
  | { kind: 'cage'; state: 'closed' | 'open' | 'gold' | 'carried' }
  | { kind: 'soldier'; id: string }
  | { kind: 'portrait'; id: string };

/** What a key is drawn as, or null when it is not a designed cat picture. */
export function designFor(key: string): Design | null {
  const run = /^cat_run_([a-d])$/.exec(key);
  if (run) return { kind: 'runner', index: 'abcd'.indexOf(run[1]) };
  if (key === 'cat_hide') return { kind: 'hide' };
  if (key === 'icon_cat') return { kind: 'icon' };
  const cage = /^cage_(closed|open|gold|carried)$/.exec(key);
  if (cage) return { kind: 'cage', state: cage[1] as 'closed' | 'open' | 'gold' | 'carried' };
  const soldier = /^soldier_(\w+)$/.exec(key);
  if (soldier && LOOKS[soldier[1]]) return { kind: 'soldier', id: soldier[1] };
  const portrait = /^portrait_(\w+)$/.exec(key);
  if (portrait && LOOKS[portrait[1]]) return { kind: 'portrait', id: portrait[1] };
  return null;
}

/** A cage's bars and lock with nobody drawn inside: live cats are drawn behind it in battle. */
export function paintCageBars(g: CanvasRenderingContext2D, w: number, h: number, gold: boolean): void {
  g.clearRect(0, 0, w, h);
  cage(g, w, h, gold ? 'gold' : 'closed', true);
}

/** Paints the designed picture for `a` into `g`. Returns false when the key has no design. */
export function paintCatDesign(g: CanvasRenderingContext2D, a: CatArt): boolean {
  const d = designFor(a.key);
  if (!d) return false;
  const { w, h } = a;
  g.clearRect(0, 0, w, h);
  switch (d.kind) {
    case 'runner':
      g.save();
      g.translate(w * 0.5, h - 3);
      g.scale(w / 128, w / 128);
      runningCat(g, RUNNERS[d.index], d.index * (Math.PI / 2), false);
      g.restore();
      return true;
    case 'hide':
      g.save();
      g.translate(w * 0.5, h - 3);
      g.scale(w / 128, w / 128);
      runningCat(g, RUNNERS[1], 0, true);
      g.restore();
      return true;
    case 'icon':
      head(g, w / 2, h / 2, w * 0.36, { coat: '#efe8d8', pale: '#ffffff', dark: '#b9b1a0', eyes: '#2b2b2b', pattern: 'solid' });
      return true;
    case 'cage':
      cage(g, w, h, d.state);
      return true;
    case 'soldier':
      g.save();
      g.translate(w * 0.5, h - 4);
      g.scale(w / 118, w / 118);
      sittingCat(g, LOOKS[d.id], d.id);
      g.restore();
      return true;
    case 'portrait':
      portrait(g, w, h, LOOKS[d.id], d.id);
      return true;
  }
}

// ---------- shared pieces ----------

function outlined(g: CanvasRenderingContext2D, fill: string, lw = 1.4): void {
  inked(g, fill, lw);
}

/** A head facing the viewer, with ears, eyes, nose, and whatever its gear sits on. */
/** A face's expression: eyes open, shut in a blink, shut happily, or wide; mouth open for a meow. */
export interface Face {
  eyes?: 'open' | 'blink' | 'happy' | 'wide';
  mouth?: boolean;
}

export function head(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, L: CatLook, gear: string[] = [], flat = false, face: Face = {}): void {
  // Hood and helmet go behind the ears and the face.
  if (gear.includes('hood')) {
    g.beginPath();
    g.ellipse(cx, cy - r * 0.2, r * 1.22, r * 1.12, 0, 0, Math.PI * 2);
    outlined(g, '#6f7378', 1.6);
  }
  // Ears.
  for (const s of [-1, 1]) {
    const tipX = cx + s * r * (flat ? 1.0 : 0.92), tipY = cy - r * (flat ? 0.55 : 1.22);
    g.beginPath();
    g.moveTo(cx + s * r * 0.45, cy - r * 0.55);
    g.lineTo(tipX, tipY);
    g.lineTo(cx + s * r * 1.0, cy + r * 0.05);
    g.closePath();
    outlined(g, L.pattern === 'points' ? L.dark : L.coat);
    g.beginPath();
    g.moveTo(cx + s * r * 0.56, cy - r * 0.5);
    g.lineTo(cx + s * (tipX - cx) * 0.6, tipY + r * 0.25);
    g.lineTo(cx + s * r * 0.9, cy - r * 0.02);
    g.closePath();
    g.fillStyle = EAR_IN;
    g.fill();
  }
  // Head.
  g.beginPath();
  g.ellipse(cx, cy, r, r * 0.9, 0, 0, Math.PI * 2);
  inked(g, L.coat, 1.4, [cy - r, cy + r]);
  // Fur colour by pattern.
  g.save();
  g.beginPath();
  g.ellipse(cx, cy, r, r * 0.9, 0, 0, Math.PI * 2);
  g.clip();
  if (L.pattern === 'tuxedo' || L.pattern === 'calico') {
    g.beginPath();
    g.ellipse(cx, cy + r * 0.38, r * 0.62, r * 0.45, 0, 0, Math.PI * 2);
    g.fillStyle = L.pale;
    g.fill();
  } else {
    g.beginPath();
    g.ellipse(cx, cy + r * 0.4, r * 0.5, r * 0.36, 0, 0, Math.PI * 2);
    g.fillStyle = L.pale;
    g.globalAlpha = 0.7;
    g.fill();
    g.globalAlpha = 1;
  }
  if (L.pattern === 'points') {
    // Siamese: a dark mask over the eyes and muzzle.
    g.beginPath();
    g.ellipse(cx, cy + r * 0.15, r * 0.6, r * 0.52, 0, 0, Math.PI * 2);
    g.fillStyle = L.dark;
    g.globalAlpha = 0.85;
    g.fill();
    g.globalAlpha = 1;
  }
  if (L.pattern === 'tabby') {
    g.strokeStyle = L.dark;
    g.lineWidth = r * 0.13;
    for (const k of [-0.32, 0, 0.32]) {
      g.beginPath();
      g.moveTo(cx + k * r, cy - r * 0.95);
      g.lineTo(cx + k * r * 0.9, cy - r * 0.45);
      g.stroke();
    }
  }
  if (L.pattern === 'calico') {
    g.beginPath();
    g.ellipse(cx - r * 0.55, cy - r * 0.3, r * 0.4, r * 0.32, 0.3, 0, Math.PI * 2);
    g.fillStyle = '#1d1b19';
    g.fill();
  }
  g.restore();
  // Eyes: lit, with slit pupils.
  const big = face.eyes === 'wide' ? 1.25 : 1;
  for (const s of [-1, 1]) {
    const ex = cx + s * r * 0.42, ey = cy - r * 0.08;
    if (face.eyes === 'blink' || face.eyes === 'happy') {
      // Shut: a curve, bent up when happy.
      g.strokeStyle = INK;
      g.lineWidth = r * 0.09;
      g.beginPath();
      g.moveTo(ex - r * 0.2, ey);
      g.quadraticCurveTo(ex, ey + (face.eyes === 'happy' ? -r * 0.2 : r * 0.08), ex + r * 0.2, ey);
      g.stroke();
      continue;
    }
    g.beginPath();
    g.ellipse(ex, ey, r * 0.22 * big, r * 0.2 * big, 0, 0, Math.PI * 2);
    g.fillStyle = s > 0 && L.eyeRight ? L.eyeRight : L.eyes;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = r * 0.06;
    g.stroke();
    g.beginPath();
    g.ellipse(ex, ey, r * 0.06, r * 0.17, 0, 0, Math.PI * 2);
    g.fillStyle = INK;
    g.fill();
    g.beginPath();
    g.arc(ex + r * 0.07, ey - r * 0.07, r * 0.035, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
  }
  // Nose and mouth.
  g.beginPath();
  g.moveTo(cx - r * 0.09, cy + r * 0.18);
  g.lineTo(cx + r * 0.09, cy + r * 0.18);
  g.lineTo(cx, cy + r * 0.29);
  g.closePath();
  g.fillStyle = NOSE;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = r * 0.05;
  g.beginPath();
  g.moveTo(cx, cy + r * 0.29);
  g.quadraticCurveTo(cx - r * 0.12, cy + r * 0.4, cx - r * 0.22, cy + r * 0.34);
  g.moveTo(cx, cy + r * 0.29);
  g.quadraticCurveTo(cx + r * 0.12, cy + r * 0.4, cx + r * 0.22, cy + r * 0.34);
  g.stroke();
  if (face.mouth) {
    g.beginPath();
    g.ellipse(cx, cy + r * 0.46, r * 0.15, r * 0.13, 0, 0, Math.PI * 2);
    inked(g, '#7a2626', r * 0.05);
  }
  // Whiskers.
  g.lineWidth = r * 0.03;
  for (const s of [-1, 1]) {
    for (const dy of [0.2, 0.3, 0.4]) {
      g.beginPath();
      g.moveTo(cx + s * r * 0.5, cy + r * dy);
      g.lineTo(cx + s * r * 1.35, cy + r * (dy - 0.05));
      g.stroke();
    }
  }
  // Fluffy cheeks for the Persian.
  if (L.pattern === 'persian') {
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(cx + s * r * 0.98, cy + r * 0.35, r * 0.26, 0, Math.PI * 2);
      g.fillStyle = L.coat;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 1.2;
      g.stroke();
    }
  }
  gearOnHead(g, cx, cy, r, gear);
}

function gearOnHead(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, gear: string[]): void {
  if (gear.includes('torn-ear')) {
    // A nick out of the left ear.
    g.strokeStyle = INK;
    g.lineWidth = r * 0.06;
    g.beginPath();
    g.moveTo(cx - r * 0.86, cy - r * 1.0);
    g.lineTo(cx - r * 0.7, cy - r * 0.86);
    g.lineTo(cx - r * 0.82, cy - r * 0.72);
    g.stroke();
  }
  if (gear.includes('beret')) {
    g.beginPath();
    g.ellipse(cx - r * 0.12, cy - r * 0.78, r * 0.86, r * 0.3, -0.22, 0, Math.PI * 2);
    outlined(g, '#3d5a3a', r * 0.06);
    g.beginPath();
    g.arc(cx + r * 0.18, cy - r * 0.98, r * 0.07, 0, Math.PI * 2);
    outlined(g, '#3d5a3a', r * 0.04);
  }
  if (gear.includes('spectacles')) {
    g.strokeStyle = INK;
    g.lineWidth = r * 0.06;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(cx + s * r * 0.42, cy - r * 0.08, r * 0.27, 0, Math.PI * 2);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(cx - r * 0.15, cy - r * 0.1);
    g.lineTo(cx + r * 0.15, cy - r * 0.1);
    g.stroke();
  }
  if (gear.includes('goggles')) {
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(cx + s * r * 0.45, cy - r * 0.5, r * 0.3, 0, Math.PI * 2);
      g.fillStyle = '#7fb6d9';
      g.fill();
      g.strokeStyle = BRASS;
      g.lineWidth = r * 0.12;
      g.stroke();
    }
    g.strokeStyle = BRASS;
    g.lineWidth = r * 0.08;
    g.beginPath();
    g.moveTo(cx - r * 0.15, cy - r * 0.5);
    g.lineTo(cx + r * 0.15, cy - r * 0.5);
    g.stroke();
  }
  if (gear.includes('helmet')) {
    g.beginPath();
    g.arc(cx, cy - r * 0.1, r * 1.1, Math.PI, 0);
    g.closePath();
    outlined(g, '#3c4650', 1.5);
    g.strokeStyle = BRASS;
    g.lineWidth = r * 0.07;
    g.beginPath();
    g.moveTo(cx - r * 1.08, cy - r * 0.1);
    g.lineTo(cx + r * 1.08, cy - r * 0.1);
    g.stroke();
  }
  if (gear.includes('eyepatch')) {
    g.beginPath();
    g.ellipse(cx + r * 0.42, cy - r * 0.08, r * 0.3, r * 0.26, 0, 0, Math.PI * 2);
    outlined(g, INK, 1.2);
    g.strokeStyle = INK;
    g.lineWidth = r * 0.07;
    g.beginPath();
    g.moveTo(cx + r * 0.1, cy - r * 0.35);
    g.lineTo(cx - r * 0.95, cy - r * 0.55);
    g.stroke();
  }
  if (gear.includes('scar')) {
    g.strokeStyle = '#7a3b3b';
    g.lineWidth = r * 0.07;
    g.beginPath();
    g.moveTo(cx - r * 0.62, cy - r * 0.3);
    g.lineTo(cx - r * 0.3, cy + r * 0.12);
    g.stroke();
  }
  if (gear.includes('cap')) {
    g.beginPath();
    g.arc(cx, cy - r * 0.35, r * 0.98, Math.PI, 0);
    g.closePath();
    outlined(g, '#2c3d52', 1.5);
    g.beginPath();
    g.ellipse(cx + r * 0.25, cy - r * 0.4, r * 0.9, r * 0.2, 0.1, 0, Math.PI * 2);
    outlined(g, '#243243', 1.4);
  }
  if (gear.includes('toothpick')) {
    g.strokeStyle = '#e8d9b5';
    g.lineWidth = r * 0.05;
    g.beginPath();
    g.moveTo(cx + r * 0.22, cy + r * 0.34);
    g.lineTo(cx + r * 0.5, cy + r * 0.26);
    g.stroke();
  }
  if (gear.includes('scarf')) {
    g.beginPath();
    g.ellipse(cx, cy + r * 0.95, r * 0.98, r * 0.26, 0, 0, Math.PI * 2);
    outlined(g, '#b8322a', 1.4);
    g.beginPath();
    g.moveTo(cx + r * 0.3, cy + r * 1.1);
    g.lineTo(cx + r * 0.7, cy + r * 1.9);
    g.lineTo(cx + r * 0.95, cy + r * 1.8);
    g.lineTo(cx + r * 0.5, cy + r * 1.05);
    g.closePath();
    outlined(g, '#b8322a', 1.2);
  }
  if (gear.includes('pearls')) {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.15 + (0.7 * i) / 8);
      g.beginPath();
      g.arc(cx + Math.cos(a) * r * 0.95, cy + r * 1.05 + Math.sin(a) * r * 0.22, r * 0.07, 0, Math.PI * 2);
      g.fillStyle = '#f7f3ea';
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 0.8;
      g.stroke();
    }
  }
}

// ---------- the sitting cat (soldiers and Juniper) ----------

function sittingCat(g: CanvasRenderingContext2D, L: CatLook, id: string): void {
  const gear = L.gear ?? [];
  const bulk = id === 'brick' ? 1.22 : 1;
  // Tail.
  g.beginPath();
  g.moveTo(-22, -8);
  g.bezierCurveTo(-46, -12, -50, -44, -40, -66);
  g.strokeStyle = INK;
  g.lineWidth = 9;
  g.stroke();
  g.strokeStyle = L.coat;
  g.lineWidth = 6;
  g.stroke();
  // Body, widened for Meatball.
  g.save();
  g.translate(0, -30);
  g.scale(bulk, 1);
  g.translate(0, 30);
  g.beginPath();
  g.moveTo(-26, -6);
  g.bezierCurveTo(-36, -32, -18, -60, 8, -60);
  g.bezierCurveTo(24, -60, 32, -48, 30, -34);
  g.bezierCurveTo(28, -18, 22, -8, 14, -2);
  g.lineTo(-22, -2);
  g.bezierCurveTo(-25, -4, -26, -5, -26, -6);
  g.closePath();
  inked(g, L.coat, 1.6, [-62, 0]);
  // Chest and belly in the pale fur.
  g.beginPath();
  g.ellipse(20, -26, 9, 16, 0.25, 0, Math.PI * 2);
  g.fillStyle = L.pale;
  g.globalAlpha = L.pattern === 'tuxedo' ? 1 : 0.6;
  g.fill();
  g.globalAlpha = 1;
  // Haunch.
  g.beginPath();
  g.ellipse(-8, -18, 17, 15, -0.2, 0, Math.PI * 2);
  outlined(g, L.coat, 1.4);
  if (L.pattern === 'tabby') {
    g.strokeStyle = L.dark;
    g.lineWidth = 2.2;
    for (const k of [0, 1, 2]) {
      g.beginPath();
      g.moveTo(-18 + k * 6, -36 + k * 2);
      g.quadraticCurveTo(-12 + k * 6, -30, -18 + k * 6, -26);
      g.stroke();
    }
  }
  if (L.pattern === 'calico') {
    g.beginPath();
    g.ellipse(-4, -40, 9, 7, 0.2, 0, Math.PI * 2);
    g.fillStyle = '#1d1b19';
    g.fill();
    g.beginPath();
    g.ellipse(-16, -24, 6, 5, 0, 0, Math.PI * 2);
    g.fillStyle = L.pale;
    g.fill();
  }
  // Front legs with paws.
  for (const x of [12, 22]) {
    g.beginPath();
    g.ellipse(x, -8, 6, 8, 0, 0, Math.PI * 2);
    outlined(g, L.coat, 1.3);
    g.beginPath();
    g.ellipse(x + 2, -2, 7, 3.4, 0, 0, Math.PI * 2);
    g.fillStyle = L.pale;
    g.fill();
  }
  g.restore();
  // Gear on the body.
  if (gear.includes('belt')) {
    g.strokeStyle = '#6b4a28';
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(-14, -24);
    g.lineTo(20, -18);
    g.stroke();
    g.fillStyle = '#4a3420';
    g.fillRect(4, -24, 6, 6);
  }
  if (gear.includes('bandolier')) {
    g.strokeStyle = '#2a2a2e';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(8, -58);
    g.lineTo(-14, -18);
    g.stroke();
    g.fillStyle = '#6e6a4a';
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.arc(4 - i * 3.2, -52 + i * 8, 2.4, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (gear.includes('belt-gun')) {
    g.fillStyle = '#3a3d40';
    g.fillRect(8, -44, 24, 9);
    g.strokeStyle = INK;
    g.lineWidth = 1;
    g.strokeRect(8, -44, 24, 9);
    g.fillStyle = '#e8c04a';
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(32 + i * 3, -36 + i * 1.6, 1.8, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (gear.includes('collar')) {
    g.strokeStyle = '#b8322a';
    g.lineWidth = 3.4;
    g.beginPath();
    g.ellipse(24, -53, 9, 3.6, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(25, -48, 2.4, 0, Math.PI * 2);
    g.fillStyle = BRASS;
    g.fill();
  }
  if (gear.includes('spanner')) {
    g.fillStyle = '#9aa2aa';
    g.fillRect(26, -6, 12, 3);
    g.beginPath();
    g.arc(39, -4.5, 3.4, 0, Math.PI * 2);
    g.strokeStyle = INK;
    g.lineWidth = 1;
    g.stroke();
  }
  if (gear.includes('rifle')) {
    g.strokeStyle = '#2b2a27';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-8, -30);
    g.lineTo(58, -68);
    g.stroke();
    g.beginPath();
    g.arc(30, -54, 3.2, 0, Math.PI * 2);
    g.strokeStyle = '#6a7079';
    g.lineWidth = 1.6;
    g.stroke();
  }
  if (gear.includes('mortar')) {
    g.save();
    g.translate(-22, -4);
    g.rotate(-0.42);
    g.fillStyle = '#4a4f55';
    g.fillRect(-4, -36, 8, 40);
    g.strokeStyle = INK;
    g.lineWidth = 1;
    g.strokeRect(-4, -36, 8, 40);
    g.restore();
  }
  // Head last, so the ears and gear sit in front of the body.
  head(g, 26, -72, 15, L, gear, id === 'diesel');
}

// ---------- the running and hiding cats (side view) ----------

function runningCat(g: CanvasRenderingContext2D, L: CatLook, phase: number, hiding: boolean): void {
  if (hiding) {
    // Crouched flat, ears down, eyes wide.
    g.beginPath();
    g.moveTo(-26, -4);
    g.bezierCurveTo(-34, -28, -6, -34, 14, -30);
    g.bezierCurveTo(30, -28, 36, -14, 30, -4);
    g.closePath();
    inked(g, L.coat, 1.4, [-34, 0]);
    head(g, 34, -24, 11, L, [], true);
    return;
  }
  const s = Math.sin(phase), c = Math.cos(phase);
  // Tail streaming back.
  g.beginPath();
  g.moveTo(-28, -52);
  g.bezierCurveTo(-48, -58, -58, -50, -66, -60 + 4 * s);
  g.strokeStyle = INK;
  g.lineWidth = 5.4;
  g.stroke();
  g.strokeStyle = L.coat;
  g.lineWidth = 3.2;
  g.stroke();
  // Legs: each a jointed pair, a phase apart.
  const leg = (x: number, y: number, a: number): void => {
    const kx = x + Math.sin(a) * 13, ky = y + Math.cos(a) * 13;
    const fx = kx + Math.sin(a * 0.4 - 0.3) * 10, fy = ky + Math.cos(a * 0.4 - 0.3) * 10;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(kx, ky);
    g.lineTo(fx, fy);
    g.strokeStyle = INK;
    g.lineWidth = 6.6;
    g.lineCap = 'round';
    g.stroke();
    g.strokeStyle = L.coat;
    g.lineWidth = 4.2;
    g.stroke();
  };
  leg(-18, -40, 0.9 * s - 0.2);
  leg(-12, -38, -0.8 * s - 0.4);
  leg(16, -40, 0.9 * c + 0.1);
  leg(22, -38, -0.8 * c + 0.2);
  // Torso.
  g.save();
  g.translate(0, -48);
  g.rotate(-0.1);
  g.beginPath();
  g.ellipse(0, 0, 30, 13, 0, 0, Math.PI * 2);
  inked(g, L.coat, 1.6, [-14, 14]);
  g.beginPath();
  g.ellipse(6, 6, 16, 6, 0, 0, Math.PI * 2);
  g.fillStyle = L.pale;
  g.globalAlpha = L.pattern === 'tuxedo' ? 1 : 0.55;
  g.fill();
  g.globalAlpha = 1;
  if (L.pattern === 'tabby') {
    g.strokeStyle = L.dark;
    g.lineWidth = 2;
    for (const x of [-14, -4, 6]) {
      g.beginPath();
      g.moveTo(x, -11);
      g.lineTo(x - 3, -4);
      g.stroke();
    }
  }
  if (L.pattern === 'calico') {
    g.beginPath();
    g.ellipse(-10, -2, 8, 6, 0.2, 0, Math.PI * 2);
    g.fillStyle = L.dark;
    g.fill();
  }
  g.restore();
  // Head, forward.
  head(g, 36, -60, 12, L, [], false);
}

// ---------- cages ----------

function cage(g: CanvasRenderingContext2D, w: number, h: number, state: 'closed' | 'open' | 'gold' | 'carried', empty = false): void {
  const gold = state === 'gold';
  const bar = gold ? '#d9b24c' : '#6d5238';
  const hi = gold ? '#fff0b0' : '#a58561';
  const x0 = w * 0.16, x1 = w * 0.86, y0 = h * 0.22, y1 = h * 0.97;
  if (state === 'open') {
    // Straw on the ground, the frame empty, the door swung out on its hinge, the broken lock lying there.
    g.fillStyle = '#7a6434';
    g.fillRect(w * 0.1, h * 0.93, w * 0.8, h * 0.05);
    cageFrame(g, x0, x1, y0, y1, bar, hi);
    g.save();
    g.translate(x0, y0);
    g.rotate(-0.55);
    g.strokeStyle = INK;
    g.lineWidth = 7;
    g.strokeRect(-3, 0, 6, (y1 - y0) * 0.92);
    g.lineWidth = 5;
    g.strokeStyle = bar;
    g.strokeRect(-3, 0, 6, (y1 - y0) * 0.92);
    g.restore();
    g.fillStyle = '#c9a440';
    g.fillRect(w * 0.12, h * 0.9, w * 0.07, h * 0.04);
    return;
  }
  // Cats inside: their faces at the bars.
  if (state !== 'carried' && !empty) {
    for (const [x, L] of [[w * 0.36, LOOKS.dot], [w * 0.66, RUNNERS[1]]] as [number, CatLook][]) {
      g.save();
      g.translate(x - w * 0.12, h * 0.02);
      head(g, w * 0.12, h * 0.44, w * 0.075, L, [], false);
      g.restore();
    }
  }
  cageFrame(g, x0, x1, y0, y1, bar, hi);
  // Padlock.
  const px = w * 0.5, py = y0 + (y1 - y0) * 0.5;
  g.beginPath();
  g.arc(px, py - 9, 7, Math.PI, 0);
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = gold ? '#ffd45a' : '#b8912f';
  g.fillRect(px - 10, py - 4, 20, 16);
  g.strokeStyle = INK;
  g.lineWidth = 1.4;
  g.strokeRect(px - 10, py - 4, 20, 16);
  g.fillStyle = INK;
  g.beginPath();
  g.arc(px, py + 3, 2, 0, Math.PI * 2);
  g.fill();
  if (state === 'carried') {
    // Chains to the carrier's back.
    g.strokeStyle = '#8f8f88';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x0 + 6, y0);
    g.lineTo(w * 0.5, h * 0.02);
    g.lineTo(x1 - 6, y0);
    g.stroke();
  }
}

/** The cage frame: bars with highlights, two bands, rivets. */
function cageFrame(g: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number, bar: string, hi: string): void {
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 8;
  g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  g.strokeStyle = bar;
  g.lineWidth = 6;
  g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  for (let i = 1; i < 7; i++) {
    const x = x0 + ((x1 - x0) * i) / 7;
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x, y1);
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.stroke();
    g.strokeStyle = bar;
    g.lineWidth = 3;
    g.stroke();
    g.strokeStyle = hi;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x - 1, y0 + 2);
    g.lineTo(x - 1, y1 - 2);
    g.stroke();
  }
  for (const y of [y0 + (y1 - y0) * 0.42, y0 + (y1 - y0) * 0.78]) {
    g.strokeStyle = bar;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x1, y);
    g.stroke();
  }
  g.fillStyle = '#2b2118';
  for (const x of [x0 + 4, x1 - 4]) for (const y of [y0 + 4, y1 - 4]) {
    g.beginPath();
    g.arc(x, y, 2.4, 0, Math.PI * 2);
    g.fill();
  }
}

// ---------- portraits: head and shoulders on a dark ground ----------

function portrait(g: CanvasRenderingContext2D, w: number, h: number, L: CatLook, id: string): void {
  const grad = g.createRadialGradient(w / 2, h * 0.38, 20, w / 2, h / 2, w * 0.75);
  grad.addColorStop(0, '#3a4038');
  grad.addColorStop(1, '#0c0d0b');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  halftone(g, 0, 0, w, h, 0.12);
  const gear = L.gear ?? [];
  // Shoulders.
  g.beginPath();
  g.ellipse(w / 2, h * 1.02, w * 0.46, h * 0.36, 0, 0, Math.PI * 2);
  inked(g, L.coat, 2, [h * 0.66, h]);
  if (gear.includes('bandolier')) {
    g.strokeStyle = '#2a2a2e';
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(w * 0.7, h * 0.7);
    g.lineTo(w * 0.36, h * 1.0);
    g.stroke();
  }
  if (gear.includes('collar')) {
    g.strokeStyle = '#b8322a';
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(w / 2, h * 0.8, w * 0.2, h * 0.04, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(w / 2, h * 0.84, 4.5, 0, Math.PI * 2);
    g.fillStyle = BRASS;
    g.fill();
  }
  // The head, big.
  head(g, w / 2, h * 0.45, w * 0.27, L, gear, id === 'diesel');
  if (gear.includes('rifle')) {
    g.strokeStyle = '#2b2a27';
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(w * 0.16, h * 0.96);
    g.lineTo(w * 0.94, h * 0.62);
    g.stroke();
  }
}

// ---------- scene pictures (the cutscene frames): a dusk bunker with Juniper in it ----------

/** Juniper on the sandbags in a dusk scene, or her head close up when the frame is a close-up. */
export function paintSceneCat(g: CanvasRenderingContext2D, w: number, h: number, closeUp: boolean): void {
  const grad = g.createRadialGradient(w / 2, h * 0.5, 40, w / 2, h / 2, w * 0.7);
  grad.addColorStop(0, '#2c3430');
  grad.addColorStop(1, '#070908');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // Fog bands.
  g.fillStyle = 'rgba(150,170,160,0.12)';
  for (let i = 0; i < 6; i++) g.fillRect(0, h * 0.55 + i * 26, w, 14);
  if (closeUp) {
    head(g, w * 0.5, h * 0.46, h * 0.24, LOOKS.juniper, []);
  } else {
    // Sandbags along the bottom, and Juniper sitting on them.
    g.fillStyle = '#5d5846';
    g.strokeStyle = INK;
    g.lineWidth = 2;
    for (let i = 0; i < 11; i++) {
      g.beginPath();
      g.ellipse(w * (0.02 + i * 0.09), h * 0.94, w * 0.06, h * 0.05, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.save();
    g.translate(w * 0.5, h * 0.9);
    g.scale(h * 0.0052, h * 0.0052);
    sittingCat(g, LOOKS.juniper, 'juniper');
    g.restore();
  }
}

// ---------- the opening, scene by scene (comic panels; captions in storyBeats.ts) ----------

function nightSky(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#13262a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#1f3a3d';
  g.fillRect(0, h * 0.45, w, h);
}

function rain(g: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  g.strokeStyle = 'rgba(159,195,192,0.35)';
  g.lineWidth = 2;
  let s = seed;
  const rnd = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 140; i++) {
    const x = rnd() * w, y = rnd() * h;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - 10, y + 30);
    g.stroke();
  }
}

function sandbagRow(g: CanvasRenderingContext2D, w: number, y: number, bw: number, bh: number): void {
  for (let x = -bw / 2; x < w + bw; x += bw - 8) {
    g.beginPath();
    g.ellipse(x, y, bw / 2, bh / 2, 0, 0, Math.PI * 2);
    inked(g, '#b39a6a', 3, [y - bh / 2, y + bh / 2]);
  }
}

function sittingAt(g: CanvasRenderingContext2D, L: CatLook, id: string, x: number, y: number, k: number): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  sittingCat(g, L, id);
  g.restore();
}

const SCENES: Record<string, (g: CanvasRenderingContext2D, w: number, h: number) => void> = {
  // Rain at the bunker; Juniper purring on the sandbags, the radio glowing beside her.
  intro_1: (g, w, h) => {
    nightSky(g, w, h);
    sandbagRow(g, w, h * 0.86, 170, 70);
    sittingAt(g, LOOKS.juniper, 'juniper', w * 0.42, h * 0.8, h * 0.0042);
    g.beginPath();
    g.rect(w * 0.6, h * 0.66, 120, 80);
    inked(g, '#3d5a3a', 3, [h * 0.66, h * 0.66 + 80]);
    g.beginPath();
    g.arc(w * 0.6 + 38, h * 0.66 + 40, 20, 0, Math.PI * 2);
    inked(g, PAL.lamp, 3);
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(w * 0.6 + 100, h * 0.66);
    g.lineTo(w * 0.6 + 130, h * 0.48);
    g.stroke();
    rain(g, w, h, 11);
  },
  // Close on Juniper: fur up, eyes wide, the bell still.
  intro_2: (g, w, h) => {
    nightSky(g, w, h);
    const cx = w * 0.5, cy = h * 0.46, r = h * 0.24;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a - 0.12) * r * 0.9, cy + Math.sin(a - 0.12) * r * 0.85);
      g.lineTo(cx + Math.cos(a) * r * 1.25, cy + Math.sin(a) * r * 1.15);
      g.lineTo(cx + Math.cos(a + 0.12) * r * 0.9, cy + Math.sin(a + 0.12) * r * 0.85);
      g.closePath();
      inked(g, LOOKS.juniper.coat, 2);
    }
    head(g, cx, cy, r, LOOKS.juniper, []);
    g.strokeStyle = '#b8322a';
    g.lineWidth = r * 0.12;
    g.beginPath();
    g.arc(cx, cy + r * 0.35, r * 0.7, Math.PI * 0.25, Math.PI * 0.75);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy + r * 1.08, r * 0.13, 0, Math.PI * 2);
    inked(g, BRASS, 3);
  },
  // The valley at night: fog rolling over the hills, cat eyes in the farm windows going dark.
  intro_3: (g, w, h) => {
    nightSky(g, w, h);
    for (const [base, fill] of [[h * 0.55, '#2f5450'], [h * 0.68, '#294640']] as [number, string][]) {
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 80) g.lineTo(x, base - 50 * (0.5 + 0.5 * Math.sin(x / 150 + base)));
      g.lineTo(w, h);
      g.closePath();
      inked(g, fill, 3, [base - 60, h]);
    }
    for (let i = 0; i < 5; i++) {
      const x = w * (0.12 + i * 0.19), y = h * 0.72;
      g.beginPath();
      g.rect(x, y, 110, 70);
      inked(g, '#6e4426', 3, [y, y + 70]);
      g.beginPath();
      g.moveTo(x - 10, y);
      g.lineTo(x + 55, y - 40);
      g.lineTo(x + 120, y);
      g.closePath();
      inked(g, '#3a2e2a', 3);
      g.beginPath();
      g.rect(x + 35, y + 18, 40, 30);
      inked(g, '#0c1416', 2);
      if (i % 2 === 0) for (const dx of [-8, 8]) {
        g.beginPath();
        g.ellipse(x + 55 + dx, y + 33, 4, 5, 0, 0, Math.PI * 2);
        g.fillStyle = PAL.lamp;
        g.fill();
      }
    }
    g.fillStyle = 'rgba(143,179,168,0.55)';
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 40) g.lineTo(x, h * 0.62 + 24 * Math.sin(x / 90));
    g.lineTo(w, h);
    g.closePath();
    g.fill();
  },
  // A long fog claw from the left, Juniper in a rusted cage, her bell swinging.
  intro_4: (g, w, h) => {
    nightSky(g, w, h);
    g.save();
    g.translate(w * 0.56, h * 0.12);
    cage(g, 380, 380, 'closed');
    head(g, 190, 230, 46, LOOKS.juniper, []);
    g.restore();
    g.beginPath();
    g.moveTo(-20, h * 0.62);
    g.bezierCurveTo(w * 0.2, h * 0.5, w * 0.35, h * 0.44, w * 0.5, h * 0.4);
    g.lineTo(w * 0.52, h * 0.5);
    g.bezierCurveTo(w * 0.36, h * 0.56, w * 0.2, h * 0.64, -20, h * 0.78);
    g.closePath();
    inked(g, '#8fa39a', 4, [h * 0.4, h * 0.78]);
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.moveTo(w * 0.5, h * (0.4 + k * 0.04));
      g.quadraticCurveTo(w * 0.56, h * (0.36 + k * 0.05), w * 0.58, h * (0.42 + k * 0.06));
      g.strokeStyle = INK;
      g.lineWidth = 8;
      g.stroke();
      g.strokeStyle = PAL.paper;
      g.lineWidth = 4;
      g.stroke();
    }
    g.strokeStyle = 'rgba(244,234,210,0.5)';
    g.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.moveTo(w * 0.05, h * (0.3 + k * 0.05));
      g.lineTo(w * 0.25, h * (0.28 + k * 0.05));
      g.stroke();
    }
  },
  // Warden's paws grabbing the rifle off the sandbags in the rain.
  intro_5: (g, w, h) => {
    nightSky(g, w, h);
    sandbagRow(g, w, h * 0.82, 230, 100);
    g.save();
    g.translate(w * 0.5, h * 0.62);
    g.rotate(-0.18);
    g.beginPath();
    g.rect(-420, -26, 300, 52);
    inked(g, PAL.wood, 4, [-26, 26]);
    g.beginPath();
    g.rect(-130, -18, 560, 36);
    inked(g, PAL.metal, 4, [-18, 18]);
    g.restore();
    const runner = RUNNERS[1];
    for (const [x, y] of [[w * 0.34, h * 0.6], [w * 0.62, h * 0.54]]) {
      g.beginPath();
      g.ellipse(x, y, 70, 56, -0.2, 0, Math.PI * 2);
      inked(g, runner.coat, 4, [y - 56, y + 56]);
      for (const k of [-1, 0, 1]) {
        g.beginPath();
        g.arc(x + k * 34, y - 50, 22, 0, Math.PI * 2);
        inked(g, runner.coat, 3);
      }
    }
    rain(g, w, h, 23);
  },
  // The bunker from the field: one lamp burning, fog at its feet, room for the title above.
  intro_6: (g, w, h) => {
    nightSky(g, w, h);
    g.fillStyle = '#1b2a22';
    g.fillRect(0, h * 0.7, w, h);
    g.beginPath();
    g.moveTo(w * 0.3, h * 0.78);
    g.lineTo(w * 0.36, h * 0.5);
    g.lineTo(w * 0.64, h * 0.5);
    g.lineTo(w * 0.7, h * 0.78);
    g.closePath();
    inked(g, '#7b8079', 5, [h * 0.5, h * 0.78]);
    g.beginPath();
    g.rect(w * 0.42, h * 0.58, w * 0.16, h * 0.05);
    inked(g, '#0c1416', 3);
    const glow = g.createRadialGradient(w * 0.5, h * 0.6, 4, w * 0.5, h * 0.6, 120);
    glow.addColorStop(0, 'rgba(255,210,74,0.9)');
    glow.addColorStop(1, 'rgba(255,210,74,0)');
    g.fillStyle = glow;
    g.fillRect(w * 0.5 - 120, h * 0.6 - 120, 240, 240);
    g.fillStyle = 'rgba(143,179,168,0.6)';
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 40) g.lineTo(x, h * 0.76 + 14 * Math.sin(x / 70));
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    g.fillStyle = PAL.paper;
    for (const [x, y] of [[0.1, 0.1], [0.24, 0.2], [0.8, 0.12], [0.9, 0.26], [0.66, 0.06]]) {
      g.beginPath();
      g.arc(w * x, h * y, 3, 0, Math.PI * 2);
      g.fill();
    }
  },
};

/** A cutscene picture: the opening's own scene for an intro key, the shared Juniper scene otherwise. */
export function paintScene(g: CanvasRenderingContext2D, key: string, w: number, h: number): void {
  const scene = SCENES[key];
  if (scene) scene(g, w, h);
  else paintSceneCat(g, w, h, key === 'beat_collar');
}
