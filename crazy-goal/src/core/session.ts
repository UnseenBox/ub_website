import { STORE } from '../edition';

/**
 * Per-tab session memory. A reload (the player's own, the language-change boot, the
 * portal's Arabic switch) starts the page again; without this, every reload would
 * dump the player back on the title card. sessionStorage survives same-tab reloads
 * and dies with the tab, so fresh visits carry none (see firstScreen).
 */
export type SessionScreen = 'menu' | 'levels' | 'game' | 'pause';

export interface SessionSnapshot {
  screen: SessionScreen;
  /** Level index last played; 0 when the player was on the menu. */
  level: number;
}

/** Where a page load starts: straight into play from the title card, on the title card, on the level list, or back in a match. */
export type FirstScreen = 'play' | 'menu' | 'levels' | 'game';

/**
 * A player who was in a match or on the level list goes back there. Otherwise the title card is next, except for
 * someone who has never scored: they go straight into play, with no menu to click through.
 */
export function firstScreen(snapshot: SessionSnapshot | null, everScored: boolean): FirstScreen {
  if (!snapshot || snapshot.screen === 'menu') return everScored ? 'menu' : 'play';
  return snapshot.screen === 'levels' ? 'levels' : 'game';
}

const KEY = `${STORE}session`;
const SCREENS: readonly string[] = ['menu', 'levels', 'game', 'pause'];

export function saveSession(snapshot: SessionSnapshot): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    /* private mode: resume just doesn't happen */
  }
}

export function loadSession(): SessionSnapshot | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { screen?: unknown; level?: unknown };
    if (typeof parsed.screen !== 'string' || !SCREENS.includes(parsed.screen)) return null;
    const level = parsed.level;
    if (typeof level !== 'number' || !Number.isInteger(level) || level < 0) return null;
    return { screen: parsed.screen as SessionScreen, level };
  } catch {
    return null;
  }
}
