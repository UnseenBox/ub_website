import { describe, expect, it } from 'vitest';
import { stageDef, type Stage } from '../../data/career';
import { buyTicket, careerNext, dreamRoad, leastStageCoins, playerTitle, storyDue, ticketState } from './Career';
import { chapterStart, isLevelUnlocked, type ProgressLevel, type ProgressRecord } from './Progression';
import { RUSH } from './Rush';

const two = (n: number) => String(n).padStart(2, '0');
/** The 54 chances of the five stages, in order. */
const LEVELS54: ProgressLevel[] = [
  ...Array.from({ length: 12 }, (_, i) => ({ id: `w1-${two(i + 1)}` })),
  ...Array.from({ length: 12 }, (_, i) => ({ id: `w2-${two(i + 1)}` })),
  ...Array.from({ length: 10 }, (_, i) => ({ id: `w3-${two(i + 1)}` })),
  ...Array.from({ length: 10 }, (_, i) => ({ id: `w4-${two(i + 1)}` })),
  ...Array.from({ length: 10 }, (_, i) => ({ id: `w5-${two(i + 1)}` })),
];

/** The first `n` chances scored once each. */
const cleared = (n: number): Record<string, ProgressRecord> => Object.fromEntries(LEVELS54.slice(0, n).map((l) => [l.id, { goals: 1, stars: 1 }]));

describe('the ticket gate', () => {
  it('opens stage 2 only with the boss of stage 1 cleared and the bus ticket bought', () => {
    const done = cleared(12);
    expect(isLevelUnlocked({ levels: done }, LEVELS54, 12)).toBe(false);
    expect(isLevelUnlocked({ levels: done, tickets: [2] }, LEVELS54, 12)).toBe(true);
  });

  it('lets a skipped boss clear its stage', () => {
    const done = { ...cleared(11), 'w1-12': { goals: 0, skipped: true, stars: 0 } };
    expect(ticketState({ levels: done }, LEVELS54, 2)).toBe('buy');
  });
});

describe('buying a ticket', () => {
  it('sells a ticket once, for its price, and only when it can be bought', () => {
    const save = { levels: cleared(12), tickets: [] as number[], coins: 200 };
    expect(buyTicket(save, LEVELS54, 3)).toBe(false);
    expect(buyTicket(save, LEVELS54, 2)).toBe(true);
    expect([save.coins, save.tickets]).toEqual([50, [2]]);
    expect(buyTicket(save, LEVELS54, 2)).toBe(false);
  });

  it('refuses a ticket the coins cannot pay for', () => {
    const save = { levels: cleared(12), tickets: [] as number[], coins: 149 };
    expect(buyTicket(save, LEVELS54, 2)).toBe(false);
    expect(save.coins).toBe(149);
  });
});

describe('where the player goes next', () => {
  it('sends the player to travel when the stage is done and the ticket is not bought', () => {
    expect(careerNext({ levels: cleared(12) }, LEVELS54, 11)).toEqual({ kind: 'travel', stage: 2, ticket: 'BUS TICKET', price: 150 });
    expect(careerNext({ levels: cleared(5) }, LEVELS54, 5)).toEqual({ kind: 'play', index: 5 });
  });

  it('draws the dream road', () => {
    expect(dreamRoad({ levels: cleared(5) }, LEVELS54, 5).map((n) => n.state)).toEqual(['current', 'locked', 'locked', 'locked', 'locked']);
    expect(dreamRoad({ levels: cleared(12) }, LEVELS54, 11).map((n) => n.state)).toEqual(['done', 'next', 'locked', 'locked', 'locked']);
    expect(dreamRoad({ levels: cleared(13), tickets: [2] }, LEVELS54, 13).map((n) => n.state)).toEqual(['done', 'current', 'locked', 'locked', 'locked']);
  });

  it('names the player by the stage, and a champion at the end', () => {
    expect(playerTitle({ levels: {} }, LEVELS54, 0)).toBe('STREET KID');
    expect(playerTitle({ levels: cleared(54), tickets: [2, 3, 4, 5] }, LEVELS54, 53)).toBe('WORLD CHAMPION');
  });
});

describe('the economy', () => {
  it('always pays enough in a stage for the next ticket', () => {
    for (const s of [1, 2, 3, 4] as const) expect(leastStageCoins(s)).toBeGreaterThanOrEqual(stageDef((s + 1) as Stage).ticket!.price);
  });

  it('opens GOAL RUSH before the first ticket is ever needed', () => {
    expect(LEVELS54.findIndex((l) => l.id === RUSH.unlockId)).toBeLessThan(chapterStart(2) - 1);
  });
});

describe('the story card', () => {
  it('is shown once, on the first chance of stages 2 to 5, and never on stage 1', () => {
    expect(storyDue({ story: [] }, 1, true)).toBe(false);
    expect(storyDue({ story: [] }, 2, false)).toBe(false);
    expect(storyDue({ story: [] }, 2, true)).toBe(true);
    expect(storyDue({ story: [2] }, 2, true)).toBe(false);
  });
});
