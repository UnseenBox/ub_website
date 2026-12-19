/**
 * Where the game keeps its data (progress save, ad offers, "dream seen" flag, sound setting).
 *
 * On CrazyGames the SDK Data Module is the only store (CrazyGames links it to the player's account). Writes are
 * kept in memory and sent to the Data Module at most once every 30 seconds, or at once when it matters (end of a
 * day, a purchase that must not be lost, the tab being hidden or closed). Everywhere else (website, itch, dev)
 * localStorage is used directly, as before.
 *
 * Returning players: the first time a key is missing in the Data Module, the value saved in this browser by an
 * older build is copied over once, so nobody loses their game.
 */
interface DataModule {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear?(): void;
}

const FLUSH_MS = 30_000;
/** Every localStorage key this game has ever used starts with one of these (all save slots, the sound setting). */
const OWN_KEY_PREFIXES = ['dig-and-discover', 'dig-discover'];
/** Left in this tab by "Start over" so the next start erases again, whatever the SDK restores (see `finishFreshStart`). */
const FRESH_KEY = 'dig-and-discover-fresh-start';
const FRESH_HASH = '#fresh-start';

function local(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

class GameStorage {
  private data: DataModule | null = null;
  private readonly pending = new Map<string, string | null>();
  /** What the Data Module holds per key as far as this session knows: an unchanged value is never sent again. */
  private readonly known = new Map<string, string | null>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastFlush = 0;
  private locked = false;

  /** Switches to the CrazyGames Data Module. Only before the game has read anything (see `lock`). */
  useDataModule(data: DataModule | undefined | null): void {
    if (this.locked || !data || typeof data.getItem !== 'function') return;
    this.data = data;
    if (typeof window !== 'undefined') {
      const flush = (): void => this.flush();
      window.addEventListener('pagehide', flush);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flush();
      });
    }
  }

  /** Called when the game starts reading its save: a late SDK must not switch stores in the middle of a session. */
  lock(): void {
    this.locked = true;
  }

  get usingDataModule(): boolean {
    return this.data !== null;
  }

  getItem(key: string): string | null {
    if (this.pending.has(key)) return this.pending.get(key) ?? null;
    if (!this.data) {
      try {
        return local()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    }
    let value: string | null = null;
    try {
      value = this.data.getItem(key);
    } catch {
      value = null;
    }
    if (value !== null && value !== undefined) {
      this.known.set(key, value);
      return value;
    }
    // One-time move of a save made by an earlier build in this browser.
    let old: string | null = null;
    try {
      old = local()?.getItem(key) ?? null;
    } catch {
      old = null;
    }
    if (old !== null) {
      this.pending.set(key, old);
      this.schedule(true);
    }
    return old;
  }

  /** `urgent` sends it to the Data Module now instead of within 30 seconds. */
  setItem(key: string, value: string, urgent = false): void {
    if (!this.data) {
      try {
        local()?.setItem(key, value);
      } catch {
        /* private mode or full storage: progress simply will not persist */
      }
      return;
    }
    if (this.pending.has(key) ? this.pending.get(key) === value : this.known.get(key) === value) return;
    this.pending.set(key, value);
    this.schedule(urgent);
  }

  removeItem(key: string): void {
    try {
      local()?.removeItem(key); // also the old browser copy, or it would be moved back on the next start
    } catch {
      /* nothing to remove */
    }
    if (!this.data) return;
    this.pending.set(key, null);
    this.schedule(true);
  }

  /** "Start over": forgets everything of this game in the Data Module (the caller also clears the browser copies). */
  clearOwn(): void {
    this.pending.clear();
    this.known.clear();
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.data) return;
    try {
      this.data.clear?.();
    } catch {
      /* nothing stored */
    }
  }

  /**
   * "Start over": forgets everything of this game, in the Data Module and in this browser. Nothing is read back
   * afterwards; the caller reloads the page.
   */
  eraseEverything(): void {
    this.clearOwn();
    try {
      const ls = local();
      if (!ls) return;
      const own: string[] = [];
      for (let i = 0; i < ls.length; i++) {
        const key = ls.key(i);
        if (key && OWN_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) own.push(key);
      }
      for (const key of own) ls.removeItem(key);
    } catch {
      /* storage unavailable: there is nothing to erase */
    }
  }

  /**
   * Leaves a note in this tab that the next start must be a brand-new game. The erase above may not have reached
   * the CrazyGames Data Module (or its servers) before the reload; the note makes the next start erase again once
   * the SDK is ready. Session storage first; if that is blocked, the address hash (which a reload keeps).
   */
  markFreshStart(): void {
    try {
      window.sessionStorage.setItem(FRESH_KEY, '1');
      return;
    } catch {
      /* blocked in this frame: use the hash */
    }
    try {
      window.location.hash = FRESH_HASH;
    } catch {
      /* no way to leave a note: the first erase has to do */
    }
  }

  /** Called once at start, after the SDK is ready and before the game reads anything. */
  finishFreshStart(): void {
    let fresh = false;
    try {
      if (window.sessionStorage.getItem(FRESH_KEY) === '1') {
        window.sessionStorage.removeItem(FRESH_KEY);
        fresh = true;
      }
    } catch {
      /* no session storage */
    }
    try {
      if (window.location.hash === FRESH_HASH) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        fresh = true;
      }
    } catch {
      /* no history API */
    }
    if (fresh) this.eraseEverything();
  }

  /** Sends every waiting write now. */
  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.data || this.pending.size === 0) return;
    for (const [key, value] of this.pending) {
      try {
        if (value === null) this.data.removeItem(key);
        else this.data.setItem(key, value);
        this.known.set(key, value);
      } catch {
        /* the Data Module refused (disabled or full): keep playing */
      }
    }
    this.pending.clear();
    this.lastFlush = Date.now();
  }

  private schedule(urgent: boolean): void {
    if (urgent) {
      this.flush();
      return;
    }
    if (this.timer) return;
    const wait = Math.max(1000, FLUSH_MS - (Date.now() - this.lastFlush));
    this.timer = setTimeout(() => this.flush(), wait);
  }
}

export const storage = new GameStorage();
