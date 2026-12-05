/**
 * Which game this build is. The same sources make BOLA KINGS and SNEAKY FLICK, the museum heist
 * (`--mode sneaky`, see .env.sneaky). The two can live on one website, so each keeps its own storage.
 */
export const SNEAKY: boolean = import.meta.env.VITE_EDITION === 'sneaky';

/** The start of every localStorage key this build writes. */
export const STORE: string = SNEAKY ? 'sneaky-flick-' : 'crazy-goal-';
