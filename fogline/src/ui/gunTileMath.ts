// The sums behind a gun tile (see gunTile.ts), kept free of Phaser so they can be tested.

/**
 * The square of each gun's picture that shows the gun best: its middle across and down the
 * picture, and its side as a share of the picture's width. Close enough in to tell the guns
 * apart in a small square, with the hands at the edges.
 */
const FRAME: Record<string, { cx: number; cy: number; side: number }> = {
  service: { cx: 0.508, cy: 0.417, side: 0.469 },
  m4: { cx: 0.563, cy: 0.41, side: 0.539 },
  shotgun: { cx: 0.516, cy: 0.42, side: 0.469 },
  tesla: { cx: 0.523, cy: 0.41, side: 0.563 },
  m249: { cx: 0.539, cy: 0.457, side: 0.563 },
  m82: { cx: 0.57, cy: 0.516, side: 0.563 },
  m32: { cx: 0.578, cy: 0.457, side: 0.563 },
};

/** The square of a gun's picture that frames the gun, in the picture's own pixels. */
export function gunCrop(id: string, width: number, height: number): { x: number; y: number; side: number } {
  // A cat soldier's portrait is shown whole.
  const f = FRAME[id] ?? (id.startsWith('cat_') ? { cx: 0.5, cy: 0.5, side: 1 } : { cx: 0.55, cy: 0.45, side: 0.55 });
  const side = Math.min(width, height, Math.round(width * f.side));
  const within = (middle: number, size: number): number => Math.round(Math.max(0, Math.min(size - side, middle - side / 2)));
  return { x: within(width * f.cx, width), y: within(height * f.cy, height), side };
}

/** Drains the colour from RGBA pixels, for a gun that is still locked. Alpha is left alone. */
export function toGrey(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const v = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) * 0.9 + 12;
    data[i] = data[i + 1] = data[i + 2] = v;
  }
}

/** The rolling wave: seconds between waves, seconds one takes to cross a tile, and its depth. */
export const WAVE = { period: 3.2, travel: 1.4, height: 0.3 } as const;

/**
 * The top of the wave on a tile `size` tall at `time` seconds, or null between waves.
 * `seed` sets tiles apart, so their waves do not roll in step.
 */
export function waveAt(time: number, seed: number, size: number): number | null {
  const t = (time + seed * 0.83) % WAVE.period;
  if (t >= WAVE.travel) return null;
  const band = size * WAVE.height;
  return -band + (t / WAVE.travel) * (size + band);
}

/** True during the brief waver of brightness a tube shows now and then. */
export function flickerAt(time: number, seed: number): boolean {
  return (time + seed * 1.37) % 3.7 < 0.08;
}
