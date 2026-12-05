import { STORE } from '../edition';
import { BOOST_COSTS } from '../abilities/Cards';
import type { Game } from '../core/Game';
import { SAVE_KEY, type KeyStore } from '../save/SaveManager';
import { midrollAllowed } from './midrollRules';

/** The store portal this build targets: '' (unseenbox and other portals), 'crazygames', 'y8'. */
export const PORTAL: string = import.meta.env.VITE_PORTAL ?? '';
export const isCrazyGames = PORTAL === 'crazygames';
export const isY8 = PORTAL === 'y8';
/** Any hosted-portal build: no duels (their server lives on unseenbox.com). */
export const isPortal = isCrazyGames || isY8;
/** Ad breaks and rewarded ads are offered only when the build switches them on. */
const ADS_ON: boolean = import.meta.env.VITE_ADS === 'on';

const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
const Y8_SDK_URL = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js';
/** From the Y8 Developer Portal (game > SDK Initialization). The App ID turns the SDK on; the Game ID turns ads on. */
const Y8_APP_ID: string = import.meta.env.VITE_Y8_APP_ID ?? '';
const Y8_GAME_ID: string = import.meta.env.VITE_Y8_GAME_ID ?? '';
/** How long a Y8 ad request may stay silent (no beforeAd, no beforeReward, no adBreakDone) before the game carries on. */
const Y8_AD_SILENCE = 5000;
/** Once a rewarded ad reports ready, how long it may take to actually start. */
const Y8_AD_LOAD = 20000;
/** The SDK throttles gameplay calls that come closer together than this (ms): it logs them as errors. */
const GAMEPLAY_GAP_MS = 1000;
/** How long boot waits for the SDK before playing on without it. */
const SDK_TIMEOUT = 3000;
/**
 * CrazyGames builds have the SDK in place from the page's own script tag. This is how long to wait for the
 * fallback fetch before starting to watch for it, and how long the watch goes on (once a second).
 */
const CG_SDK_TIMEOUT = 15000;
const CG_SDK_WATCH_SECONDS = 30;
/** Seconds between rewarded-ad offers. */
const REWARD_COOLDOWN = 90;
const REWARD_KEY = 'crazy-goal-rewarded-at';
const LOCALE_KEY = 'crazygames-locale-applied';
/** Levels (0 based) that must be finished before the first midgame break. */
const MIDROLL_MIN_LEVEL = 2;

interface AdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

interface CrazySdk {
  init(): Promise<unknown>;
  readonly environment: string;
  readonly game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    readonly settings?: { readonly muteAudio?: unknown } | null;
    addSettingsChangeListener?(fn: () => void): void;
    reportGameCompletedPercentage?(percent: number): void;
    setGameContext?(context: Readonly<Record<string, string | number>>): void;
  };
  /** The Data module: the same calls as localStorage, saved to the player's CrazyGames account. */
  readonly data?: KeyStore;
  readonly ad: {
    requestAd(type: 'midgame' | 'rewarded', callbacks?: AdCallbacks): void;
  };
  readonly user?: {
    readonly systemInfo?: { readonly locale?: unknown } | null;
  };
}

interface Y8AdBreak {
  type: 'next' | 'reward';
  name: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  adBreakDone?: (info: { breakStatus?: string }) => void;
  beforeReward?: (showAd: () => void) => void;
  adViewed?: () => void;
  adDismissed?: () => void;
}

interface Y8Sdk {
  init(app: { appId: string; autoLogin?: boolean }, ads?: { gameId: string; preloadAdBreaks?: string; sound?: string; onReady?: () => void }): void;
  showAd(options: Y8AdBreak): Promise<unknown>;
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazySdk };
    y8?: { sdk(): Y8Sdk; emitReadyEvent?: () => void };
  }
}

const loadScript = (url: string, timeout: number): Promise<void> =>
  new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    const timer = window.setTimeout(() => reject(new Error('sdk timeout')), timeout);
    tag.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    tag.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('sdk failed'));
    };
    tag.src = url;
    document.head.append(tag);
  });

/**
 * The CrazyGames SDK, kept at arm's length. Everything here is a no-op unless the
 * SDK loaded and reports a live environment, so the same build runs on itch.io,
 * portals and file previews with zero behaviour change. Ads only ever run in
 * solo free play, never in a duel, and never while the ball is live.
 */
