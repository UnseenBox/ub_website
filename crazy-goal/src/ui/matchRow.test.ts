import { describe, expect, it } from 'vitest';
import type { Game } from '../core/Game';
import { matchRow } from './matchRow';

/** Only the parts of the game the row reads. */
const game = (over: Record<string, unknown> = {}): Game =>
  ({
    state: 'ready',
    shotRule: 'free',
    rush: null,
    matchday: null,
    duel: { active: false },
    level: { index: 4, def: { stars: [2400, 2400], task: undefined } },
    record: { stars: 1, mask: 1 },
    chance: { touches: 3, touchesLeft: 2 },
    guideDef: () => null,
    ...over,
  }) as unknown as Game;

describe('the score row of a match', () => {
  it('shows what each star needs, with the first one still to win lit, and the kicks left', () => {
    const row = matchRow(game())!;
    expect(row.targets!.map((t) => [t.stars, t.won, t.next])).toEqual([
      [1, true, false],
      [2, false, true],
      [3, false, false],
    ]);
    expect(row.targets![0].label).toBe('GOAL');
    expect(row.run).toBeNull();
    expect(row.kicks).toEqual({ total: 3, left: 2 });
  });

  it('hides the targets during a lesson and the kicks of a one-kick chance', () => {
    expect(matchRow(game({ guideDef: () => ({}), chance: { touches: 1, touchesLeft: 1 } }))).toBeNull();
  });

  it('drops the kicks while a goal is being celebrated', () => {
    expect(matchRow(game({ state: 'goal' }))!.kicks).toBeNull();
  });

  it('shows nothing on the menu or in a duel', () => {
    expect(matchRow(game({ state: 'menu' }))).toBeNull();
    expect(matchRow(game({ shotRule: 'single' }))).toBeNull();
  });

  it('shows the lives and score of a GOAL RUSH run instead of the targets', () => {
    const row = matchRow(game({ rush: { over: false, lives: 2, goals: 5 }, level: { index: -1, def: { stars: [1, 1] } } }))!;
    expect(row.targets).toBeNull();
    expect(row.run).toEqual({ balls: 3, left: 2, label: 'GOALS 5' });
  });
});
