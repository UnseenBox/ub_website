import { describe, expect, it } from 'vitest';
import { comicPanels, type Panel } from './comicLayout';

const W = 1280, H = 720, G = 14;

const inside = (p: Panel) => p.x >= G - 0.01 && p.y >= G - 0.01 && p.x + p.w <= W - G + 0.01 && p.y + p.h <= H - G + 0.01;
const overlap = (a: Panel, b: Panel) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('comic panel layout', () => {
  it('one panel fills the page inside the gutter', () => {
    const [p] = comicPanels(1, W, H, G);
    expect(p).toEqual({ x: G, y: G, w: W - 2 * G, h: H - 2 * G });
  });

  it('two panels sit side by side with a gutter between them', () => {
    const [a, b] = comicPanels(2, W, H, G);
    expect(a.y).toBe(b.y);
    expect(a.h).toBe(b.h);
    expect(a.x + a.w + G).toBe(b.x);
    expect(inside(a) && inside(b)).toBe(true);
  });

  it('three panels: one wide panel on top, two below it', () => {
    const [top, left, right] = comicPanels(3, W, H, G);
    expect(top.w).toBe(W - 2 * G);
    expect(left.y).toBeGreaterThan(top.y);
    expect(right.y).toBe(left.y);
    expect(left.x + left.w + G).toBe(right.x);
    expect(inside(top) && inside(left) && inside(right)).toBe(true);
  });

  it('no two panels overlap, and together they cover the page inside the gutters', () => {
    for (const n of [1, 2, 3]) {
      const ps = comicPanels(n, W, H, G);
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) expect(overlap(ps[i], ps[j]), `${n}`).toBe(false);
      const area = ps.reduce((s, p) => s + p.w * p.h, 0);
      expect(area / ((W - 2 * G) * (H - 2 * G)), `${n}`).toBeGreaterThan(0.9);
    }
  });

  it('a page has between one and three panels', () => {
    expect(comicPanels(0, W, H, G)).toHaveLength(1);
    expect(comicPanels(5, W, H, G)).toHaveLength(3);
  });
});
