import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLUBS } from '../../../data/clubs';
import { GLYPH } from './glyphs';
import { shirtSvg } from './shirt';

describe('the hub uses no pictures', () => {
  it.each(['CareerHub.ts', 'glyphs.ts', 'shirt.ts', 'hub.css'])('%s draws everything in code', (file) => {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    expect(src).not.toMatch(/<img|createElement\('img'\)|\.webp|\.png|\.jpe?g|url\(/);
  });
});

describe('the shirt and the icons', () => {
  it('draws the shirt in the kit colours, with the number', () => {
    const svg = shirtSvg(CLUBS.kora.kit, 10, 72);
    for (const c of [CLUBS.kora.kit.shirt, CLUBS.kora.kit.trim, CLUBS.kora.kit.number]) expect(svg.toLowerCase()).toContain(c.toLowerCase());
    expect(svg).toContain('>10<');
    expect(svg).toMatch(/^<svg[^>]*viewBox=/);
  });

  it('draws every icon as a 24 by 24 line drawing', () => {
    for (const g of Object.values(GLYPH)) expect(g).toMatch(/^<svg[^>]*viewBox="0 0 24 24"[^>]*stroke="currentColor"/);
  });
});
