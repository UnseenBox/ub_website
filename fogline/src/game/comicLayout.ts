// The comic page: how a cutscene page is cut into panels. Pure, so it is unit-tested. A page has
// one to three panels with a black gutter between and around them.

export interface Panel {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The panels of a page `width` by `height` game pixels, `gutter` apart. Counts outside 1..3 are clamped. */
export function comicPanels(count: number, width: number, height: number, gutter: number): Panel[] {
  const n = Math.max(1, Math.min(3, count));
  const x0 = gutter, y0 = gutter;
  const w = width - 2 * gutter, h = height - 2 * gutter;
  if (n === 1) return [{ x: x0, y: y0, w, h }];
  if (n === 2) {
    const cw = (w - gutter) / 2;
    return [
      { x: x0, y: y0, w: cw, h },
      { x: x0 + cw + gutter, y: y0, w: cw, h },
    ];
  }
  // Three: a wide panel on top (the establishing shot), two below.
  const top = Math.round((h - gutter) * 0.58);
  const bottom = h - gutter - top;
  const cw = (w - gutter) / 2;
  const y2 = y0 + top + gutter;
  return [
    { x: x0, y: y0, w, h: top },
    { x: x0, y: y2, w: cw, h: bottom },
    { x: x0 + cw + gutter, y: y2, w: cw, h: bottom },
  ];
}