export class Portal {
  private sdk: CrazySdk | null = null;
  /** The Y8 SDK, once initialised with this game's App ID (Y8 builds only). */
  private y8: Y8Sdk | null = null;
  /** Y8 ads need the Game ID on top of the App ID. */
  private y8Ads = false;
  private playing = false;
  /** What the SDK was last told about play, and when (a gameplay call waits for the gap after the last one). */
  private sentPlaying = false;
  private sentAt = 0;
  private gameplayTimer = 0;
  private adOpen = false;
  private heldMuted = false;
  private loading = false;
  private ready = false;
  /** When this visit began, and when its last ad of any kind ran (0: none yet), in milliseconds. */
  private readonly sessionStart = Date.now();
  private lastAd = 0;
  /** Set once the audio manager asks to be told about the platform's own mute toggle. */
  private muteWatcher: ((muted: boolean) => void) | null = null;
  /** Waiting for the first gameplayStart (see onFirstGameplayStart). */
  private firstPlay: (() => void) | null = null;
  /** The furthest career percentage told to the portal, -1 before the first. */
  private reported = -1;

  /** Boots the SDK in the background; never blocks the game. */
  async init(): Promise<void> {
    // Other portals and local builds should not download a third-party SDK at all.
    if (isY8) return this.initY8();
    if (!isCrazyGames) return;
    try {
      // The build's script tag normally has the SDK in place already. Only when it is missing do we fetch it here.
      let sdk = window.CrazyGames?.SDK ?? null;
      if (!sdk) {
        try {
          await loadScript(SDK_URL, CG_SDK_TIMEOUT);
        } catch {
          /* too slow or blocked: the watch below takes over */
        }
        sdk = window.CrazyGames?.SDK ?? null;
      }
      // Still missing (a slow phone): keep looking for a while, rather than giving up for the whole session.
      if (!sdk) sdk = await this.watchForSdk();
      if (!sdk) return;
      await this.attach(sdk);
    } catch {
      this.sdk = null;
    }
  }

