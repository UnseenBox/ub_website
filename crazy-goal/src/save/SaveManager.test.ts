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
    expect([s.version, s.coins, s.skin, s.upgrades]).toEqual([4, 500, 'tex-flame', { power: 2, curl: 1, aim: 3 }]);
    expect(s.levels).toEqual({});
    expect(Object.keys(s.legacy)).toHaveLength(40);
    // 70 old stars: every ball they had unlocked stays theirs.
    for (const skin of SKINS) if (skin.need > 0 && skin.need <= 70) expect(s.grantedSkins).toContain(skin.id);
    expect([s.veteran, s.taught, s.rushBest, s.worlds]).toEqual([true, { bend: true, air: true, pass: true }, 9, []]);
  });

  it('a new player is no veteran and has learned nothing yet', () => {
    const s = parseSave(null);
    expect([s.version, s.veteran, s.taught, s.daily, s.gifts, s.rushBest]).toEqual([4, false, { bend: false, air: false, pass: false }, { lastDay: '', streak: 0 }, { lastDay: '', claimed: 0 }, 0]);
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

describe('the daily missions in the save', () => {
  const day = { day: '2026-12-01', stage: 1, bonus: false, list: [
    { id: 'goals', target: 5, progress: 2, done: false },
    { id: 'rocket', target: 1, progress: 1, done: true },
    { id: 'matchday', target: 1, progress: 0, done: false },
  ] };

  it('are kept, and read back as they were', () => {
    const first = parseSave(JSON.stringify({ version: 4, missions: day }));
    expect(first.missions).toEqual(day);
    expect(parseSave(JSON.stringify(first))).toEqual(first);
  });

  it('read as none when the saved set is malformed', () => {
    expect(parseSave(JSON.stringify({ version: 4, missions: { ...day, list: 'x' } })).missions).toBeNull();
    expect(parseSave(JSON.stringify({ version: 4 })).missions).toBeNull();
  });
});

describe('the tickets and the story in the save', () => {
  const lv = (id: string, goals: number, attempts = goals) => ({ [id]: { best: 0, attempts, goals, stars: 0, coin: false, paidStars: 0, bonus: false, mask: 0, skipped: false } });
  const v3 = (over: object) => JSON.stringify({ version: 3, coins: 500, upgrades: { power: 2, curl: 1, aim: 0 }, worlds: [], levels: {}, ...over });

  it('gives the bus ticket to a player who beat World 1', () => {
    expect(parseSave(v3({ worlds: [1] })).tickets).toEqual([2]);
  });

  it('gives the bus ticket to a player who has played a World 2 chance', () => {
    expect(parseSave(v3({ levels: lv('w2-03', 0, 2) })).tickets).toEqual([2]);
  });

  it('gives the bus ticket to a veteran of the old campaign', () => {
    expect(parseSave(JSON.stringify({ version: 2, levels: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`m-${i}`, { goals: 1, stars: 1, best: 2000 }])) })).tickets).toEqual([2]);
  });

  it('gives no ticket to a player who has only played World 1', () => {
    expect(parseSave(v3({ levels: lv('w1-05', 1) })).tickets).toEqual([]);
  });

  it('keeps coins, gear, balls and records when it moves to version 4', () => {
    const s = parseSave(v3({ worlds: [1], levels: lv('w1-05', 1) }));
    expect([s.coins, s.upgrades, s.levels['w1-05'].goals, s.version]).toEqual([500, { power: 2, curl: 1, aim: 0 }, 1, 4]);
  });

  it('round-trips tickets and story cards', () => {
    const first = parseSave(JSON.stringify({ version: 4, tickets: [2, 3], story: [2] }));
    expect([first.tickets, first.story]).toEqual([[2, 3], [2]]);
    expect(parseSave(JSON.stringify(first))).toEqual(first);
  });
});
