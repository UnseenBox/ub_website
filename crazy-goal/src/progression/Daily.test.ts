import { describe, expect, it } from 'vitest';
import { RUSH_POOL } from '../../data/levels/rushPool';
import { awayGoals, dayKey, liveStreak, matchGoal, matchMiss, matchdayFor, newMatch, nextDay, settleMatchday } from './Daily';

const week = Array.from({ length: 7 }, (_, i) => `2026-12-0${i + 1}`);
const fresh = { lastDay: '', streak: 0 };

describe('dayKey', () => {
  it('is the date in UTC, whatever the clock on the wall says', () => {
    expect(dayKey(new Date('2026-12-01T23:30:00-05:00'))).toBe('2026-12-02');
    expect(dayKey(new Date('2026-12-02T00:00:00Z'))).toBe('2026-12-02');
  });

  it('steps to the next day across a month and a year', () => {
    expect(nextDay('2026-11-30')).toBe('2026-12-01');
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
  });
});

describe('matchdayFor', () => {
  it('is the same match for everyone on the same day', () => {
    expect(matchdayFor('2026-12-01')).toEqual(matchdayFor('2026-12-01'));
  });

  it('changes from day to day', () => {
    expect(new Set(week.map((d) => JSON.stringify(matchdayFor(d).seeds))).size).toBe(7);
    expect(new Set(week.map((d) => matchdayFor(d).club)).size).toBeGreaterThan(2);
  });

  it('is three different proved chances against a club that is not yours', () => {
    for (const day of week) {
      const { seeds, club } = matchdayFor(day);
      expect(new Set(seeds).size).toBe(3);
      for (const seed of seeds) expect(RUSH_POOL[2]).toContain(seed);
      expect(club).not.toBe('kora');
    }
  });
});

describe('settleMatchday', () => {
  it('pays a win and starts the streak', () => {
    expect(settleMatchday(fresh, '2026-12-01', 2)).toEqual({ state: { lastDay: '2026-12-01', streak: 1 }, coins: 60, won: true });
  });

  it('pays a little for a loss, and the day still counts', () => {
    expect(settleMatchday({ lastDay: '2026-11-30', streak: 3 }, '2026-12-01', 1)).toEqual({ state: { lastDay: '2026-12-01', streak: 4 }, coins: 15, won: false });
  });

  it('pays nothing for a second go on the same day', () => {
    const played = { lastDay: '2026-12-01', streak: 2 };
    expect(settleMatchday(played, '2026-12-01', 3)).toEqual({ state: played, coins: 0, won: true });
  });

  it('grows the streak on days in a row, and a win with it', () => {
    let state = fresh;
    const paid = week.slice(0, 3).map((day) => {
      const result = settleMatchday(state, day, 3);
      state = result.state;
      return result.coins;
    });
    expect(paid).toEqual([60, 70, 80]);
    expect(state.streak).toBe(3);
  });

  it('starts the streak again after a day off', () => {
    expect(settleMatchday({ lastDay: '2026-12-01', streak: 6 }, '2026-12-03', 2)).toMatchObject({ state: { streak: 1 }, coins: 60 });
  });

  it('never pays more than 150', () => {
    expect(settleMatchday({ lastDay: '2026-12-01', streak: 30 }, '2026-12-02', 3).coins).toBe(150);
  });
});

describe('a match as it is played', () => {
  const start = newMatch('2026-12-01');

  it('is three chances of two tries each', () => {
    expect(start).toEqual({ day: '2026-12-01', chance: 0, tries: 2, goals: 0, over: false });
    expect(matchMiss(start)).toMatchObject({ chance: 0, tries: 1 });
    expect(matchMiss(matchMiss(start))).toMatchObject({ chance: 1, tries: 2, goals: 0 });
  });

  it('moves on at once after a goal', () => {
    expect(matchGoal(matchMiss(start))).toMatchObject({ chance: 1, tries: 2, goals: 1, over: false });
  });

  it('ends after the third chance, whatever happened on it', () => {
    const won = matchGoal(matchGoal(matchGoal(start)));
    expect(won).toMatchObject({ chance: 3, goals: 3, over: true });
    const lost = Array.from({ length: 6 }).reduce<typeof start>((m) => matchMiss(m), start);
    expect(lost).toMatchObject({ chance: 3, goals: 0, over: true });
  });

  it('counts nothing once it is over', () => {
    const over = matchGoal(matchGoal(matchGoal(start)));
    expect(matchGoal(over)).toEqual(over);
    expect(matchMiss(over)).toEqual(over);
  });

  it('keeps the score as their goal for each chance lost', () => {
    expect(awayGoals(matchGoal(matchMiss(matchMiss(start))))).toBe(1);
    expect(awayGoals(start)).toBe(0);
  });
});

describe('the streak the menu shows', () => {
  it('is alive on the day of the last match and the day after, and gone later', () => {
    const state = { lastDay: '2026-12-01', streak: 4 };
    expect(['2026-12-01', '2026-12-02', '2026-12-03'].map((day) => liveStreak(state, day))).toEqual([4, 4, 0]);
    expect(liveStreak({ lastDay: '', streak: 0 }, '2026-12-01')).toBe(0);
  });
});
