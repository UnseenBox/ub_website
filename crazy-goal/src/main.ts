import displayUrl from './assets/fonts/bungee-latin.woff2?url';
import displayExtUrl from './assets/fonts/bungee-latin-ext.woff2?url';
import shadeUrl from './assets/fonts/bungee-shade-latin.woff2?url';
import arabicUrl from './assets/fonts/lalezar-arabic.woff2?url';
import { HEIST_SAMPLE } from '../data/levels/heistSample';
import { LEVELS } from '../data/levels/matches';
import { Game } from './core/Game';
import { guardPage } from './core/pageGuard';
import { lang, rtl } from './core/i18n';
import { installTestHooks } from './debug/TestHooks';
import { SNEAKY } from './edition';
import { HeistMenu } from './heist/HeistMenu';
import { isCrazyGames, isPortal, portal } from './portal/Portal';
import './styles.css';
import './ui/night.css';
import './ui/phone.css';
import './ui/desktop.css';

/** How long the splash stays up at minimum, so it is actually seen. A portal player is waiting: shorter there. */
const SPLASH_MIN_MS = isPortal ? 500 : 1100;
/** How long a CrazyGames build waits for the SDK (and with it the player's saved progress) before playing on. */
const SDK_WAIT_MS = 3000;
/** The closest thing to "splash became visible" this script can know. */
const splashStart = performance.now();

/** Fade the splash out, then take it out of the DOM. */
function dismissSplash(): void {
  const splash = document.getElementById('app-loading');
  if (!splash) return;
  splash.classList.add('is-done');
  window.setTimeout(() => splash.remove(), 550);
}

function boot(): void {
  document.documentElement.lang = lang;
  if (rtl) document.documentElement.dir = 'rtl';
  // SNEAKY FLICK's own look in the stylesheets (its move counter, its menu).
  if (SNEAKY) document.documentElement.classList.add('sneaky');
  const canvas = document.getElementById('game');
  const overlay = document.getElementById('overlay');
  if (!(canvas instanceof HTMLCanvasElement) || !overlay) throw new Error('Crazy Goal: page is missing its canvas or overlay');

  portal.loadingStart();
  const sdk = portal.init();
  void sdk.then(() => portal.applyLocale());
  if (isPortal) guardPage();
  const play = (): void => start(canvas, overlay);
  // On CrazyGames the save lives on the player's account, so the SDK comes first (but never holds the game up for long).
  if (isCrazyGames) void Promise.race([sdk, new Promise<void>((resolve) => window.setTimeout(resolve, SDK_WAIT_MS))]).then(play);
  else play();
  loadFaces();
}

/** The running game, once there is one: the fonts may arrive before or after it. */
let running: Game | null = null;
let facesLoaded = false;

function start(canvas: HTMLCanvasElement, overlay: HTMLElement): void {
  const game = new Game(canvas, overlay, LEVELS);
  running = game;
  if (facesLoaded) game.fontsChanged();
  // Any lifted finger may bring sound back (iOS only allows it from a touch).
  document.addEventListener('touchend', () => game.audio.unlock(), { passive: true });
  game.start();
  if (import.meta.env.DEV) installTestHooks(game);
  // Keep the splash up for at least SPLASH_MIN_MS so it is actually seen, then fade it out.
  const wait = Math.max(0, SPLASH_MIN_MS - (performance.now() - splashStart));
  window.setTimeout(() => {
    portal.loadingStop();
    // A brand-new player is put straight into the first match, so they see it as the splash fades. It has to come
    // after loadingStop: the portal wants loading finished before it hears that play has started.
    // SNEAKY FLICK opens straight into the museum job. In development, ?sample=heist opens it in any build.
    if (SNEAKY || (import.meta.env.DEV && new URLSearchParams(location.search).get('sample') === 'heist')) {
      openJob(game);
      // The menu opens over the job, which plays on behind it.
      if (SNEAKY && game.heist) {
        const menu = new HeistMenu(document.body, game.heist, {
          play: (def) => {
            game.loadTrial(def);
            portal.gameplayStart();
          },
        });
        game.onHeistMenu = () => {
          portal.gameplayStop();
          menu.show();
        };
        game.onHeistMenu();
      }
    }
    else game.startFirstMatch();
    requestAnimationFrame(dismissSplash);
  }, wait);

  // An invite link carries a friend's id: open on the duel lobby with it filled in.
  // Portal builds have no duels (their server lives elsewhere), so the link is ignored.
  const friend = isPortal ? null : new URLSearchParams(location.search).get('duel');
  if (friend) void game.duel.open(friend);

}

/** SNEAKY FLICK opens on the furthest City Museum job reached; any other build's ?sample=heist on THE DIAMOND. */
function openJob(game: Game): void {
  if (game.state === 'menu') game.play();
  game.loadTrial(game.heist?.start() ?? HEIST_SAMPLE);
}

function loadFaces(): void {
  // The faces ship with the game: Bungee and Bungee Shade for Latin letters, Lalezar for Arabic.
  // Each is declared across the whole weight range, so asking for 900 uses the face as drawn instead
  // of a smeared fake bold. Until they arrive the fallback stack is used; canvas text is redrawn after.
  if ('FontFace' in window) {
    const all = { weight: '100 900', style: 'normal' } as const;
    const faces = [
      new FontFace('Bungee', `url(${displayUrl}) format('woff2')`, { ...all, unicodeRange: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }),
      new FontFace('Bungee Shade', `url(${shadeUrl}) format('woff2')`, { ...all, unicodeRange: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }),
      new FontFace('Bungee', `url(${displayExtUrl}) format('woff2')`, { ...all, unicodeRange: 'U+0100-024F, U+1E00-1EFF, U+2020, U+20A0-20AB, U+20AD-20CF, U+2C60-2C7F, U+A720-A7FF' }),
      new FontFace('Lalezar', `url(${arabicUrl}) format('woff2')`, { ...all, unicodeRange: 'U+0600-06FF, U+0750-077F, U+0870-08FF, U+FB50-FDFF, U+FE70-FEFF' }),
    ];
    Promise.allSettled(faces.map((f) => f.load())).then((results) => {
      for (const r of results) if (r.status === 'fulfilled') document.fonts.add(r.value);
      facesLoaded = true;
      running?.fontsChanged();
    });
  }
}

boot();
