import { describe, expect, it } from 'vitest';
import { CHAPTERS, FIRST_CLEAR_MIN_COINS, SKIP_MISSES, STAR_COINS, STUCK_MISSES, chancesLeft, nextLine, shopOpen, skipIsFree, chapterOf, chapterStart, coinsForGoal, isLevelUnlocked, isStuck, nextGoal, nextStarTarget, starHint, starsToNextSkin, totalStars, unseenSkins } from './Progression';

const rec = (goals: number, stars = goals > 0 ? 1 : 0) => ({ goals, stars });

describe('worlds as chapters', () => {
  it('numbers the five worlds', () => {
    expect([chapterOf(0), chapterOf(11), chapterOf(12), chapterOf(23), chapterOf(33), chapterOf(99)]).toEqual([1, 1, 2, 2, 3, 5]);
    expect(CHAPTERS.map((c) => c.title)).toEqual(['THE HOUMA GROUND', 'TOWN GROUND', 'THE CITY STADIUM', 'THE NATIONAL TEAM', 'THE WORLD FINAL']);
    expect([chapterStart(1), chapterStart(2), chapterStart(5)]).toEqual([0, 12, 44]);
  });
});

describe('isLevelUnlocked: one after the other', () => {
  const save = (levels: Record<string, { goals: number; skipped?: boolean }>, veteran = false) => ({ levels: levels as never, veteran });
  const list = Array.from({ length: 24 }, (_, i) => ({ id: `l${i}` }));

  it('the first level is always open', () => {
    expect(isLevelUnlocked(save({}), list, 0)).toBe(true);
  });

  it('a level opens once the one before it has a goal, or was skipped', () => {
    expect(isLevelUnlocked(save({ l0: { goals: 0 } }), list, 1)).toBe(false);
    expect(isLevelUnlocked(save({ l0: { goals: 1 } }), list, 1)).toBe(true);
    expect(isLevelUnlocked(save({ l0: { goals: 0, skipped: true } }), list, 1)).toBe(true);
  });

  it('no world is gated by stars, only by its ticket', () => {
    expect(isLevelUnlocked(save({ l11: { goals: 1 } }), list, 12)).toBe(false);
    expect(isLevelUnlocked({ ...save({ l11: { goals: 1 } }), tickets: [2] }, list, 12)).toBe(true);
  });

  it('a veteran starts with the second world open, but no further', () => {
    expect(isLevelUnlocked(save({}, true), list, 12)).toBe(true);
    expect(isLevelUnlocked(save({}, true), list, 13)).toBe(false);
  });
});

describe('totalStars', () => {
  it('sums the level stars and adds Free Kicks stars', () => {
    const save = { levels: { 'level-01': rec(1, 2), 'level-02': rec(3, 3) } };
    expect(totalStars(save)).toBe(5);
    expect(totalStars(save, 4)).toBe(9);
  });
});

describe('coinsForGoal', () => {
  const pay = (firstClear: boolean, oldStars: number, newStars: number, total: number) => coinsForGoal({ firstClear, oldStars, newStars, total });
  it('pays the first clear about a hundredth of the score, never under the minimum, plus its stars', () => {
    expect(pay(true, 0, 1, 500)).toBe(FIRST_CLEAR_MIN_COINS + STAR_COINS);
    expect(pay(true, 0, 2, 1400)).toBe(14 + 2 * STAR_COINS);
    expect(pay(true, 0, 3, 5000)).toBe(50 + 3 * STAR_COINS);
  });
  it('pays only the stars not paid for yet on a replay', () => {
    expect(pay(false, 1, 3, 2600)).toBe(2 * STAR_COINS);
    expect(pay(false, 2, 3, 2600)).toBe(STAR_COINS);
  });
  it('pays nothing for a replay that wins nothing new', () => {
    expect(pay(false, 2, 2, 9000)).toBe(0);
    expect(pay(false, 3, 1, 1000)).toBe(0);
    expect(pay(false, 3, 3, 9000)).toBe(0);
  });
  it('scoring a level ten times pays once', () => {
    let paid = 0;
    let stars = 0;
    for (let i = 0; i < 10; i++) {
      paid += pay(i === 0, stars, 2, 1400);
      stars = Math.max(stars, 2);
    }
    expect(paid).toBe(14 + 2 * STAR_COINS);
  });
});

describe('nextStarTarget', () => {
  const level = { stars: [1400, 2600] as const };
  it('asks for the second star after the first', () => {
    expect(nextStarTarget(level, 1)).toEqual({ star: 2, target: 1400 });
    expect(nextStarTarget(level, 0)).toEqual({ star: 2, target: 1400 });
  });
  it('asks for the third star after the second', () => {
    expect(nextStarTarget(level, 2)).toEqual({ star: 3, target: 2600 });
  });
  it('has nothing to ask at three stars', () => {
    expect(nextStarTarget(level, 3)).toBeNull();
  });
});

describe('starHint', () => {
  it('sends a straight goal to the walls', () => {
    expect(starHint({ bounces: 0, street: false })).toBe('BOUNCE IT OFF A WALL');
    expect(starHint({ bounces: 0, street: true })).toBe('BOUNCE IT OFF A WALL');
  });
  it('sends a bank with no street to the street', () => {
    expect(starHint({ bounces: 2, street: false })).toBe('USE THE STREET');
  });
  it('otherwise says go crazier', () => {
    expect(starHint({ bounces: 2, street: true })).toBe('GO CRAZIER');
  });
});

