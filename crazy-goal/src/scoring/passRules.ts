import type { PassFact } from '../core/Chance';

/** A lofted pass this long or longer is a long ball (12 m). */
export const LONG_BALL = 480;

export const isLongBall = (p: PassFact): boolean => p.air && p.distance >= LONG_BALL;

/** A pass that comes straight back to the man who played it. */
export const hasOneTwo = (passes: readonly PassFact[]): boolean => passes.some((p, i) => i > 0 && passes[i - 1].from === p.to && passes[i - 1].to === p.from);
