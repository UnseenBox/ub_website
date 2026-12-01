// A phone held upright only shows "rotate to landscape" (see index.html), so no battle may
// start or carry on behind that screen. The rule lives here, apart from the scene.

/** The very question the page's rotate screen is shown by. */
export const UPRIGHT_QUERY = '(orientation: portrait) and (pointer: coarse)';

export interface BattleState {
  over: boolean;
  /** Already behind a pause or armory screen (or held). */
  paused: boolean;
  /** Held by this rule, waiting for the phone to be turned. */
  held: boolean;
  /** The first wave has been called. */
  begun: boolean;
}

/** What a battle does when the phone is turned upright (true) or back (false). */
export function onTurn(upright: boolean, s: BattleState): 'hold' | 'pause' | 'release' | 'none' {
  if (!upright) return s.held ? 'release' : 'none';
  if (s.over || s.paused || s.held) return 'none';
  // Before the first wave nothing is lost by waiting; in a fight the pause menu waits for them.
  return s.begun ? 'pause' : 'hold';
}

export interface MediaLike {
  readonly matches: boolean;
  addEventListener(type: 'change', fn: () => void): void;
  removeEventListener(type: 'change', fn: () => void): void;
}

/** Follows the phone's turning; `upright` is how it is held now. */
export function watchUpright(media: MediaLike, onChange: (upright: boolean) => void): { readonly upright: boolean; stop(): void } {
  const heard = (): void => onChange(media.matches);
  media.addEventListener('change', heard);
  return {
    get upright() {
      return media.matches;
    },
    stop: () => media.removeEventListener('change', heard),
  };
}