describe('ball unlocks', () => {
  const skins = [
    { id: 'classic', need: 0 },
    { id: 'orange', need: 3 },
    { id: 'algiers', need: 6 },
    { id: 'mint', need: 10 },
  ];
  it('names the balls that are open and not yet seen, never the free starter', () => {
    expect(unseenSkins(0, skins, []).map((s) => s.id)).toEqual([]);
    expect(unseenSkins(6, skins, []).map((s) => s.id)).toEqual(['orange', 'algiers']);
    expect(unseenSkins(6, skins, ['orange']).map((s) => s.id)).toEqual(['algiers']);
    expect(unseenSkins(6, skins, ['orange', 'algiers'])).toEqual([]);
  });
  it('counts the stars to the next locked ball', () => {
    expect(starsToNextSkin(0, skins)).toBe(3);
    expect(starsToNextSkin(4, skins)).toBe(2);
    expect(starsToNextSkin(10, skins)).toBeNull();
  });
});

describe('stuck assist', () => {
  it('offers help after four misses on one houma', () => {
    expect(STUCK_MISSES).toBe(4);
    expect(isStuck(3)).toBe(false);
    expect(isStuck(4)).toBe(true);
    expect(isStuck(9)).toBe(true);
  });
});

describe('the next star to win', () => {
  const task = { stars: [1000, 1000] as const, task: 'solo' as const };
  it('is the score target, then the task, then nothing', () => {
    expect(nextGoal(task, { stars: 1, mask: 1 })).toEqual({ star: 2, target: 1000 });
    expect(nextGoal(task, { stars: 2, mask: 3 })).toEqual({ star: 3, task: 'solo' });
    expect(nextGoal(task, { stars: 3, mask: 7 })).toBeNull();
  });
  it('still asks for the score when only the task is done', () => {
    expect(nextGoal(task, { stars: 2, mask: 5 })).toEqual({ star: 2, target: 1000 });
  });
  it('keeps the score thresholds on a level without a task', () => {
    expect(nextGoal({ stars: [1000, 2000] }, { stars: 2, mask: 0 })).toEqual({ star: 3, target: 2000 });
  });
});

describe('skipping a chance', () => {
  it('is offered after eight misses', () => {
    expect(SKIP_MISSES).toBe(8);
  });

  it('is free the first time ever, then costs an ad', () => {
    expect(skipIsFree({ a: { goals: 0 } }, true)).toBe(true);
    expect(skipIsFree({ a: { goals: 0, skipped: true } }, true)).toBe(false);
  });

  it('is free where there are no ads, so a stuck player is never trapped', () => {
    expect(skipIsFree({ a: { goals: 0, skipped: true } }, false)).toBe(true);
  });
});

describe('the store and the boosts', () => {
  const levels = Array.from({ length: 24 }, (_, i) => ({ id: `l${i}` }));
  const save = (done: Record<string, { goals: number; skipped?: boolean }>, veteran = false) => ({ levels: done as never, veteran });

  it('stay hidden until World 1 is done', () => {
    expect(shopOpen(save({ l10: { goals: 3 } }), levels)).toBe(false);
  });

  it('open once the World 1 boss is scored on, or skipped', () => {
    expect(shopOpen(save({ l11: { goals: 1 } }), levels)).toBe(true);
    expect(shopOpen(save({ l11: { goals: 0, skipped: true } }), levels)).toBe(true);
  });

  it('are open to a player of the old campaign', () => {
    expect(shopOpen(save({}, true), levels)).toBe(true);
  });
});

describe("an end screen's next line", () => {
  const gift = { coins: 40 };

  it('points at the next ball first', () => {
    expect(nextLine({ ball: 5, stadium: { chances: 2, name: 'TOWN GROUND' }, gift })).toEqual({ kind: 'ball', stars: 5 });
  });

  it('points at the next stadium once every ball is open', () => {
    expect(nextLine({ ball: null, stadium: { chances: 2, name: 'TOWN GROUND' }, gift })).toEqual({ kind: 'stadium', chances: 2, name: 'TOWN GROUND' });
  });

  it("points at tomorrow's gift when there is nothing else to chase", () => {
    expect(nextLine({ ball: null, stadium: null, gift })).toEqual({ kind: 'gift', gift });
  });
});

describe('chances left to the next stadium', () => {
  const levels = Array.from({ length: 24 }, (_, i) => ({ id: `l${i}` }));

  it('counts the chances of the world still to be done', () => {
    const done = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`l${i}`, { goals: 1, stars: 1 }]));
    expect(chancesLeft({ levels: { ...done, l9: { goals: 0, skipped: true, stars: 0 } } }, levels, 10)).toBe(2);
  });

  it('is nothing in the last world', () => {
    const campaign = Array.from({ length: 54 }, (_, i) => ({ id: `l${i}` }));
    expect(chancesLeft({ levels: {} }, campaign, 14)).toBe(12);
    expect(chancesLeft({ levels: {} }, campaign, 44)).toBeNull();
  });
});
