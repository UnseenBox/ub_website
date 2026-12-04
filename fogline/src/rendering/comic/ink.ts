// The comic kit every painter draws with: one ink, one palette, cel shading in two flat tones
// (a highlight band on top, a shadow band below with halftone dots), and halftone for soft shade.
// See docs/superpowers/specs/2026-12-03-fogline-cartoon-comic-world-design.md, "The look".

export const INK = '#16120f';

/** Outline widths in game pixels at 1280×720: sprites, and panels and frames. */
export const LINE = { sprite: 3, panel: 7 } as const;

/** The world's colours: dusk greens and teal fog, warm lamp yellow, brick red for danger. */
export const PAL = {
  fogDeep: '#1f2e2c',
  fogMid: '#3f5a56',
  fogLight: '#8fb3a8',
  dusk: '#e58a5b',
  lamp: '#ffd24a',
  danger: '#d9472b',
  grass: '#6f9a4a',
  grassDark: '#4a6e33',
  dirt: '#8a6a45',
  wood: '#a86b3c',
  woodDark: '#6e4426',
  metal: '#7d8a94',
  paper: '#f4ead2',
} as const;

/** `hex` darkened (k < 0) or lightened (k > 0) by that share, each channel clamped to 0..255. */
export function shadeOf(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = k < 0 ? c * (1 + k) : c + (255 - c) * k;
    return Math.max(0, Math.min(255, Math.round(v)));
  });
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Cel shading over the current path, between `y0` (top) and `y1` (bottom): a highlight band
 * on the top quarter and a shadow band with halftone dots on the bottom third.
 */
export function toned(g: CanvasRenderingContext2D, fill: string, y0: number, y1: number): void {
  const h = y1 - y0;
  g.save();
  g.clip();
  g.fillStyle = shadeOf(fill, 0.22);
  g.fillRect(-1e4, y0 - h, 2e4, h * 1.25);
  g.fillStyle = shadeOf(fill, -0.28);
  g.fillRect(-1e4, y0 + h * 0.66, 2e4, h);
  halftone(g, -1e4, y0 + h * 0.5, 2e4, h * 0.2, 0.22);
  g.restore();
}

/** Fills the current path, shades it when `band` is given, then strokes it in ink. */
export function inked(g: CanvasRenderingContext2D, fill: string, line: number = LINE.sprite, band?: [number, number]): void {
  g.fillStyle = fill;
  g.fill();
  if (band) toned(g, fill, band[0], band[1]);
  g.strokeStyle = INK;
  g.lineWidth = line;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.stroke();
}

let dots: HTMLCanvasElement | null = null;

/** The 6 px dot tile halftone repeats (made once, in a browser). */
function dotTile(): HTMLCanvasElement | null {
  if (dots || typeof document === 'undefined') return dots;
  dots = document.createElement('canvas');
  dots.width = dots.height = 6;
  const d = dots.getContext('2d')!;
  d.fillStyle = INK;
  d.beginPath();
  d.arc(3, 3, 1.3, 0, Math.PI * 2);
  d.fill();
  return dots;
}

/** Halftone dots over a rectangle at `alpha` (clip to a shape first to dot only the shape). */
export function halftone(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha: number): void {
  const tile = dotTile();
  g.save();
  g.globalAlpha = alpha;
  if (tile) {
    g.fillStyle = g.createPattern(tile, 'repeat') ?? INK;
    g.fillRect(x, y, w, h);
  } else {
    // No browser (tests): a few dots stand in.
    g.fillStyle = INK;
    for (let i = 0; i < 4; i++) g.fillRect(x + (w * i) / 4, y, 1, 1);
  }
  g.restore();
}
