import { describe, expect, it } from 'vitest';
import { completedPercent } from '../progression/Progression';
import { SaveManager } from './SaveManager';

describe('the save in a store of its own', () => {
  it('reads and writes the progress through the store it is given', () => {
    const map = new Map([['crazy-goal-save', JSON.stringify({ version: 4, coins: 77 })]]);
    const save = new SaveManager({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) });
    expect(save.data.coins).toBe(77);
    save.data.coins = 90;
    save.save();
    expect(JSON.parse(map.get('crazy-goal-save')!).coins).toBe(90);
  });
});

describe('how far through the career a player is', () => {
  const levels = Array.from({ length: 54 }, (_, i) => ({ id: `l${i}` }));

  it('counts the chances scored or skipped, in whole percent', () => {
    expect(completedPercent({}, levels)).toBe(0);
    expect(completedPercent({ l0: { goals: 1 }, l1: { goals: 0, skipped: true }, l2: { goals: 0 } }, levels)).toBe(3);
    expect(completedPercent(Object.fromEntries(levels.map((l) => [l.id, { goals: 2 }])), levels)).toBe(100);
  });

  it('never calls the career finished one chance short', () => {
    expect(completedPercent(Object.fromEntries(levels.slice(1).map((l) => [l.id, { goals: 1 }])), levels)).toBe(98);
    expect(completedPercent({}, [])).toBe(0);
  });
});
