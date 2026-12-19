// Player-hosted rooms (no game server): two separate headless Chrome processes load the page with ?p2ptest=1.
// Checks hosting in the browser (worker), the public room list through the free MQTT brokers, joining by code
// and by quick play over WebRTC, private rooms staying unlisted, unknown codes, and the host leaving.
// NEEDS INTERNET (public MQTT brokers + STUN). Any web server can serve dist\web, e.g. the game server:
//   dist\blockfall_server.exe --port 8090 --web dist\web    then    node tests\p2p_test.mjs --url http://localhost:8090/
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const args = process.argv.slice(2);
const argVal = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = argVal('--url', 'http://localhost:8090/');
const CHROME = [argVal('--chrome', ''), 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean).find((p) => existsSync(p));
if (!CHROME) { console.error('No Chrome/Edge found'); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };

class Cdp {
  static async open(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const c = new Cdp(); c.ws = ws; c.id = 0; c.wait = new Map();
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && c.wait.has(d.id)) { const w = c.wait.get(d.id); c.wait.delete(d.id); d.error ? w.rej(new Error(d.error.message)) : w.res(d.result); } };
    return c;
  }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => this.wait.set(id, { res, rej })); }
}
const procs = [];
async function browser(name, port) {
  const prof = join(root, 'build', 'p2p_profile_' + name);
  rmSync(prof, { recursive: true, force: true });
  mkdirSync(prof, { recursive: true });
  const p = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run',
    '--window-size=1024,640', '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `${BASE}?p2ptest=1`], { stdio: 'ignore' });
  procs.push(p);
  let target;
  for (let i = 0; i < 60 && !target; ++i) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { }
  }
  const cdp = await Cdp.open(target.webSocketDebuggerUrl);
  const b = {
    name,
    eval: async (expr) => {
      const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(name + ': ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
      return r.result.value;
    },
  };
  b.state = () => b.eval(`JSON.parse(Module.ccall('bf_test_state','string',[],[]))`);
  b.p2p = () => b.eval('bfP2pState()');
  b.overlay = () => b.eval(`(() => { const e = document.getElementById('error'); return e.classList.contains('hidden') ? null : document.getElementById('errMsg').textContent; })()`);
  b.waitFor = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { } await sleep(250); } return false; };
  // wait for the WebAssembly runtime + menu
  await b.waitFor(() => b.eval(`!document.getElementById('quick').disabled`), 20000);
  return b;
}
async function create(b, pub, bots) {
  await b.eval(`(() => { document.getElementById('createBtn').click(); document.getElementById('pubChk').checked = ${pub};
    document.getElementById('botsChk').checked = ${bots}; document.getElementById('createGo').click(); return 1; })()`);
}
async function joinCode(b, code) {
  await b.eval(`(() => { document.getElementById('joinBtn').click(); document.getElementById('codeIn').value = '${code}';
    document.getElementById('joinGo').click(); return 1; })()`);
}
const playing = (b) => b.state().then((s) => s.phase === 'playing');
const leave = (b) => b.eval(`(() => { document.getElementById('leaveBtn').click(); return 1; })()`);
const backToMenu = (b) => b.eval(`(() => { document.getElementById('backBtn').click(); return 1; })()`);

