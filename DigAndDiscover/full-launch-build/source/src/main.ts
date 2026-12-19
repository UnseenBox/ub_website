import '@fontsource/rye/400.css';
import { portal } from './ads/Portal';
import { storage } from './core/storage';
import { sfx } from './audio/Sfx';
import { FEATURES } from './config/features';

async function waitForFonts(): Promise<void> {
  if (!document.fonts) return;
  const load = Promise.all([document.fonts.load('400 24px Rye')]);
  // Never block the game on a slow font: fall back after a short wait.
  await Promise.race([load.catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 2500))]);
}

/** WebGL cannot create its render targets for a 0x0 window (e.g. a hidden iframe). */
async function waitForViewport(): Promise<void> {
  for (let i = 0; i < 100 && (window.innerWidth < 2 || window.innerHeight < 2); i++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** CrazyGames "common fixes": no page scrolling from the wheel, arrow keys or space, and no browser context menu over the game. */
function blockPageScrolling(): void {
  const opts = { passive: false } as AddEventListenerOptions;
  window.addEventListener('wheel', (e) => e.preventDefault(), opts);
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  });
}

/** The SDK may take a moment; the game never waits longer than this for it. */
const SDK_WAIT_MS = 6000;

async function start(): Promise<void> {
  blockPageScrolling();
  // The CrazyGames SDK (and its Data Module, which holds the save on the portal) must be ready before the game state
  // reads the save, so the game itself is only loaded after it (or after a short timeout: the game never hangs on it).
  await Promise.all([
    Promise.race([portal.init(), new Promise((resolve) => setTimeout(resolve, SDK_WAIT_MS))]),
    waitForFonts(),
    waitForViewport(),
  ]);
  storage.finishFreshStart(); // right after "Start over": erase again, whatever the SDK brought back
  storage.lock(); // from here the store never changes for this session
  sfx.reloadSettings();
  // The new loading screen stays until the first scene is up (BootScene hides it).
  if (!FEATURES.v2) document.getElementById('loading')?.remove();
  const { startGame } = await import('./game');
  startGame();
}

void start();
