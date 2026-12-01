// The first thing the CrazyGames page runs once the SDK is in: it starts the SDK and
// reports "loading" before the game itself has downloaded, so a player who leaves during
// the download is counted as one who was loading. The build puts this in the page (see
// vite.config.ts); the portal picks the same start up when the game runs.

/** Whether `host` is a developer's own machine. */
const ownMachine = (host: string): boolean => host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '';

/** Where to send events from a page on `host`: from a developer's own machine, only to that machine. */
export function targetFor(url: string, host: string): string {
  if (!url || !ownMachine(host)) return url;
  try {
    return ownMachine(new URL(url).hostname) ? url : '';
  } catch {
    return '';
  }
}

/**
 * The very first script on the page: it names this visit and says the page arrived, before
 * the game (or anything else) has downloaded. Plain script, like EARLY_BOOT.
 */
export function pageBeacon(url: string, build: string): string {
  return `(function (w) {
  var session = (Math.random().toString(36).slice(2, 8) + Date.now().toString(36)).slice(0, 16);
  w.__fogVisit = { session: session };
  var url = ${JSON.stringify(url)}, host = w.location.hostname;
  var own = function (h) { return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === ''; };
  if (!url || (own(host) && !/^https?:\\/\\/(localhost|127\\.0\\.0\\.1)[:\\/]/.test(url))) return;
  try {
    fetch(url, { method: 'POST', keepalive: true, credentials: 'omit', mode: 'cors', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ session: session, build: ${JSON.stringify(build)}, device: '', lang: navigator.language || '',
        events: [{ name: 'html_ready', t: Math.round(performance.now()) / 1000, props: {} }] }) }).catch(function () {});
  } catch (e) {}
})(window);`;
}

/** Left on the page for the portal: resolves true when loading has been reported. */
export const EARLY_KEY = '__fogSdk';

/** Plain script: it runs on its own, before any of the game's code exists. */
export const EARLY_BOOT = `(function (w) {
  var sdk = w.CrazyGames && w.CrazyGames.SDK;
  if (!sdk) return;
  w.${EARLY_KEY} = Promise.resolve(sdk.init()).then(function () {
    if (sdk.environment !== 'local' && sdk.environment !== 'crazygames') return false;
    sdk.game.loadingStart();
    return true;
  });
  w.${EARLY_KEY}.catch(function () {});
})(window);`;
