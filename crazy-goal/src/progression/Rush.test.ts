import { describe, expect, it } from 'vitest';
import { RUSH_POOL } from '../../data/levels/rushPool';
import { newRushRun, rushContinue, rushDifficulty, rushGoal, rushMiss, rushSeed, rushUnlocked } from './Rush';

const missed = (times: number) => Array.from({ length: times }).reduce<ReturnType<typeof newRushRun>>((r) => rushMiss(r), newRushRun(1));

describe('GOAL RUSH', () => {
  it('opens once chance 1-6 is done: scored, skipped, or passed by a veteran', () => {
    const levels = Array.from({ length: 24 }, (_, i) => ({ id: `w1-${String(i + 1).padStart(2, '0')}` }));
    const save = (done: Record<string, { goals: number; skipped?: boolean }>, veteran = false) => ({ levels: done as never, veteran });
    expect(rushUnlocked(save({ 'w1-05': { goals: 1 } }), levels)).toBe(false);
    expect(rushUnlocked(save({ 'w1-06': { goals: 1 } }), levels)).toBe(true);
    expect(rushUnlocked(save({ 'w1-06': { goals: 0, skipped: true } }), levels)).toBe(true);
    expect(rushUnlocked(save({}, true), levels)).toBe(true);
  });

  it('starts with three lives and ends on the third miss', () => {
    expect(newRushRun(5)).toEqual({ seed: 5, lives: 3, goals: 0, coins: 0, continued: false, over: false });
    expect(missed(2)).toMatchObject({ lives: 1, over: false });
    expect(missed(3)).toMatchObject({ lives: 0, over: true });
  });

  it('gives one more life once in a run, and only when the run has ended', () => {
    expect(rushContinue(newRushRun(1))).toEqual(newRushRun(1));
    const back = rushContinue(missed(3));
    expect(back).toMatchObject({ lives: 1, over: false, continued: true });
    const again = rushContinue(rushMiss(back));
    expect(again).toMatchObject({ lives: 0, over: true });
  });

  it('pays two coins a goal and ten more on every fifth', () => {
    let run = newRushRun(1);
    const paid: number[] = [];
    for (let i = 0; i < 15; i++) {
      const next = rushGoal(run);
      paid.push(next.coins - run.coins);
      run = next;
    }
    expect(paid).toEqual([2, 2, 2, 2, 12, 2, 2, 2, 2, 12, 2, 2, 2, 2, 12]);
    expect(run).toMatchObject({ goals: 15, coins: 60 });
  });

  it('gets harder after five goals and again after fifteen', () => {
    expect([0, 4, 5, 14, 15, 40].map(rushDifficulty)).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it('deals the same chance for the same run, always one the pool has proved', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const goals of [0, 4, 5, 15, 30]) {
        const run = { ...newRushRun(seed), goals };
        expect(RUSH_POOL[rushDifficulty(goals)]).toContain(rushSeed(run));
        expect(rushSeed(run)).toBe(rushSeed({ ...run }));
      }
    }
  });

  it('moves on to another chance after a miss: each is one try', () => {
    const runs = Array.from({ length: 20 }, (_, i) => newRushRun(i + 1));
    expect(runs.filter((r) => rushSeed(rushMiss(r)) !== rushSeed(r)).length).toBeGreaterThanOrEqual(18);
  });
});
