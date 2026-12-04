import { describe, expect, it } from 'vitest';
import { COMIC_UI, comicTone, onPaper } from './comicStyle';

const sum = (c: number): number => ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255);
const luma = (c: number): number => (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;

describe('comic UI style', () => {
  it('buttons: brick-red go, gold, and a darker shadow under every tone', () => {
    expect(comicTone('go').fill).toBe(0xd9472b);
    expect(comicTone('gold').fill).toBe(0xf0b93a);
    for (const t of ['plain', 'go', 'gold', 'danger', 'green'] as const) {
      expect(sum(comicTone(t).shadow), t).toBeLessThan(sum(comicTone(t).fill));
      expect(comicTone(t).text, t).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('borders and the hard drop shadow', () => {
    expect(COMIC_UI.border).toBe(3);
    expect(COMIC_UI.panelBorder).toBeGreaterThanOrEqual(6);
    expect(COMIC_UI.panelBorder).toBeLessThanOrEqual(8);
    expect(COMIC_UI.offset).toBe(4);
  });

  it('light text and icon colours are darkened to read on paper; dark ones are kept', () => {
    expect(luma(onPaper(0xf0cf6a))).toBeLessThanOrEqual(0.55);
    expect(luma(onPaper(0xf1ead0))).toBeLessThanOrEqual(0.2);
    expect(onPaper(0x16120f)).toBe(0x16120f);
  });
});
