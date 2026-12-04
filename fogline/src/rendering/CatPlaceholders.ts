// Plain stand-ins for the cat pictures that have not been supplied yet (see data/catArt.ts).
// Each is painted under the final key, marked as a placeholder, and replaced as soon as the
// real picture is loaded. They are meant to read clearly in play, not to look finished.

import type Phaser from 'phaser';
import { CAT_ART, type CatArt } from '../data/catArt';
import { paintCatDesign, paintScene } from './catDesign';

const COATS = ['#c9792f', '#8a8a86', '#1d1d1f', '#e8e2d6'];

/** A sitting or running cat silhouette inside a w×h box, feet on the bottom edge. */
function drawCat(g: CanvasRenderingContext2D, w: number, h: number, coat: string, running: boolean): void {
  g.fillStyle = coat;
  g.strokeStyle = '#0b0b0a';
  g.lineWidth = Math.max(2, w / 60);
  const cx = w / 2, base = h * 0.96;
  g.beginPath();
  if (running) {
    g.ellipse(cx, base - h * 0.32, w * 0.3, h * 0.2, 0, 0, Math.PI * 2);
  } else {
    g.ellipse(cx, base - h * 0.28, w * 0.22, h * 0.28, 0, 0, Math.PI * 2);
  }
  g.fill();
  g.stroke();
  // Head and ears.
  const hx = running ? cx + w * 0.22 : cx, hy = running ? base - h * 0.5 : base - h * 0.62, r = Math.min(w, h) * 0.16;
  g.beginPath();
  g.arc(hx, hy, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(hx + s * r * 0.9, hy - r * 0.2);
    g.lineTo(hx + s * r * 0.75, hy - r * 1.55);
    g.lineTo(hx + s * r * 0.15, hy - r * 0.85);
    g.closePath();
    g.fill();
    g.stroke();
  }
  // Eyes catch the light.
  g.fillStyle = '#e7d36a';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(hx + s * r * 0.38, hy - r * 0.05, r * 0.16, 0, Math.PI * 2);
    g.fill();
  }
  // Tail.
  g.strokeStyle = coat;
  g.lineWidth = Math.max(3, w / 18);
  g.beginPath();
  const tx = running ? cx - w * 0.28 : cx + w * 0.2;
  g.moveTo(tx, base - h * 0.3);
  g.quadraticCurveTo(tx - w * 0.15, base - h * 0.75, tx - w * 0.05, base - h * 0.85);
  g.stroke();
}

function drawCage(g: CanvasRenderingContext2D, w: number, h: number, kind: string): void {
  const x = w * 0.12, y = h * 0.2, cw = w * 0.76, ch = h * 0.76;
  if (kind !== 'cage_open') {
    // Frightened cats behind the bars.
    g.save();
    g.translate(x + cw * 0.08, y + ch * 0.35);
    drawCat(g, cw * 0.45, ch * 0.62, COATS[0], false);
    g.translate(cw * 0.42, 0);
    drawCat(g, cw * 0.45, ch * 0.62, kind === 'cage_gold' ? COATS[2] : COATS[1], false);
    g.restore();
  }
  const bar = kind === 'cage_gold' ? '#d1a640' : '#6b5642';
  g.strokeStyle = bar;
  g.lineWidth = w / 32;
  g.strokeRect(x, y, cw, ch);
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    g.moveTo(x + (cw * i) / 6, y);
    g.lineTo(x + (cw * i) / 6, y + ch);
    g.stroke();
  }
  if (kind === 'cage_open') {
    g.strokeStyle = '#3a2e24';
    g.strokeRect(x - cw * 0.35, y + ch * 0.1, cw * 0.32, ch * 0.88);
  } else {
    g.fillStyle = kind === 'cage_gold' ? '#ffd45a' : '#c9b25a';
    g.fillRect(w / 2 - w * 0.06, y + ch * 0.5, w * 0.12, h * 0.12);
  }
  if (kind === 'cage_carried') {
    g.strokeStyle = '#9a9a92';
    g.lineWidth = w / 50;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(w / 2, 4);
    g.lineTo(x + cw, y);
    g.stroke();
  }
}

