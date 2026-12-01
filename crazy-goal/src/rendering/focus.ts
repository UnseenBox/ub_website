import type { GameState } from '../core/GameState';

/** Look-ahead of a ball in flight, in seconds of its velocity. */
export const FLIGHT_LEAD = 0.25;
/** While waiting, the view sits this far (of its own height) beyond the kicker, toward the goal. */
export const KICKER_LEAD = 0.25;

/**
 * Where the follow camera wants to look, from what the match is doing. Pure, so it can be tested without a canvas.
 * `kicker` is the spot of the kick in hand: after a pass, the receiver's.
 */
export function focusFor(
  state: GameState,
  kicker: { x: number; y: number },
  ball: { x: number; y: number; vx: number; vy: number },
  goalMouth: { x: number; y: number },
  viewH: number,
): { x: number; y: number } {
  switch (state) {
    case 'flight':
    case 'replay':
      return { x: ball.x + ball.vx * FLIGHT_LEAD, y: ball.y + ball.vy * FLIGHT_LEAD };
    case 'goal':
      return { x: goalMouth.x, y: goalMouth.y };
    // A pass: glide to the man who has it.
    case 'received':
      return { x: kicker.x, y: kicker.y };
    case 'missed':
      return { x: ball.x, y: ball.y };
    default:
      return { x: kicker.x, y: kicker.y - viewH * KICKER_LEAD };
  }
}
