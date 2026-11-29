import type { GameState } from './GameState';

/** The mode a shot is played in: the career, GOAL RUSH or MATCHDAY. */
export type RetryMode = 'campaign' | 'rush' | 'matchday';

/** `ignore`: nothing. `advance`: the missed try is over, so move on. `forfeit`: a try in progress is lost. `reset`: start the chance again. */
export type RetryAction = 'ignore' | 'advance' | 'forfeit' | 'reset';

/**
 * What R, a tap after a miss and pause RESTART do. In a run or a match each chance has a fixed number of tries, and a
 * miss spends one. Starting over on a chance already begun therefore spends one too: it is never a free replay, and a
 * goal card never replays its own chance, since that would count the same goal twice.
 */
export function retryAction(state: GameState, mode: RetryMode, fresh: boolean): RetryAction {
  if (state === 'menu') return 'ignore';
  if (mode === 'campaign') return 'reset';
  if (state === 'missed') return 'advance';
  if (state === 'goal' || state === 'replay') return 'ignore';
  if (state === 'flight' || state === 'received') return 'forfeit';
  // Ready or aiming: nothing is spent on a chance nobody has kicked yet.
  return fresh ? 'reset' : 'forfeit';
}

/**
 * The pause key cannot cover an end card (RUN OVER, FULL TIME): the run or the match is over, and the card is its last
 * word. Pausing over it used to leave a dead pitch behind the pause card.
 */
export const endCardUp = (rush: { over: boolean } | null, matchday: { over: boolean } | null): boolean => rush?.over === true || matchday?.over === true;