function paint(g: CanvasRenderingContext2D, a: CatArt): void {
  // The cats, cages and soldiers are drawn in full (catDesign.ts); scenes and vehicles keep the stand-ins below.
  if (paintCatDesign(g, a)) return;
  const { w, h } = a;
  if (a.w === 1280 && a.h === 720 && a.key !== 'view_truck_turret') {
    paintScene(g, a.key, w, h);
    return;
  }
  if (a.w === 1280 && a.h === 720) {
    const grad = g.createRadialGradient(w / 2, h * 0.55, 40, w / 2, h / 2, w * 0.7);
    grad.addColorStop(0, '#2c3430');
    grad.addColorStop(1, '#070908');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(150,170,160,0.12)';
    for (let i = 0; i < 6; i++) g.fillRect(0, h * 0.55 + i * 26, w, 14);
    if (a.key !== 'view_truck_turret') {
      g.save();
      g.translate(w / 2 - 110, h * 0.45);
      drawCat(g, 220, 200, COATS[2], false);
      g.restore();
    } else {
      g.clearRect(160, 80, w - 320, h - 200);
    }
    g.fillStyle = 'rgba(220,220,200,0.35)';
    g.font = '16px sans-serif';
    g.fillText(`${a.key} — placeholder`, 18, h - 18);
    return;
  }
  if (a.key.startsWith('cage_')) return drawCage(g, w, h, a.key);
  if (a.key.startsWith('cat_run_')) return drawCat(g, w, h, COATS['abcd'.indexOf(a.key.slice(-1))], true);
  if (a.key === 'cat_hide') return drawCat(g, w, h * 0.7, COATS[1], true);
  if (a.key === 'icon_cat') {
    g.save();
    g.translate(w * 0.1, h * 0.1);
    drawCat(g, w * 0.8, h * 0.8, '#efe8d8', false);
    g.restore();
    return;
  }
  if (a.group === 'soldier' || a.group === 'portrait') {
    if (a.group === 'portrait') {
      g.fillStyle = '#1b1d1a';
      g.fillRect(0, 0, w, h);
    }
    const i = CAT_ART.indexOf(a) % COATS.length;
    drawCat(g, w, h, COATS[i], false);
    return;
  }
  if (a.key === 'gun_truck') {
    g.fillStyle = '#4b4f3c';
    g.fillRect(w * 0.05, h * 0.45, w * 0.9, h * 0.32);
    g.fillRect(w * 0.55, h * 0.22, w * 0.25, h * 0.25);
    g.fillStyle = '#151513';
    for (const x of [0.22, 0.75]) {
      g.beginPath();
      g.arc(w * x, h * 0.8, h * 0.14, 0, Math.PI * 2);
      g.fill();
    }
    g.fillRect(w * 0.18, h * 0.3, w * 0.3, h * 0.05);
    return;
  }
  // Anything else: a labelled card.
  g.fillStyle = '#2a2c27';
  g.fillRect(0, 0, w, h);
}

/**
 * Paints a real picture into a placeholder's canvas, so sprites already showing the placeholder
 * update in place. Returns false (and does nothing) when the texture is not a placeholder.
 */
export function fillPlaceholder(tex: Phaser.Textures.CanvasTexture, image: HTMLImageElement): boolean {
  if ((tex.customData as Record<string, unknown>).placeholder !== true) return false;
  const g = tex.getContext();
  g.clearRect(0, 0, tex.width, tex.height);
  g.drawImage(image, 0, 0, tex.width, tex.height);
  tex.refresh();
  (tex.customData as Record<string, unknown>).placeholder = false;
  return true;
}

/** Paints a stand-in for every cat picture that has no texture yet. */
export function makeCatPlaceholders(textures: Phaser.Textures.TextureManager): void {
  for (const a of CAT_ART) {
    if (textures.exists(a.key)) continue;
    const tex = textures.createCanvas(a.key, a.w, a.h);
    if (!tex) continue;
    paint(tex.getContext(), a);
    tex.refresh();
    (tex.customData as Record<string, unknown>).placeholder = true;
  }
}

/** The key holds a real picture (loaded, or painted into its placeholder), not a stand-in. */
export function hasRealPicture(textures: Phaser.Textures.TextureManager, key: string): boolean {
  if (!textures.exists(key)) return false;
  return (textures.get(key).customData as Record<string, unknown>).placeholder !== true;
}
