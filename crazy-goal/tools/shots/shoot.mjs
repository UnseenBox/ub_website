// Development only: one screenshot of the preview page (build it first with tools/shots/build.mjs).
//   node tools/shots/shoot.mjs --name hub-phone --size 375x812 [--save save.json] [--lang ar] [--eval "js"] [--wait 1200]
// --save   a JSON file written to localStorage as the save before the page loads (a returning player)
// --lang   'ar' or 'en'
// --eval   page JavaScript run after load, before the shot (window.__cg is the test API; `return` a value to print it)
// Writes .shots/<name>.png and prints its path, the eval result, and any page errors.
import { readFileSync } from 'node:fs';
import { launch } from './driver.mjs';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .reduce((pairs, a, i, all) => (a.startsWith('--') ? [...pairs, [a.slice(2), all[i + 1]]] : pairs), []),
);
const [width, height] = (args.size ?? '375x812').split('x').map(Number);
const p = await launch(args.name ?? 'shot');
try {
  await p.viewport(width, height);
  await p.open();
  const seed = [];
  if (args.save) seed.push(`localStorage.setItem('crazy-goal-save', ${JSON.stringify(readFileSync(args.save, 'utf8'))});`);
  if (args.lang) seed.push(`localStorage.setItem('crazy-goal-lang', ${JSON.stringify(args.lang)});`);
  if (seed.length > 0) {
    await p.evaluate(`sessionStorage.clear(); ${seed.join(' ')} return true;`);
    await p.open();
  }
  if (args.eval) console.log('eval:', JSON.stringify(await p.evaluate(args.eval)));
  await p.sleep(Number(args.wait ?? 1200));
  console.log(await p.shot(args.name ?? 'shot'));
  const errors = p.pageErrors();
  console.log('errors:', errors.length === 0 ? 'none' : JSON.stringify(errors));
} finally {
  await p.close();
}
