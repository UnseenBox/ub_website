import type { Tier } from '../levels/LevelDefinition';

/** How big and busy the stadium round a pitch tier is. Pure data; StadiumArt turns it into paint. */
export interface StandsSpec {
  /** Decks of seating, one above the other. */
  rings: number;
  /** A roof over the stands. */
  roof: boolean;
  /** Big screens in the stands. */
  screens: number;
  /** How full the stands are, 0 to 1. */
  crowd: number;
  /** Floodlight masts. */
  floodlights: number;
  /** Figures beside the pitch: photographers, ball boys, a coach, subs. */
  life: number;
}

/**
 * Tier 1 is the legacy look: StadiumArt draws the old stands for it and ignores these numbers. For tiers 2 to 5
 * the numbers are additions on top of the old stadium (extra decks, lamps and screens, more rows), not totals.
 */
const STANDS: Readonly<Record<Tier, StandsSpec>> = {
  1: { rings: 1, roof: false, screens: 0, crowd: 0.35, floodlights: 0, life: 2 },
  2: { rings: 2, roof: false, screens: 1, crowd: 0.55, floodlights: 2, life: 4 },
  3: { rings: 3, roof: false, screens: 2, crowd: 0.75, floodlights: 4, life: 6 },
  4: { rings: 3, roof: true, screens: 2, crowd: 0.9, floodlights: 4, life: 8 },
  5: { rings: 4, roof: true, screens: 4, crowd: 1, floodlights: 6, life: 10 },
};

export function standsFor(tier: Tier): StandsSpec {
  return STANDS[tier];
}
