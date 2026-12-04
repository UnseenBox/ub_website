import { describe, expect, it } from 'vitest';
import { CAT_ART, catArt } from './catArt';

const docs = import.meta.glob('../../docs/CAT_ART_LIST.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const artList = Object.values(docs)[0] ?? '';

describe('the cat pictures', () => {
  it('every key is unique', () => {
    const keys = CAT_ART.map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('every key has a positive size and a look line of at least 20 characters', () => {
    for (const a of CAT_ART) {
      expect(a.w, a.key).toBeGreaterThan(0);
      expect(a.h, a.key).toBeGreaterThan(0);
      expect(a.look.length, a.key).toBeGreaterThanOrEqual(20);
    }
  });

  it('the intro and the first battle pictures are eager, the rest are not', () => {
    const eager = CAT_ART.filter((a) => a.eager).map((a) => a.key).sort();
    expect(eager).toEqual([
      'cage_closed', 'cage_open', 'cat_hide', 'cat_run_a', 'cat_run_b', 'cat_run_c', 'cat_run_d', 'icon_cat',
      'intro_1', 'intro_2', 'intro_3', 'intro_4', 'intro_5', 'intro_6',
    ]);
  });

  it('has the soldiers, portraits, beats and vehicles the story needs', () => {
    for (const id of ['dot', 'mara', 'brick', 'kestrel', 'rook', 'vesna', 'diesel']) {
      expect(catArt(`soldier_${id}`).group).toBe('soldier');
      expect(catArt(`portrait_${id}`).group).toBe('portrait');
    }
    expect(catArt('portrait_juniper').group).toBe('portrait');
    for (const k of ['beat_bell', 'beat_collar', 'beat_empty_cage', 'beat_meow', 'beat_reunion_1', 'beat_reunion_2', 'beat_reunion_3']) {
      expect(catArt(k).w).toBe(1280);
    }
    expect(catArt('gun_truck').group).toBe('vehicle');
    expect(catArt('view_truck_turret').group).toBe('vehicle');
    expect(catArt('menu_bg_cats').group).toBe('menu');
    expect(catArt('cage_carried').group).toBe('field');
  });

  it('the art list names every key', () => {
    expect(artList.length).toBeGreaterThan(0);
    for (const a of CAT_ART) expect(artList, a.key).toContain(`\`${a.key}\``);
  });
});
