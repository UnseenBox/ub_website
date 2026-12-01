import { describe, expect, it } from 'vitest';
import { SKINS } from '../ball/Skins';
import { ballIsOpen, nextLockedBall } from './Club';
import { GIFTS, claimGift, giftForMenu, giftToday, giftTomorrow } from './Gifts';
import { starsToNextSkin } from './Progression';

const fresh = { lastDay: '', claimed: 0 };

/** The gifts claimed on `days`, one claim a day. */
function claim(days: readonly string[]) {
  let state = fresh;
  const got = days.map((day) => {
    const gift = giftToday(state, day);
    state = claimGift(state, day);
    return gift;
  });
  return { got, state };
}

const days = (n: number): string[] => Array.from({ length: n }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);

describe('the gift calendar', () => {
  it('gives its seven gifts in order, ending on the gold ball', () => {
    expect(claim(days(7)).got).toEqual([{ coins: 25 }, { coins: 40 }, { boost: 'magnet', count: 1 }, { coins: 60 }, { allBoosts: 1 }, { coins: 80 }, { skin: 'tex-gold' }]);
    expect(GIFTS).toHaveLength(7);
  });

  it('gives nothing a second time in a day', () => {
    const state = claimGift(fresh, '2026-12-01');
    expect(giftToday(state, '2026-12-01')).toBeNull();
    expect(claimGift(state, '2026-12-01')).toEqual(state);
  });

  it('does not start again after missed days', () => {
    const { got } = claim(['2026-12-01', '2026-12-09', '2027-01-15']);
    expect(got).toEqual([GIFTS[0], GIFTS[1], GIFTS[2]]);
  });

  it('pays 150 coins in the ball slot once the first week is over', () => {
    const { got } = claim(days(14));
    expect(got[7]).toEqual({ coins: 25 });
    expect(got[13]).toEqual({ coins: 150 });
  });

  it("always shows tomorrow's gift, before and after today's is claimed", () => {
    expect(giftTomorrow(fresh, '2026-12-01')).toEqual(GIFTS[1]);
    expect(giftTomorrow(claimGift(fresh, '2026-12-01'), '2026-12-01')).toEqual(GIFTS[1]);
  });
});

describe('the BOLA GOLD ball', () => {
  const gold = SKINS.find((s) => s.id === 'tex-gold')!;

  it('is in the list, painted with its own gold picture', () => {
    expect(gold).toMatchObject({ name: 'BOLA GOLD', texture: 'gold' });
  });

  it('is opened by the calendar, never by stars', () => {
    expect(ballIsOpen(gold, 10_000, [])).toBe(false);
    expect(ballIsOpen(gold, 0, ['tex-gold'])).toBe(true);
  });

  it('is never the next ball a club reward or the star count points at', () => {
    const others = SKINS.filter((s) => s.id !== 'tex-gold').map((s) => s.id);
    expect(nextLockedBall(SKINS, 0, others)).toBeNull();
    expect(starsToNextSkin(10_000, SKINS)).toBeNull();
  });
});

describe('the gift on the menu', () => {
  it('waits while the player has never scored: a new player goes straight to the first kick', () => {
    expect(giftForMenu(fresh, '2026-12-01', false)).toBeNull();
  });

  it('greets a returning player once a day', () => {
    expect(giftForMenu(fresh, '2026-12-01', true)).toEqual(GIFTS[0]);
    expect(giftForMenu(claimGift(fresh, '2026-12-01'), '2026-12-01', true)).toBeNull();
  });
});
