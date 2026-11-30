/**
 * On a phone a match is drawn between control bars, not under floating controls: the abilities, coins and pause sit in a
 * bar above the pitch and the kick controls in a bar below it (side columns when the phone is on its side), so nothing
 * covers the pitch, the players or the ball. The same screen sizes are written in ui/phone.css (a test keeps them equal).
 */
export const PORTRAIT_BARS = '(max-aspect-ratio: 4/5) and (max-width: 600px)';
/** A phone on its side. A short desktop window (played with a mouse) keeps the desktop layout. */
export const LANDSCAPE_BARS = '(orientation: landscape) and (max-height: 500px) and (pointer: coarse)';

/** True when this screen draws a match between control bars. */
export const phoneBars = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(`${PORTRAIT_BARS}, ${LANDSCAPE_BARS}`).matches;

/**
 * Portrait solo play: the strips of the canvas (CSS pixels, from its height) the pitch is fitted between. With bars only
 * the score strip drawn on the canvas needs room; without them the strips are where the floating controls sit.
 */
export function soloPads(height: number, bars: boolean): { top: number; bottom: number } {
  return bars ? { top: Math.max(72, height * 0.12), bottom: 14 } : { top: Math.max(100, height * 0.15), bottom: Math.max(158, height * 0.24) };
}