async function main() {
  const A = await browser('A', 9341), B = await browser('B', 9342);
  check('both pages run in player-hosted mode', (await A.p2p()).mode === 'p2p' && (await B.p2p()).mode === 'p2p');

  // A hosts a PUBLIC room without bots (so the round waits for players)
  await create(A, true, false);
  check('A hosts a public room in its own browser', await A.waitFor(() => playing(A), 10000));
  const code = (await A.p2p()).host && (await A.p2p()).host.code;
  const sa = await A.state();
  check('the room has a code and A is in it', /^[A-Z2-9]{5}$/.test(code || '') && sa.room === code, `code ${code}, room ${sa.room}`);
  check('at least one free broker is reachable from A', await A.waitFor(async () => (await A.p2p()).brokers.some(Boolean), 10000), JSON.stringify((await A.p2p()).brokers));

  // B sees it in Browse Rooms
  await B.eval(`(() => { document.getElementById('browseBtn').click(); return 1; })()`);
  const listed = await B.waitFor(async () => (await B.p2p()).rooms.some((r) => r.c === code), 15000);
  check('B sees A\'s public room in the room list', listed, JSON.stringify((await B.p2p()).rooms));
  const row = (await B.p2p()).rooms.find((r) => r.c === code);
  check('the list row has host name and 1 player', row && row.h === 1 && row.n === sa.name, JSON.stringify(row));

  // B joins by clicking Join in the list (WebRTC to A's browser)
  const btn = `[...document.querySelectorAll('#roomList button')].find((x) => x.getAttribute('data-code') === '${code}')`;
  await B.waitFor(() => B.eval(`!!${btn}`), 5000);
  await B.eval(`(() => { ${btn}.click(); return 1; })()`);
  const joined = await B.waitFor(() => playing(B), 20000);
  check('B joins A\'s room over a direct connection', joined, JSON.stringify(await B.p2p()));
  // "playing" starts with the welcome; wait for real snapshots before checking
  await B.waitFor(async () => (await B.state()).serverTick > 0, 10000);
  const both = await A.waitFor(async () => (await A.state()).humans === 2 && (await B.state()).humans === 2, 15000);
  const sA2 = await A.state(), sB2 = await B.state();
  check('both see 2 players with each other\'s names', both &&
    sA2.remotes.some((r) => r.name === sB2.name) && sB2.remotes.some((r) => r.name === sa.name));
  const t0 = (await B.state()).serverTick;
  await sleep(2000);
  const dt = (await B.state()).serverTick - t0;
  check('B receives the host\'s simulation (~60 ticks per second)', dt > 90 && dt < 150, `${dt} ticks in 2 s`);

  // A leaves: the room closes for B and leaves the list
  await leave(A);
  check('when the host leaves, B is told the room closed',
    await B.waitFor(async () => /host closed/i.test((await B.overlay()) || ''), 10000), await B.overlay());
  await backToMenu(B);
  await B.eval(`(() => { document.getElementById('browseBtn').click(); return 1; })()`);
  check('the closed room leaves the list', await B.waitFor(async () => !(await B.p2p()).rooms.some((r) => r.c === code), 10000));

  // private room: not listed, joinable by code
  await sleep(500);
  await create(A, false, true);
  await A.waitFor(() => playing(A), 10000);
  const pcode = (await A.p2p()).host.code;
  await sleep(6000);
  check('a private room is not in the list', !(await B.p2p()).rooms.some((r) => r.c === pcode));
  await joinCode(B, pcode);
  check('B joins the private room with its code', await B.waitFor(() => playing(B), 20000), JSON.stringify(await B.p2p()));
  check('bots run in the host\'s browser too', (await B.state()).remotes.length >= 5, `remotes ${(await B.state()).remotes.length}`);
  await leave(B);
  await sleep(500);

  // unknown code
  await joinCode(B, 'ZZZZZ');
  check('an unknown code ends with "not found"', await B.waitFor(async () => /not found/i.test((await B.overlay()) || ''), 20000), await B.overlay());
  await backToMenu(B);
  await leave(A);
  await sleep(1000);

  // quick play: A presses PLAY (hosts a public room with bots), then B presses PLAY and lands in A's room
  await A.eval(`(() => { document.getElementById('quick').click(); return 1; })()`);
  await A.waitFor(() => playing(A), 15000);
  const qcode = (await A.p2p()).host && (await A.p2p()).host.code;
  await B.eval(`(() => { document.getElementById('browseBtn').click(); return 1; })()`);
  await B.waitFor(async () => (await B.p2p()).rooms.some((r) => r.c === qcode), 15000);
  await B.eval(`(() => { document.getElementById('quick').click(); return 1; })()`);
  const qb = await B.waitFor(async () => (await playing(B)) && (await B.state()).room === qcode, 25000);
  check('quick play: the first player hosts, the second lands in that room', !!qcode && qb, `A ${qcode}, B ${(await B.state()).room}`);

  procs.forEach((p) => p.kill());
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} player-hosted checks passed`);
  process.exit(passed === results.length ? 0 : 1);
}
main().catch((e) => { console.error(e); procs.forEach((p) => p.kill()); process.exit(1); });
