import { describe, expect, it } from 'vitest';
import { fakeContext } from './fakeContext';
import { INK, LINE, PAL, halftone, inked, shadeOf, toned } from './ink';

describe('comic ink kit', () => {
  it('shadeOf darkens and lightens each channel, clamped', () => {
    expect(shadeOf('#808080', -0.5)).toBe('#404040');
    expect(shadeOf('#808080', 0.5)).toBe('#c0c0c0');
    expect(shadeOf('#ffffff', 1)).toBe('#ffffff');
    expect(shadeOf('#000000', -1)).toBe('#000000');
  });

  it('the ink and the palette are plain hex colours', () => {
    expect(INK).toBe('#16120f');
    for (const [k, v] of Object.entries(PAL)) expect(v, k).toMatch(/^#[0-9a-f]{6}$/);
    expect(LINE.sprite).toBe(3);
    expect(LINE.panel).toBeGreaterThanOrEqual(6);
    expect(LINE.panel).toBeLessThanOrEqual(8);
  });

  it('inked fills, shades and strokes in ink; toned and halftone draw without a browser', () => {
    const { g, calls } = fakeContext();
    inked(g, PAL.wood, 3, [0, 10]);
    expect(calls.map((c) => c.name)).toContain('fill');
    expect(calls.map((c) => c.name)).toContain('stroke');
    expect(g.strokeStyle).toBe(INK);
    expect(() => toned(g, PAL.grass, 0, 20)).not.toThrow();
    expect(() => halftone(g, 0, 0, 30, 30, 0.2)).not.toThrow();
  });
});
