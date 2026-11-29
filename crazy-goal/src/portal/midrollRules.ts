/** When a midgame break may run. Times are in milliseconds; `lastAd` is 0 before the first ad of the visit. */

/** A new visitor is left alone this long: the first minutes decide whether they stay. */
const SETTLE_IN = 180_000;
/** The least time between breaks, as CrazyGames asks. */
export const MIDROLL_COOLDOWN = 180_000;

export const midrollAllowed = (now: number, sessionStart: number, lastAd: number): boolean => now - sessionStart >= SETTLE_IN && (lastAd === 0 || now - lastAd >= MIDROLL_COOLDOWN);
