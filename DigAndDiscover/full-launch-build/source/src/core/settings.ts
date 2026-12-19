import { storage } from './storage';

/**
 * Player settings that are not part of the run (they survive "Start over" only as long as storage does).
 * Sound lives in Sfx (its own key, older than this module).
 */
export type ScrollMode = 'follow' | 'gentle' | 'off';

export interface PlayerSettings {
  /** How the dig view follows the hole: always, only near the bottom edge, or never (the player scrolls). */
  scroll: ScrollMode;
  /** A short buzz on every hit (phones that support it; iPhones ignore it). */
  vibrate: boolean;
  /** The last "What's new" version the player has seen. */
  seenVersion: string;
}

const KEY = 'dig-and-discover-settings';
const DEFAULTS: PlayerSettings = { scroll: 'follow', vibrate: true, seenVersion: '' };
const SCROLL_MODES: readonly ScrollMode[] = ['follow', 'gentle', 'off'];

function read(): PlayerSettings {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const data = JSON.parse(raw) as Partial<PlayerSettings>;
    return {
      scroll: SCROLL_MODES.includes(data.scroll as ScrollMode) ? (data.scroll as ScrollMode) : DEFAULTS.scroll,
      vibrate: typeof data.vibrate === 'boolean' ? data.vibrate : DEFAULTS.vibrate,
      seenVersion: typeof data.seenVersion === 'string' ? data.seenVersion : '',
    };
  } catch {
    return { ...DEFAULTS };
  }
}

class Settings {
  private data: PlayerSettings | null = null;

  /** Read lazily: the storage may only switch to the CrazyGames Data Module after this module is imported. */
  private get d(): PlayerSettings {
    if (!this.data) this.data = read();
    return this.data;
  }

  get scroll(): ScrollMode {
    return this.d.scroll;
  }

  get vibrate(): boolean {
    return this.d.vibrate;
  }

  get seenVersion(): string {
    return this.d.seenVersion;
  }

  set(patch: Partial<PlayerSettings>, urgent = false): void {
    this.data = { ...this.d, ...patch };
    storage.setItem(KEY, JSON.stringify(this.data), urgent);
  }

  /** The next auto-scroll mode (the settings card cycles through them). */
  nextScroll(): ScrollMode {
    return SCROLL_MODES[(SCROLL_MODES.indexOf(this.scroll) + 1) % SCROLL_MODES.length];
  }
}

export const settings = new Settings();

/** A short buzz (Android phones; iPhones and desktops ignore it). */
export function buzz(ms: number): void {
  if (!settings.vibrate) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(ms);
  } catch {
    /* not allowed in this frame */
  }
}
