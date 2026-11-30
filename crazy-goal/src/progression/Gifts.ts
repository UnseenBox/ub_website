import type { Boost } from '../abilities/Cards';

/**
 * The gift calendar: one gift for each day the player visits. Missing days costs nothing: the next visit gets the next
 * gift. The seventh is the BOLA GOLD ball, which comes from nowhere else; from the second week its day pays coins.
 */
export type Gift = { coins: number } | { boost: Boost; count: number } | { allBoosts: 1 } | { skin: string };

export const GIFTS: readonly Gift[] = [{ coins: 25 }, { coins: 40 }, { boost: 'magnet', count: 1 }, { coins: 60 }, { allBoosts: 1 }, { coins: 80 }, { skin: 'tex-gold' }];

/** What the ball's day pays once the ball has been given. */
const REPEAT_COINS = 150;

export interface GiftState {
  /** The last day a gift was claimed, or ''. */
  lastDay: string;
  /** Gifts claimed so far. */
  claimed: number;
}

/** The gift number `n`, counted from 0. */
function giftAt(n: number): Gift {
  const gift = GIFTS[n % GIFTS.length];
  return n >= GIFTS.length && 'skin' in gift ? { coins: REPEAT_COINS } : gift;
}

export const giftToday = (state: GiftState, day: string): Gift | null => (state.lastDay === day ? null : giftAt(state.claimed));

export const claimGift = (state: GiftState, day: string): GiftState => (state.lastDay === day ? state : { lastDay: day, claimed: state.claimed + 1 });

/** The gift of the visit after today's. */
export const giftTomorrow = (state: GiftState, day: string): Gift => giftAt(state.lastDay === day ? state.claimed : state.claimed + 1);

/** The gift the menu greets with: none for a player who has never scored, who is on the way to a first kick. */
export const giftForMenu = (state: GiftState, day: string, everScored: boolean): Gift | null => (everScored ? giftToday(state, day) : null);
