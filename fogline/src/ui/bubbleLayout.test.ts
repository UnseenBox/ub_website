import { describe, expect, it } from 'vitest';
import { CAT_ART } from '../data/catArt';
import { designFor } from '../rendering/catDesign';
import { BUBBLE, bubbleLayout, portraitKey } from './bubbleLayout';

const SPEAKERS = ['HALE', 'VARGA', 'PATCHES', 'GHOST', 'MEATBALL', 'KESTREL', 'ROOK', 'DUCHESS', 'DIESEL'];

describe('speech bubbles', () => {
  it('the longest line (70 characters) wraps inside the bubble', () => {
    const line = 'Warden, the cats are in the orchard cages. Shoot the locks, bring em in';
    expect(line.length).toBeGreaterThanOrEqual(70);
    const b = bubbleLayout(line, 560, 11);
    expect(b.width).toBeLessThanOrEqual(560);
    const room = Math.floor((560 - 2 * BUBBLE.pad) / 11);
    for (const l of b.lines) expect(l.length, l).toBeLessThanOrEqual(room);
    expect(b.lines.join(' ')).toBe(line);
    expect(b.height).toBe(b.lines.length * BUBBLE.lineHeight + 2 * BUBBLE.pad);
  });

  it('a short line is one line, sized to its text', () => {
    const b = bubbleLayout('Good shooting.', 560, 11);
    expect(b.lines).toEqual(['Good shooting.']);
    expect(b.width).toBe(14 * 11 + 2 * BUBBLE.pad);
  });

  it('every speaker has a cat portrait', () => {
    const keys = new Set(CAT_ART.map((a) => a.key));
    for (const who of SPEAKERS) expect(keys.has(portraitKey(who)), who).toBe(true);
    expect(portraitKey('HALE')).toBe('portrait_hale');
    expect(portraitKey('PATCHES')).toBe('portrait_dot');
    expect(designFor('portrait_hale')).not.toBeNull();
    expect(designFor('portrait_varga')).not.toBeNull();
  });
});
