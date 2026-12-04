import { describe, expect, it } from 'vitest';
import { CAT_ART, type CatArt } from '../data/catArt';
import { LOOKS, designFor, paintCatDesign, paintScene } from './catDesign';
import { fakeContext } from './comic/fakeContext';

describe('cat design', () => {
  it('every cat, cage and soldier picture has a design; scenes and monsters keep their stand-ins', () => {
    for (const a of CAT_ART) {
      const designed = /^(cat_|icon_cat|cage_|soldier_|portrait_)/.test(a.key);
      expect(designFor(a.key) !== null, a.key).toBe(designed);
    }
  });

  it('each soldier and Juniper has a look of their own', () => {
    const ids = ['juniper', 'dot', 'mara', 'brick', 'kestrel', 'rook', 'vesna', 'diesel'];
    const coats = ids.map((id) => LOOKS[id].coat);
    expect(new Set(coats).size).toBe(ids.length);
    for (const id of ids) expect(LOOKS[id].gear?.length ?? 0, id).toBeGreaterThan(0);
  });

  it('paints every designed picture without a fault', () => {
    for (const a of CAT_ART) {
      if (!designFor(a.key)) continue;
      expect(() => paintCatDesign(fakeContext().g, a as CatArt), a.key).not.toThrow();
    }
  });
});

describe('the opening, drawn scene by scene', () => {
  it('each intro frame has its own scene, unlike the others and the shared one', () => {
    const count = (key: string): number => {
      const { g, calls } = fakeContext();
      paintScene(g, key, 1280, 720);
      return calls.length;
    };
    const shared = count('beat_bell');
    const counts = ['intro_1', 'intro_2', 'intro_3', 'intro_4', 'intro_5', 'intro_6'].map(count);
    expect(new Set(counts).size).toBe(6);
    for (const n of counts) expect(n).not.toBe(shared);
  });
});
