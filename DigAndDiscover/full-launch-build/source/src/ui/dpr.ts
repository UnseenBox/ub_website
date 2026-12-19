import type Phaser from 'phaser';

/**
 * Sharp rendering on high-DPI screens (Retina laptops, phones, Windows at 125-200 % scaling).
 *
 * The canvas is created at device pixels (CSS size x DPR) and shown at its CSS size, so nothing is stretched by the
 * browser. Every scene keeps working in CSS pixels: its cameras are zoomed by DPR with the origin at the top left,
 * the layout code reads the CSS view size from `view()`, and screen-space pointer maths goes through `px()` / `py()`.
 * Capped at 2 (a 3x phone would quadruple the pixel work for no visible gain). `?dpr=1` forces the old behaviour.
 */
function pickDpr(): number {
  try {
    const forced = Number(new URLSearchParams(window.location.search).get('dpr'));
    if (forced > 0) return Math.min(3, forced);
  } catch {
    /* no URL: fall through */
  }
  return Math.min(2, Math.max(1, window.devicePixelRatio || 1));
}

export const DPR = pickDpr();

/** The game canvas size in device pixels for a CSS size. */
export function deviceSize(cssW: number, cssH: number): { width: number; height: number } {
  return { width: Math.max(2, Math.round(cssW * DPR)), height: Math.max(2, Math.round(cssH * DPR)) };
}

/** The visible area of a scene in CSS pixels (what all layout code works in). */
export function view(scene: Phaser.Scene): { width: number; height: number } {
  return { width: scene.scale.width / DPR, height: scene.scale.height / DPR };
}

/** A pointer position in CSS pixels (pointer.x / y are device pixels). */
export function px(pointer: { x: number }): number {
  return pointer.x / DPR;
}

export function py(pointer: { y: number }): number {
  return pointer.y / DPR;
}

/** Makes a camera draw CSS-pixel world coordinates at device resolution (origin top left, zoom = DPR). */
export function fitCamera(camera: Phaser.Cameras.Scene2D.Camera): void {
  camera.setOrigin(0, 0).setZoom(DPR);
}
