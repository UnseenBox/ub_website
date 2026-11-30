import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LANDSCAPE_BARS, PORTRAIT_BARS, soloPads } from './phoneLayout';

describe('the match on a phone', () => {
  it('keeps only a thin strip around the pitch when the controls have their own bars', () => {
    const pads = soloPads(690, true);
    // Room for the score strip drawn on the canvas, and next to nothing under the pitch.
    expect(pads.top).toBeGreaterThanOrEqual(64);
    expect(pads.bottom).toBeLessThanOrEqual(24);
  });

  it('keeps the wide strips where the controls float over the canvas (tablets)', () => {
    expect(soloPads(1000, false)).toEqual({ top: 150, bottom: 240 });
    expect(soloPads(500, false)).toEqual({ top: 100, bottom: 158 });
  });

  it('never gives a desktop window the sideways-phone bars, however short it is', () => {
    // CrazyGames' 821 x 462 desktop frame is short and wide, but it is played with a mouse.
    expect(LANDSCAPE_BARS).toContain('(pointer: coarse)');
  });

  it('uses the same screen sizes in the stylesheet as in the code', () => {
    const css = readFileSync(new URL('phone.css', import.meta.url), 'utf8');
    expect(css).toContain(`@media ${PORTRAIT_BARS}`);
    expect(css).toContain(`@media ${LANDSCAPE_BARS}`);
  });
});
