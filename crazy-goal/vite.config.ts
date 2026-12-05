import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Development only: lets the running game save an image it composed on a canvas
 * (`POST /__poster`) as poster.jpg, so store and site artwork is made from the real game.
 */
function posterSaver(): Plugin {
  return {
    name: 'poster-saver',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__poster', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          // `/__poster` writes the poster; `/__poster/<name>` writes a test capture.
          const name = basename(req.url ?? '').replace(/[^a-z0-9_-]/gi, '');
          const file = name ? join('.shots', `${name}.jpg`) : 'poster.jpg';
          if (name) mkdirSync('.shots', { recursive: true });
          writeFileSync(file, Buffer.concat(chunks));
          res.end(file);
        });
      });
    },
  };
}

/**
 * The CrazyGames SDK's own script tag, first in <head>, in the CrazyGames build only. The SDK then exists
 * before any game code runs, so the loading and gameplay signals are never missed on a slow phone.
 * The other builds do not load it at all.
 */
function crazySdkTag(enabled: boolean): Plugin {
  return {
    name: 'crazygames-sdk-tag',
    transformIndexHtml() {
      if (!enabled) return [];
      return [{ tag: 'script', attrs: { src: 'https://sdk.crazygames.com/crazygames-sdk-v3.js' }, injectTo: 'head-prepend' }];
    },
  };
}

/**
 * SNEAKY FLICK's page (`--mode sneaky`): its own title, description, language key and splash, in place of BOLA KINGS'.
 * The splash is sneaky/splash.html, swapped in whole for the stadium one.
 */
function sneakyPage(enabled: boolean): Plugin {
  return {
    name: 'sneaky-page',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!enabled) return html;
        const start = html.indexOf('<div id="app-loading"');
        const end = html.indexOf('<script>', start);
        if (start < 0 || end < 0) throw new Error('sneaky-page: the splash was not found in index.html');
        const splash = readFileSync(join(__dirname, 'sneaky', 'splash.html'), 'utf8');
        return (html.slice(0, start) + splash.trimStart() + '    ' + html.slice(end))
          .replaceAll('crazy-goal-lang', 'sneaky-flick-lang')
          .replace(/<title>[^<]*<\/title>/, '<title>SNEAKY FLICK</title>')
          .replace(/<meta name="description" content="[^"]*" \/>/, '<meta name="description" content="SNEAKY FLICK: flick the diamond past the guards, under the flashlights and through the lasers, into the vault. Stay out of the light." />')
          .replace('aria-label="BOLA KINGS play field"', 'aria-label="SNEAKY FLICK play field"')
          .replace('content="#0b1022"', 'content="#0d0a18"');
      },
    },
  };
}

// Relative base so the build runs from any static path (itch.io, portals, a sub-folder).
// The CrazyGames build (`--mode crazygames`, see .env.crazygames) goes to its own folder
// so the zip for the portal is packed from there.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [posterSaver(), crazySdkTag(mode === 'crazygames'), sneakyPage(mode === 'sneaky')],
  // Duels talk to the website's API. In development that is the site running locally.
  server: { port: 5191, proxy: { '/api': 'http://localhost:3210' } },
  preview: { port: 4191 },
  build: { target: 'es2020', assetsInlineLimit: 0, outDir: mode === 'crazygames' ? 'dist-crazygames' : mode === 'y8' ? 'dist-y8' : mode === 'sneaky' ? 'dist-sneaky' : 'dist' },
}));
