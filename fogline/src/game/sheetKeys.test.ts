import { describe, expect, it } from 'vitest';
import { CAT_ART } from '../data/catArt';
import { designFor } from '../rendering/catDesign';
import { SHEET_KEYS, sheetRequested } from './sheetKeys';

describe('the style sheet page', () => {
  it('shows every drawn picture: cats, cages, the squad, portraits and the opening', () => {
    const shown = new Set(SHEET_KEYS.flatMap((g) => g.keys));
    for (const a of CAT_ART) {
      if (designFor(a.key) || a.group === 'intro') expect(shown.has(a.key), a.key).toBe(true);
    }
    expect(SHEET_KEYS.map((g) => g.label)).toEqual(['CATS', 'CAGES', 'SQUAD', 'PORTRAITS', 'OPENING']);
  });

  it('opens with ?sheet=1 only', () => {
    expect(sheetRequested('?sheet=1')).toBe(true);
    expect(sheetRequested('?dev=0&sheet=1')).toBe(true);
    expect(sheetRequested('?dev=0')).toBe(false);
    expect(sheetRequested('')).toBe(false);
  });
});
