// Development only: the CrazyGames QA run. Plays the preview build (build it first with build.mjs) over localhost with
// the real SDK in its `local` environment, at every frame size CrazyGames lists, and reports clipped or off-screen
// items, any ad button, page scroll and errors. One contact sheet per screen goes to .shots/qa-<screen>.png.
//   node tools/shots/build.mjs && node tools/shots/qa.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SHOTS, launch } from './driver.mjs';
import { serve } from './serve.mjs';

/** [width, height, touch device]. CrazyGames' desktop frames, then its mobile and tablet ones, then phones upright. */
const SIZES = [
  [907, 510, false], [1216, 684, false], [1077, 606, false], [821, 462, false], [1366, 768, false], [1920, 1080, false],
  [1536, 864, false], [1280, 720, false], [800, 450, true], [1080, 607, true], [390, 844, true], [360, 640, true],
];

/** A player half way through the career, so every screen has something on it. */
const levels = {};
const ids = [[1, 12], [2, 12], [3, 10]].flatMap(([w, n]) => Array.from({ length: n }, (_, i) => `w${w}-${String(i + 1).padStart(2, '0')}`));
for (const id of ids.slice(0, 27)) levels[id] = { goals: 1, stars: 2, best: 3000, attempts: 1 };
const today = new Date().toISOString().slice(0, 10);
const SAVE = JSON.stringify({ version: 4, coins: 12450, levels, muted: true, gifts: { lastDay: today, claimed: 1 }, boostIntro: true, taught: { bend: true, air: true, pass: true }, tickets: [2, 3], story: [1, 2, 3, 4, 5], veteran: true });

const CHECK = `
  const seen = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && !e.closest('[hidden]'); };
  const scroller = (e) => { for (let n = e.parentElement; n; n = n.parentElement) { const s = getComputedStyle(n); if (/auto|scroll/.test(s.overflowY + s.overflowX) && (n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1)) return true; } return false; };
  const all = [...document.querySelectorAll('#app *, #app ~ *, body > *')].filter(seen);
  const name = (e) => (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).join('.') : e.tagName) + ' "' + (e.innerText || '').trim().slice(0, 30) + '"';
  const clipped = all.filter((e) => e.children.length === 0 && (e.innerText || '').trim() && getComputedStyle(e).display !== 'inline' && (e.scrollWidth > e.clientWidth + 2) && e.clientWidth > 0).map(name);
  const outside = all.filter((e) => e.matches('button, input') && !scroller(e)).filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(name);
  const ads = all.filter((e) => e.matches('.result-double, .reward-button, .run-life, .ability-help') || /WATCH AN AD|X2 COINS|\\+1 LIFE|\\+30 COINS/i.test((e.getAttribute('aria-label') || '') + (e.children.length ? '' : e.textContent))).map(name);
  const page = document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1;
  return { clipped, outside, ads, page };
`;

const menu = 'const g = __cg.game; g.returnToMenu();';
const wait = (ms) => `await new Promise((r) => setTimeout(r, ${ms}));`;
const SCREENS = {
  hub: `${menu} ${wait(500)}`,
  map: `${menu} document.querySelector('.hub-map').click(); ${wait(700)}`,
  locker: `${menu} document.querySelector('.hub-tile-locker').click(); ${wait(500)}`,
  missions: `${menu} document.querySelector('.hub-tile-missions').click(); ${wait(500)}`,
  match: `__cg.level(25); __cg.step(3); ${wait(700)}`,
  pause: `__cg.level(25); __cg.step(2); document.querySelector('.pause-button').click(); ${wait(600)}`,
  settings: `${menu} document.querySelector('.hub-gear').click(); ${wait(500)}`,
  goal: `const route = __cg.sweepChance(4)[0]; __cg.level(4); __cg.step(1); for (const leg of route.legs) { __cg.game.kick.type = leg.kick.air ? 'air' : 'ground'; __cg.game.kick.bend = leg.kick.bend; __cg.shoot(leg.angle, leg.power); __cg.step(4); } __cg.step(4); ${wait(900)}`,
  misses: `const g = __cg.game; delete g.save.data.levels['w3-04']; __cg.level(30); for (let i = 0; i < 10; i++) { __cg.step(0.5); __cg.shoot(90, 0.15); __cg.step(7); g.resetShot?.(); } __cg.step(1); ${wait(700)}`,
  rushOver: `${menu} __cg.game.startRush(); for (let i = 0; i < 4; i++) { __cg.step(1); __cg.shoot(90, 0.15); __cg.step(8); } __cg.step(2); ${wait(900)}`,
};

const only = process.argv[2];
const site = await serve(join(SHOTS, 'preview'));
const p = await launch('qa', { hosts: 'MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE *.crazygames.com' });
const report = [];
try {
  const url = `${site.base}/assets/preview.html?useLocalSdk=true`;
  await p.viewport(1280, 720, false);
  await p.open(url);
  await p.evaluate(`localStorage.clear(); localStorage.setItem('crazy-goal-save', ${JSON.stringify(SAVE)}); return true;`);
  const names = only ? only.split(',') : Object.keys(SCREENS);
  const shots = Object.fromEntries(names.map((n) => [n, []]));
  for (const [w, h, touch] of SIZES) {
    await p.viewport(w, h, touch);
    await p.evaluate('sessionStorage.clear(); return true;');
    await p.open(url);
    await p.sleep(900);
    for (const screen of names) {
      try {
        await p.evaluate(`${SCREENS[screen]} return true;`);
      } catch (error) {
        report.push({ size: `${w}x${h}`, screen, failed: String(error).slice(0, 200) });
        continue;
      }
      const found = await p.evaluate(CHECK);
      if (found.clipped.length || found.outside.length || found.ads.length || found.page) report.push({ size: `${w}x${h}`, screen, ...found });
      shots[screen].push([`${w}x${h}`, await p.shot(`qa-${screen}-${w}x${h}`)]);
    }
  }
  const env = await p.evaluate('return window.CrazyGames?.SDK?.environment ?? null;');
  const errors = [...new Set(p.pageErrors())];
  // Contact sheets.
  for (const screen of names) {
    const sheet = join(SHOTS, `qa-sheet-${screen}.html`);
    writeFileSync(sheet, `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#444;display:flex;flex-wrap:wrap;gap:8px;padding:8px;width:1584px;font:14px sans-serif;color:#fff}figure{margin:0}img{display:block;height:300px}</style>${shots[screen].map(([s, f]) => `<figure><figcaption>${s}</figcaption><img src="${pathToFileURL(f).href}"></figure>`).join('')}`);
    await p.viewport(1600, 960, false);
    await p.open(pathToFileURL(sheet).href);
    await p.sleep(500);
    await p.shot(`qa-${screen}`);
  }
  console.log(JSON.stringify({ sdk: env, errors, report }, null, 1));
} finally {
  await p.close();
  site.close();
}
