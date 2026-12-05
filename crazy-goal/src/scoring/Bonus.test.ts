import { describe, expect, it } from 'vitest';
import { BONUS_COINS, BONUS_IDS, BONUS_OBJECTIVES, bonusMet } from './Bonus';
import { pass, shot } from './shot.fixture';

describe('chance tasks', () => {
  const met = (id: Parameters<typeof bonusMet>[0], r: Parameters<typeof shot>[0]) => bonusMet(id, shot(r));

  it('staying unseen', () => {
    expect(met('unseen', { spotted: false })).toBe(true);
    expect(met('unseen', { spotted: true })).toBe(false);
  });

  it('a long ball and a through ball', () => {
    expect(met('long-ball', { passes: [pass(0, 1, { air: true, distance: 500 })] })).toBe(true);
    expect(met('long-ball', { passes: [pass(0, 1, { distance: 900 })] })).toBe(false);
    expect(met('through-ball', { passes: [pass(0, 1, { runner: true })] })).toBe(true);
    expect(met('through-ball', { passes: [pass(0, 1)] })).toBe(false);
  });

  it('a one-two and using every teammate', () => {
    expect(met('one-two', { passes: [pass(0, 1), pass(1, 0)] })).toBe(true);
    expect(met('one-two', { passes: [pass(0, 1), pass(1, 2)] })).toBe(false);
    expect(met('every-mate', { matesTotal: 2, passes: [pass(0, 2), pass(2, 1)] })).toBe(true);
    expect(met('every-mate', { matesTotal: 2, passes: [pass(0, 1), pass(1, 0)] })).toBe(false);
    expect(met('every-mate', { matesTotal: 0 })).toBe(false);
  });

  it('solo, clean and off a defender', () => {
    expect(met('solo', { firstKick: true })).toBe(true);
    expect(met('solo', { firstKick: false })).toBe(false);
    expect(met('clean', { rivalTouches: 0 })).toBe(true);
    expect(met('clean', { rivalTouches: 1 })).toBe(false);
    expect(met('off-rival', { touched: { rival: 1 } })).toBe(true);
    expect(met('off-rival', {})).toBe(false);
  });

  it('over the keeper, off a board to a mate, through fire, off a drum', () => {
    expect(met('lob-keeper', { overKeeper: true })).toBe(true);
    expect(met('lob-keeper', {})).toBe(false);
    expect(met('bank-pass', { passes: [pass(0, 1, { bounces: 1 })] })).toBe(true);
    expect(met('bank-pass', { passes: [pass(0, 1)] })).toBe(false);
    expect(met('fire', { did: new Set(['burn']) })).toBe(true);
    expect(met('fire', {})).toBe(false);
    expect(met('drum', { did: new Set(['bumper']) })).toBe(true);
    expect(met('drum', {})).toBe(false);
  });
});

describe('bonus objectives', () => {
  it('a miss never meets an objective', () => {
    for (const id of BONUS_IDS) expect(bonusMet(id, shot({ goal: false, bounces: 9, maxHeight: 99, turned: 9 }))).toBe(false);
  });

  it('two bounces, an air shot and a bend are each met by their own fact', () => {
    expect(bonusMet('two-bounces', shot({ bounces: 1 }))).toBe(false);
    expect(bonusMet('two-bounces', shot({ bounces: 2 }))).toBe(true);
    expect(bonusMet('air-shot', shot({ maxHeight: 20 }))).toBe(false);
    expect(bonusMet('air-shot', shot({ maxHeight: 40 }))).toBe(true);
    expect(bonusMet('bend-in', shot({ turned: 0.2 }))).toBe(false);
    expect(bonusMet('bend-in', shot({ turned: 0.5 }))).toBe(true);
  });

  it('a street objective is met by touching that thing, or by the mechanic doing its work', () => {
    expect(bonusMet('post', shot({ touched: { post: 1 } }))).toBe(true);
    expect(bonusMet('post', shot())).toBe(false);
    expect(bonusMet('taxi', shot({ touched: { car: 2 } }))).toBe(true);
    expect(bonusMet('bumper', shot({ did: new Set(['bumper']) }))).toBe(true);
    expect(bonusMet('tyre', shot({ did: new Set(['boing']) }))).toBe(true);
    expect(bonusMet('wind', shot({ did: new Set(['bumper']) }))).toBe(false);
  });

  it('a rocket is a goal scored above the rocket speed', () => {
    expect(bonusMet('rocket', shot({ entrySpeed: 900 }))).toBe(false);
    expect(bonusMet('rocket', shot({ entrySpeed: 1100 }))).toBe(true);
  });

  it('every objective has a label, and no two share one', () => {
    const labels = BONUS_IDS.map((id) => BONUS_OBJECTIVES[id].label);
    expect(labels.every((l) => l.length > 0)).toBe(true);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('a bonus pays 25 coins', () => {
    expect(BONUS_COINS).toBe(25);
  });
});
