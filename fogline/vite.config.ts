import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { EARLY_BOOT, pageBeacon } from './src/portal/earlyBoot.ts';

/** Which build an event came from: the time it was made. */
const BUILD = new Date().toISOString().slice(0, 16);

const SDK_TAG = '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js" defer></script>';

/**
 * The scripts at the top of the page, straight after the character set (which must stay first),
 * in place of index.html's `<!-- head-scripts -->`:
 *
 * - with somewhere to send events (VITE_TELEMETRY_URL), a few lines saying the page arrived;
 * - in the CrazyGames build, the SDK's own script tag, then the lines that start the SDK and
 *   report loading while the game is still downloading. Both are deferred, so the page shows
 *   its title and bar at once, and they still run before any game code. Other builds load neither.
 */
function headScripts(crazy: boolean, url: string): Plugin {
  const tags = [
    url ? `<script>${pageBeacon(url, BUILD)}</script>` : '',
    crazy ? SDK_TAG : '',
    // A module script, so it waits its turn behind the SDK without holding up the page.
    crazy ? `<script type="module">${EARLY_BOOT}</script>` : '',
  ].filter(Boolean);
  return {
    name: 'fogline-head-scripts',
    transformIndexHtml: (html) => html.replace('<!-- head-scripts -->', () => tags.join('\n    ')),
  };
}

// Relative base so the build runs from any static path (itch.io, portals, a sub-folder).
// The CrazyGames build (`npm run build:crazygames`, see .env.crazygames) goes to its own
// folder so the portal zip is packed from there.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [headScripts(mode === 'crazygames', loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_').VITE_TELEMETRY_URL ?? '')],
  define: { __FOG_BUILD__: JSON.stringify(BUILD) },
  server: { port: 5191 },
  // Fogline has no PostCSS needs; an inline (empty) config stops Vite from
  // picking up the website's Tailwind postcss.config.mjs in the repo root.
  css: { postcss: { plugins: [] } },
  build: { target: 'es2020', chunkSizeWarningLimit: 1600, outDir: mode === 'crazygames' ? 'dist-crazygames' : 'dist' },
}));
