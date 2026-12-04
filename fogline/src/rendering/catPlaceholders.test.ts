import { describe, expect, it } from 'vitest';
import { fillPlaceholder, hasRealPicture } from './CatPlaceholders';

function fakeTexture(placeholder: boolean) {
  const drawn: unknown[] = [];
  let refreshed = 0;
  return {
    drawn,
    get refreshed() { return refreshed; },
    customData: { placeholder } as Record<string, unknown>,
    width: 128,
    height: 96,
    getContext: () => ({
      clearRect: () => undefined,
      drawImage: (img: unknown, x: number, y: number, w: number, h: number) => { drawn.push([img, x, y, w, h]); },
    }),
    refresh: () => { refreshed++; },
  };
}

describe('a real picture arriving for a placeholder', () => {
  it('is painted into the placeholder so things already showing it update', () => {
    const tex = fakeTexture(true);
    const img = { width: 256, height: 192 };
    expect(fillPlaceholder(tex as never, img as never)).toBe(true);
    expect(tex.drawn).toEqual([[img, 0, 0, 128, 96]]);
    expect(tex.refreshed).toBe(1);
    expect(tex.customData.placeholder).toBe(false);
  });

  it('leaves a real picture alone', () => {
    const tex = fakeTexture(false);
    expect(fillPlaceholder(tex as never, {} as never)).toBe(false);
    expect(tex.drawn).toEqual([]);
  });
});

describe('telling a real picture from its placeholder', () => {
  const textures = (map: Record<string, { customData: Record<string, unknown> }>) => ({
    exists: (k: string) => k in map,
    get: (k: string) => map[k],
  });

  it('a missing key or a placeholder is not a real picture; a filled one is', () => {
    const t = textures({ a: { customData: { placeholder: true } }, b: { customData: { placeholder: false } }, c: { customData: {} } });
    expect(hasRealPicture(t as never, 'none')).toBe(false);
    expect(hasRealPicture(t as never, 'a')).toBe(false);
    expect(hasRealPicture(t as never, 'b')).toBe(true);
    expect(hasRealPicture(t as never, 'c')).toBe(true);
  });
});