  /** Looks for the SDK once a second, for a while after boot. Returns it, or null when it never shows up. */
  private async watchForSdk(): Promise<CrazySdk | null> {
    for (let i = 0; i < CG_SDK_WATCH_SECONDS; i++) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 1000));
      const sdk = window.CrazyGames?.SDK;
      if (sdk) return sdk;
    }
    return null;
  }

  /**
   * Starts the SDK and hands it the lifecycle signals the game has already sent, so a late start loses nothing.
   */
  private async attach(sdk: CrazySdk): Promise<void> {
    await sdk.init();
    // Every call throws outside local and crazygames environments.
    if (sdk.environment !== 'local' && sdk.environment !== 'crazygames') return;
    this.sdk = sdk;
    // Boot may have finished while the SDK was in flight. Hand it the same two edges so
    // the portal sees a complete loading span instead of only the stop.
    if (this.ready) {
      sdk.game.loadingStart();
      sdk.game.loadingStop();
    } else if (this.loading) {
      sdk.game.loadingStart();
    }
    // A press on Play may have happened before the SDK was live.
    if (this.playing) this.syncGameplay();
    // The audio manager may already be waiting to hear the platform's mute setting.
    if (this.muteWatcher) this.attachMuteWatcher(sdk, this.muteWatcher);
    if (this.reported >= 0) this.sendProgress(this.reported);
  }

  /**
   * Where the game keeps its save. On CrazyGames that is the Data module, so progress follows the player's account; a
   * save made in this browser before then moves in once. Anywhere else, or with the module off, it is the browser.
   */
  progressStore(): KeyStore {
    const data = isCrazyGames ? this.sdk?.data : undefined;
    if (!data) return localStorage;
    try {
      if (data.getItem(SAVE_KEY) === null) {
        const old = localStorage.getItem(SAVE_KEY);
        if (old !== null) data.setItem(SAVE_KEY, old);
      }
    } catch {
      // `dataModuleDisabled`: the game was submitted without the Progress Save option.
      return localStorage;
    }
    return {
      getItem: (key) => data.getItem(key),
      setItem: (key, value) => {
        try {
          data.setItem(key, value);
        } catch {
          localStorage.setItem(key, value);
        }
      },
    };
  }

  /** How far through the career the player is, 0 to 100. Only a rise is reported. */
  reportProgress(percent: number): void {
    if (percent <= this.reported) return;
    this.reported = percent;
    this.sendProgress(percent);
  }

  private sendProgress(percent: number): void {
    try {
      this.sdk?.game.reportGameCompletedPercentage?.(percent);
    } catch {
      /* reporting must never break the game */
    }
  }

  /** Attached to a player's feedback, so a report says which chance it is about. */
  context(chance: string): void {
    try {
      this.sdk?.game.setGameContext?.({ level: chance });
    } catch {
      /* reporting must never break the game */
    }
  }

  /**
   * Y8 SDK 2.0: loaded async, announces itself with the `y8sdk.ready` window event (and
   * `y8.emitReadyEvent()` re-announces it if the script won the race). It is initialised once.
   * Without an App ID the build plays on exactly like a plain one. Guest play stays the default:
   * nothing here needs a signed-in player, so `autoLogin` is off.
   */
  private async initY8(): Promise<void> {
    if (!Y8_APP_ID) return;
    try {
      const ready = new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('sdk timeout')), SDK_TIMEOUT);
        window.addEventListener(
          'y8sdk.ready',
          () => {
            window.clearTimeout(timer);
            resolve();
          },
          { once: true },
        );
      });
      ready.catch(() => undefined);
      if (window.y8?.emitReadyEvent) window.y8.emitReadyEvent();
      else await loadScript(Y8_SDK_URL, SDK_TIMEOUT);
      await ready;
      const sdk = window.y8?.sdk();
      if (!sdk) return;
      const app = { appId: Y8_APP_ID, autoLogin: false };
      if (ADS_ON && Y8_GAME_ID) {
        sdk.init(app, { gameId: Y8_GAME_ID, preloadAdBreaks: 'on', sound: 'on' });
        this.y8Ads = true;
      } else {
        sdk.init(app);
      }
      this.y8 = sdk;
    } catch {
      this.y8 = null;
    }
  }

  /**
   * The CrazyGames SDK's own mute switch (the player muted the browser tab, or a site-wide
   * control): "takes priority over in-game audio toggles", so the audio manager asks to hear
   * about it here instead of reading it once. Safe to call before the SDK is ready; it is kept
   * and attached once `init()` resolves.
   *
   * Y8 has no such switch but asks games to go quiet whenever the player leaves them (tab hidden,
   * or focus moved to the page around the frame), so a Y8 build reports exactly that here.
   */
  watchMute(apply: (muted: boolean) => void): void {
    if (isY8) {
      const away = (): void => apply(document.hidden || !document.hasFocus());
      document.addEventListener('visibilitychange', away);
      window.addEventListener('blur', away);
      window.addEventListener('focus', away);
      apply(document.hidden);
      return;
    }
    this.muteWatcher = apply;
    if (this.sdk) this.attachMuteWatcher(this.sdk, apply);
  }

  private attachMuteWatcher(sdk: CrazySdk, apply: (muted: boolean) => void): void {
    try {
      const read = (): boolean => sdk.game.settings?.muteAudio === true;
      apply(read());
      sdk.game.addSettingsChangeListener?.(() => apply(read()));
    } catch {
      /* no mute signal from the platform; the player's own toggle still works */
    }
  }

  /** True once the SDK is live (local dev counts: calls show test overlays). */
  get live(): boolean {
    return this.sdk !== null || this.y8 !== null;
  }

  /**
   * Video ads can be requested right now. Off unless the build says so: in a CrazyGames Basic Launch every
   * ad is blocked, and an ad button that does nothing reads as a broken game. Set VITE_ADS=on for Full Launch.
   */
  get ads(): boolean {
    if (this.adOpen || !ADS_ON) return false;
    return isY8 ? this.y8Ads && this.y8 !== null : this.sdk !== null;
  }

  loadingStart(): void {
    this.loading = true;
    this.ready = false;
    try {
      this.sdk?.game.loadingStart();
    } catch {
      /* reporting must never break the game */
    }
  }

  loadingStop(): void {
    this.loading = false;
    this.ready = true;
    try {
      this.sdk?.game.loadingStop();
    } catch {
      /* reporting must never break the game */
    }
    // Play that began while loading was still on has been waiting for this.
    this.syncGameplay();
  }

  /**
   * Runs `listener` once, at the first gameplayStart of the page load. Every way into play reports itself through
   * gameplayStart, so this is where work that can wait for play to begin hangs. Register before play can start.
   */
  onFirstGameplayStart(listener: () => void): void {
    this.firstPlay = listener;
  }

  gameplayStart(): void {
    this.playing = true;
    this.syncGameplay();
    const first = this.firstPlay;
    this.firstPlay = null;
    first?.();
  }

  gameplayStop(): void {
    this.playing = false;
    this.syncGameplay();
  }

  /**
   * Tells the SDK what the game is doing, once: a repeat is not sent, and a change that comes sooner than the gap
   * after the last call waits for it. The newest intent is the one sent.
   */
  private syncGameplay(): void {
    // An SDK that is not here yet has been told nothing, and one still loading must not hear about play: attach()
    // and loadingStop() call again.
    if (!this.sdk || this.loading) return;
    if (this.gameplayTimer) return;
    const wait = GAMEPLAY_GAP_MS - (Date.now() - this.sentAt);
    if (wait > 0) {
      this.gameplayTimer = window.setTimeout(() => {
        this.gameplayTimer = 0;
        this.syncGameplay();
      }, wait);
      return;
    }
    if (this.sentPlaying === this.playing) return;
    this.sentPlaying = this.playing;
    this.sentAt = Date.now();
    try {
      if (this.playing) this.sdk?.game.gameplayStart();
      else this.sdk?.game.gameplayStop();
    } catch {
      /* reporting must never break the game */
    }
  }

  /** The SDK's own celebration overlay, saved for the one thing in this game rare enough to earn it. */
  happytime(): void {
    try {
      this.sdk?.game.happytime();
    } catch {
      /* purely decorative */
    }
  }

  /**
   * A midgame break between levels. Returns false when there is no ad path and the
   * caller should carry on at once; otherwise freezes the game and calls `done`
   * when the ad finishes or fails, and the caller carries on then.
   */
  midroll(game: Game, done: () => void): boolean {
    if (!this.ads || game.duel.active || game.shotRule !== 'free' || game.duelScore) return false;
    // Keep the first minutes clean, let the goal card finish, and never stack breaks.
    if (game.level.index < MIDROLL_MIN_LEVEL || !game.adBreakAllowed) return false;
    const now = Date.now();
    if (!midrollAllowed(now, this.sessionStart, this.lastAd)) return false;
    this.lastAd = now;
    this.adOpen = true;
    if (isY8) {
      this.y8Break(game, 'next', 'next-match', () => done());
      return true;
    }
    this.hold(game, true);
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      this.adOpen = false;
      this.hold(game, false);
      done();
    };
    try {
      this.sdk?.ad.requestAd('midgame', { adFinished: finish, adError: finish });
    } catch {
      finish();
    }
    return true;
  }

  /** Seconds until another rewarded ad may be offered, 0 when one can be now. */
  rewardCooldown(): number {
    try {
      const at = Number(localStorage.getItem(REWARD_KEY) ?? 0);
      return Math.max(0, REWARD_COOLDOWN - (Date.now() / 1000 - at));
    } catch {
      return 0;
    }
  }

  /**
   * A rewarded break for coins. `grant` runs only on a finished ad, never on error.
   * Returns false when no ad can be shown (caller should say to try later).
   */
  rewarded(game: Game, grant: () => void, settled?: (granted: boolean) => void): boolean {
    if (!this.ads || game.duel.active || game.shotRule !== 'free' || this.rewardCooldown() > 0) return false;
    try {
      localStorage.setItem(REWARD_KEY, String(Date.now() / 1000));
    } catch {
      /* the cooldown simply will not persist */
    }
    this.lastAd = Date.now();
    this.adOpen = true;
    if (isY8) {
      this.y8Break(game, 'reward', 'rewarded', (paid) => {
        if (paid) grant();
        settled?.(paid);
      });
      return true;
    }
    this.hold(game, true);
    let done = false;
    const finish = (paid: boolean): void => {
      if (done) return;
      done = true;
      this.adOpen = false;
      this.hold(game, false);
      if (paid) grant();
      settled?.(paid);
    };
    try {
      this.sdk?.ad.requestAd('rewarded', { adFinished: () => finish(true), adError: () => finish(false) });
    } catch {
      finish(false);
    }
    return true;
  }

  /**
   * One Y8 ad break. Y8 wants the game frozen and muted only once the ad really starts (`beforeAd`)
   * and running again after it (`afterAd`); a skipped or capped break may run neither, so the game is
   * never held up front. `adBreakDone` is the one callback every break ends with, and it settles the
   * break: `finish(paid)` runs once, `paid` true only when a rewarded ad was watched to the end
   * (`adViewed`), never for a dismissed, capped, failed or silent break.
   */
  private y8Break(game: Game, type: 'next' | 'reward', name: string, finish: (paid: boolean) => void): void {
    let held = false;
    let started = false;
    let viewed = false;
    let settled = false;
    let watchdog = 0;
    const release = (): void => {
      if (!held) return;
      held = false;
      this.hold(game, false);
    };
    const settle = (paid: boolean): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(watchdog);
      this.adOpen = false;
      release();
      finish(paid);
    };
    // A silent SDK must never leave the player stuck on the break: if no ad starts, carry on.
    // Rewarded slots that cannot fill (Google serves them to mobile pages only) stay completely silent.
    const arm = (ms: number): void => {
      window.clearTimeout(watchdog);
      watchdog = window.setTimeout(() => {
        if (!started) settle(false);
      }, ms);
    };
    arm(Y8_AD_SILENCE);
    const options: Y8AdBreak = {
      type,
      name,
      beforeAd: () => {
        started = true;
        window.clearTimeout(watchdog);
        // Even a break that started late is frozen and muted while it plays.
        if (held) return;
        held = true;
        this.hold(game, true);
      },
      afterAd: () => {
        release();
        // adBreakDone normally follows at once; if it never does, do not strand the player.
        window.setTimeout(() => settle(type === 'reward' && viewed), 2000);
      },
      adBreakDone: () => settle(type === 'reward' && viewed),
    };
    if (type === 'reward') {
      options.beforeReward = (show) => {
        // The player has moved on if the break already gave up; never start an ad nobody asked for now.
        if (settled) return;
        // An ad is ready: give it time to load and start before the silence rule applies.
        arm(Y8_AD_LOAD);
        show();
      };
      options.adViewed = () => {
        viewed = true;
      };
      options.adDismissed = () => {
        viewed = false;
      };
    }
    try {
      const shown = this.y8?.showAd(options);
      shown?.catch(() => settle(false));
    } catch {
      settle(false);
    }
  }

  /** The player's locale from the SDK, if it knows one. */
  locale(): string | null {
    try {
      const locale = this.sdk?.user?.systemInfo?.locale;
      return typeof locale === 'string' ? locale : null;
    } catch {
      return null;
    }
  }

  /** Applies the SDK locale once: Arabic players start in Arabic, everyone else in English. */
  applyLocale(): void {
    if (!isCrazyGames) return;
    try {
      if (sessionStorage.getItem(LOCALE_KEY) || localStorage.getItem(`${STORE}lang`)) return;
      const locale = this.locale();
      if (locale && locale.toLowerCase().startsWith('ar')) {
        localStorage.setItem(`${STORE}lang`, 'ar');
        sessionStorage.setItem(LOCALE_KEY, '1');
        location.reload();
      }
    } catch {
      /* English it is */
    }
  }

  /** Freeze for an ad: no input, no sound, shop hidden. Not the pause card. */
  private hold(game: Game, on: boolean): void {
    if (on) {
      this.gameplayStop();
      this.heldMuted = game.audio.muted;
      game.audio.setMuted(true);
      game.paused = true;
      game.abilities.refresh(BOOST_COSTS);
    } else {
      game.audio.setMuted(this.heldMuted);
      game.paused = false;
      game.abilities.refresh(BOOST_COSTS);
    }
  }
}

/** The one portal for the page. Gameplay code talks to this and nothing else. */
export const portal = new Portal();
