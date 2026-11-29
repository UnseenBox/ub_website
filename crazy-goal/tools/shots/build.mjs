// Development only: builds the CrazyGames edition with the test hooks on (window.__cg), then turns it into one page
// that runs from a local file (the bundle inlined, kept beside its assets): .shots/preview/assets/preview.html.
//   node tools/shots/build.mjs
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, SHOTS } from './driver.mjs';

const out = join(SHOTS, 'preview');
execSync(`npx vite build --mode crazygames --outDir "${out}" --emptyOutDir`, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'development' } });

const assets = join(out, 'assets');
let html = readFileSync(join(out, 'index.html'), 'utf8');
const tag = html.match(/<script type="module"[^>]*src="\.\/assets\/([^"]+\.js)"[^>]*><\/script>/);
if (!tag) throw new Error('No module script in the built index.html');
const js = readFileSync(join(assets, tag[1]), 'utf8').replaceAll('</script', '<\\/script');
html = html.replace(tag[0], '');
html = html.replace('</body>', `<script type="module">\n${js}\n</script>\n</body>`);
// The page moves into assets/, so its own links to ./assets/ lose that folder.
html = html.replaceAll('"./assets/', '"./').replaceAll("'./assets/", "'./").replaceAll('url(./assets/', 'url(./');
// A local page has no portal: drop the SDK tag.
html = html.replace(/<script[^>]*crazygames-sdk[^>]*><\/script>/g, '');
writeFileSync(join(assets, 'preview.html'), html);
console.log(join(assets, 'preview.html'));
