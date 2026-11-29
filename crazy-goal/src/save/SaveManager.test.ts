import { describe, expect, it } from 'vitest';
import { SKINS } from '../ball/Skins';
import { SAVE_VERSION, hasScored, parseSave } from './SaveManager';

const v1 = {
  version: 1,
  muted: true,
  sound: 0.5,
  music: 0.1,
  skin: 'orange',
  coins: 137,
  levels: {
    'houma-01': { best: 2600, attempts: 7, goals: 3, stars: 3 },
    'houma-02': { best: 1180, attempts: 2, goals: 1, stars: 1 },
  },
};

describe('parseSave', () => {
  it('migrates a v1 save: keeps levels, coins and skin, adds the new defaults', () => {
    const s = parseSave(JSON.stringify(v1));
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.coins).toBe(137);
    expect(s.skin).toBe('orange');
    expect(s.muted).toBe(true);
    expect(s.sound).toBe(0.5);
    expect(s.music).toBe(0.1);
    expect(s.legacy['houma-01']).toMatchObject({ best: 2600, attempts: 7, goals: 3, stars: 3 });
    expect(s.legacy['houma-02']).toMatchObject({ best: 1180, goals: 1, stars: 1 });
    expect(s.tips).toEqual([]);
    expect(s.boostIntro).toBe(false);
    expect(s.freeBoosts).toEqual({});
  });

  it('pays nobody twice: v1 stars become paidStars', () => {
    const s = parseSave(JSON.stringify(v1));
    expect(s.legacy['houma-01'].paidStars).toBe(3);
    expect(s.legacy['houma-02'].paidStars).toBe(1);
    expect(s.legacy['houma-01'].coin).toBe(false);
  });

  it('does not announce balls a v1 player already owns', () => {
    const s = parseSave(JSON.stringify(v1)); // 4 stars: only the free ball (need 0) is open
    expect(s.seenSkins).toEqual(['tex-hex']);
  });

  it('round-trips a migrated save', () => {
    const first = parseSave(JSON.stringify(v1));
    first.tips = ['bank'];
    first.boostIntro = true;
    first.freeBoosts = { magnet: 1 };
    first.legacy['houma-01'].coin = true;
    first.seenSkins = ['classic'];
    const again = parseSave(JSON.stringify(first));
    expect(again).toEqual(first);
  });

  it('keeps the known fields of a version from the future instead of wiping', () => {
    const s = parseSave(JSON.stringify({ ...v1, version: 99, tips: ['bank'], extra: { a: 1 } }));
    expect(s.coins).toBe(137);
    expect(s.levels['houma-01'].stars).toBe(3);
    expect(s.tips).toEqual(['bank']);
  });

  it('gives a fresh save for garbage', () => {
    expect(() => parseSave('{not json')).toThrow(); // the SaveManager constructor catches this and starts clean
    expect(parseSave(null).coins).toBe(0);
    expect(parseSave('42').levels).toEqual({});
    expect(parseSave('[]').levels).toEqual({});
    expect(parseSave('{"coins":50}').coins).toBe(0); // no version: not ours
  });

  it('drops malformed fields without losing the rest', () => {
    const s = parseSave(JSON.stringify({ ...v1, coins: -5, tips: ['bank', 3, null], freeBoosts: { magnet: 2, fire: -1, junk: 4 }, levels: { 'houma-01': 'x', 'houma-02': { goals: 1, stars: 9 } } }));
    expect(s.coins).toBe(0);
    expect(s.tips).toEqual(['bank']);
    expect(s.freeBoosts).toEqual({ magnet: 2 });
    expect(s.legacy['houma-01']).toBeUndefined();
    expect(s.legacy['houma-02'].stars).toBe(3);
  });
});

describe('the star mask', () => {
  const save = (level: object) => JSON.stringify({ version: 3, levels: { a: level } });
  it('is 0 for a level saved without one', () => {
    expect(parseSave(save({ goals: 1, stars: 1 })).levels.a.mask).toBe(0);
  });
  it('is kept, and never more than the three stars', () => {
    expect(parseSave(save({ goals: 1, mask: 5 })).levels.a.mask).toBe(5);
    expect(parseSave(save({ goals: 1, mask: 99 })).levels.a.mask).toBe(7);
  });
});

describe('the move to the two worlds (version 3)', () => {
  const levels = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`m-${i}`, { goals: 1, stars: i < 30 ? 2 : 1, best: 2000 }]));
  const old = { version: 2, coins: 500, skin: 'tex-flame', upgrades: { power: 2, curl: 1, aim: 3 }, frenzyBest: 9, worlds: [1, 2, 3], levels };

  it('keeps what a player owns and opens the second world to a veteran', () => {
    const s = parseSave(JSON.stringify(old));
    expect([s.version, s.coins, s.skin, s.upgrades]).toEqual([3, 500, 'tex-flame', { power: 2, curl: 1, aim: 3 }]);
    expect(s.levels).toEqual({});
    expect(Object.keys(s.legacy)).toHaveLength(40);
    // 70 old stars: every ball they had unlocked stays theirs.
    for (const skin of SKINS) if (skin.need > 0 && skin.need <= 70) expect(s.grantedSkins).toContain(skin.id);
    expect([s.veteran, s.taught, s.rushBest, s.worlds]).toEqual([true, { bend: true, air: true, pass: true }, 9, []]);
  });

  it('a new player is no veteran and has learned nothing yet', () => {
    const s = parseSave(null);
    expect([s.version, s.veteran, s.taught, s.daily, s.gifts, s.rushBest]).toEqual([3, false, { bend: false, air: false, pass: false }, { lastDay: '', streak: 0 }, { lastDay: '', claimed: 0 }, 0]);
  });

  it('round-trips a version 3 save', () => {
    const first = parseSave(JSON.stringify(old));
    first.levels['w1-01'] = { best: 3000, attempts: 2, goals: 1, stars: 2, coin: true, paidStars: 2, bonus: false, mask: 3, skipped: false };
    first.daily = { lastDay: '2026-12-01', streak: 3 };
    first.gifts = { lastDay: '2026-12-01', claimed: 4 };
    first.taught.air = false;
    expect(parseSave(JSON.stringify(first))).toEqual(first);
  });
});

describe('a player who has been here before', () => {
  const scored = (save: object) => hasScored(parseSave(JSON.stringify(save)));

  it('has scored in the new career or in the old one', () => {
    expect(scored({ version: 3, levels: { 'w1-01': { goals: 1 } } })).toBe(true);
    expect(scored({ version: 2, levels: { 'm-01': { goals: 4 } } })).toBe(true);
  });

  it('is not someone who only tried', () => {
    expect(hasScored(parseSave(null))).toBe(false);
    expect(scored({ version: 3, levels: { 'w1-01': { goals: 0, attempts: 3 } } })).toBe(false);
  });
});
