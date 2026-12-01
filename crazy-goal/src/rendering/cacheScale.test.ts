import { describe, expect, it } from 'vitest';
import { CACHE_MAX_PIXELS, CACHE_MAX_SIDE, cacheKey, cacheScale, coverRect } from './cacheScale';

describe('cacheScale', () => {
  it('a small world keeps the wanted resolution', () => expect(cacheScale(1000, 1300, 1.2)).toBe(1.2));
  it('the biggest stadium fits the caps', () => {
    const s = cacheScale(1880, 2800, 3);
    expect(2800 * s).toBeLessThanOrEqual(CACHE_MAX_SIDE);
    expect(1880 * 2800 * s * s).toBeLessThanOrEqual(CACHE_MAX_PIXELS);
  });
  it('rebuilds on resize', () => {
    const rect = { x: 0, y: 0, w: 1880, h: 2800 };
    expect(cacheKey(rect, cacheScale(1880, 2800, 3))).not.toBe(cacheKey(rect, cacheScale(1880, 2800, 1.2)));
    expect(cacheKey(rect, 1.2)).toBe(cacheKey({ ...rect }, 1.2));
  });
  it('rebuilds when the rectangle changes', () => {
    expect(cacheKey({ x: 0, y: 0, w: 10, h: 10 }, 1)).not.toBe(cacheKey({ x: 0, y: 0, w: 10, h: 11 }, 1));
  });
});

describe('coverRect', () => {
  const bounds = { x: 160, y: -90, w: 1280, h: 1800 };

  it('is the follow area while the view fits inside it', () => {
    expect(coverRect(bounds, { w: 880, h: 1150 })).toEqual(bounds);
  });

  it('widens about the middle when the view is wider than the area, so no side is left bare', () => {
    expect(coverRect(bounds, { w: 2400, h: 1000 })).toEqual({ x: -400, y: -90, w: 2400, h: 1800 });
  });
});
