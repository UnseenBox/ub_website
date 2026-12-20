// Automated two-client integration test for Blockfall.
// Launches TWO separate headless Chrome processes (separate profiles), loads the real WebAssembly client from the
// real server with ?autotest=1, and drives both players through the acceptance tests with real keyboard and
// mouse events (Chrome DevTools Protocol). Mouse-look is set through the bf_test_look hook because headless
// Chrome cannot take pointer lock. Assertions read the client state through bf_test_state.
//
// Usage: start a FRESH server (dist\blockfall_server.exe --port 8081 --web dist\web), then
//        node tests\two_client_test.mjs [--url http://localhost:8081/] [--chrome <path>]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const args = process.argv.slice(2);
const argVal = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = argVal('--url', 'http://localhost:8081/');
const OUT = join(root, 'tests', 'results');
mkdirSync(OUT, { recursive: true });

const chromeCandidates = [
  argVal('--chrome', ''),
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
].filter(Boolean);
const CHROME = chromeCandidates.find((p) => existsSync(p));
if (!CHROME) { console.error('No Chrome/Edge found'); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

// ------------------------------------------------------------------ minimal CDP client
class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.wait = new Map(); }
  static async open(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const c = new Cdp(ws);
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && c.wait.has(msg.id)) {
        const { res, rej } = c.wait.get(msg.id);
        c.wait.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      }
    };
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.wait.set(id, { res, rej }));
  }
}

const KEYS = {
  KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68], KeyR: ['r', 82], Space: [' ', 32],
  ShiftLeft: ['Shift', 16], Digit1: ['1', 49], Digit2: ['2', 50], Digit3: ['3', 51], Digit4: ['4', 52],
  Digit5: ['5', 53], Digit6: ['6', 54], Digit7: ['7', 55], Digit8: ['8', 56], Digit9: ['9', 57],
};
// item ids (shared/items.h) and event ids (shared/protocol.h)
const I = { None: 0, Blocks: 1, Sword: 2, Pistol: 3, Stick: 4, Grenade: 5, Apple: 9, Jump: 12, Shovel: 16 };
const E = { Swing: 2, Throw: 4, Hit: 5, Boom: 6, Kill: 7, Spawn: 8, ItemGet: 9, Heal: 10, BuffOn: 11, Warp: 12, RoundStart: 13, RoundEnd: 14 };
// JS copy of World::GroundHeight (shared/world.cpp) so the test can stand players exactly on the ground
function groundHeight(x, z) {
  const fx = x + 0.5, fz = z + 0.5, r = Math.hypot(fx, fz), a = Math.atan2(fz, fx);
  const edge = 38 + 2.2 * Math.sin(3 * a + 0.7) + 1.4 * Math.sin(5 * a + 2.1) + 0.8 * Math.sin(9 * a);
  if (r > edge) return 0;
  if (r > edge - 3) return 4;
  const h = 1.6 * Math.sin(fx * 0.13 + 1.0) * Math.cos(fz * 0.11 - 0.5) + 1.2 * Math.sin((fx + fz) * 0.07);
  return 4 + Math.max(0, Math.min(2, Math.round(h)));
}

class Client {
  constructor(name, port) { this.name = name; this.port = port; }
  async launch() {
    const profile = join(root, 'build', `cdp_${this.name}`);
    rmSync(profile, { recursive: true, force: true });
    this.proc = spawn(CHROME, [
      '--headless=new', `--remote-debugging-port=${this.port}`, `--user-data-dir=${profile}`,
      '--window-size=1280,720', '--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      'about:blank'], { stdio: 'ignore' });
    let pages;
    for (let i = 0; i < 60; i++) {
      try { pages = await (await fetch(`http://127.0.0.1:${this.port}/json/list`)).json(); } catch { }
      if (pages && pages.some((p) => p.type === 'page')) break;
      await sleep(250);
    }
    const page = pages.find((p) => p.type === 'page');
    this.cdp = await Cdp.open(page.webSocketDebuggerUrl);
    await this.cdp.send('Page.enable');
    await this.cdp.send('Runtime.enable');
    await this.cdp.send('Page.navigate', { url: BASE + '?autotest=1' });
  }
  async eval(expr) {
    const r = await this.cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`${this.name}: ${r.exceptionDetails.text} ${expr}`);
    return r.result.value;
  }
  async state() { return JSON.parse(await this.eval("Module.ccall('bf_test_state','string',[],[])")); }
  async sendRaw(obj) { await this.eval(`Module.ccall('bf_test_send',null,['string'],[${JSON.stringify(JSON.stringify(obj))}])`); }
  async give(item, n) { await this.sendRaw({ t: 'give', i: item, n }); await sleep(250); }
  async tp(x, z) { await this.sendRaw({ t: 'tp', p: [x + 0.5, groundHeight(x, z) + 0.2, z + 0.5] }); await sleep(400); }
  async tpAir(x, y, z) { await this.sendRaw({ t: 'tp', p: [x + 0.5, y, z + 0.5] }); await sleep(100); }
  // select the inventory slot holding `item` with the number keys; returns the slot
  async select(item) {
    const s = await this.state();
    const slot = s.inv.findIndex((x) => x[0] === item && x[1] > 0);
    if (slot >= 0) { await this.tap(`Digit${slot + 1}`); await sleep(150); }
    return slot;
  }
  async look(yaw, pitch) { await this.eval(`Module.ccall('bf_test_look',null,['number','number'],[${yaw},${pitch}])`); }
  async key(code, down) {
    const [key, vk] = KEYS[code];
    await this.cdp.send('Input.dispatchKeyEvent', {
      type: down ? 'keyDown' : 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
      text: down && key.length === 1 ? key : undefined });
  }
  async tap(code, ms = 60) { await this.key(code, true); await sleep(ms); await this.key(code, false); }
  async click(button = 'left', ms = 50) {
    const b = { left: 0, middle: 1, right: 2 }[button];
    const base = { x: 640, y: 360, button, clickCount: 1, buttons: 1 << (b === 0 ? 0 : b === 1 ? 2 : 1) };
    await this.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...base });
    await sleep(ms);
    await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...base, buttons: 0 });
  }
  async shot(file) {
    const r = await this.cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, file), Buffer.from(r.data, 'base64'));
  }
  async waitFor(pred, ms = 5000, step = 50) {
    const end = Date.now() + ms;
    let s;
    while (Date.now() < end) { s = await this.state(); if (pred(s)) return s; await sleep(step); }
    return null;
  }
  // Walk (W key, yaw steering) until the feet are within tol of (x, z).
  async walkTo(x, z, tol = 0.12, timeout = 8000) {
    const end = Date.now() + timeout;
    let down = false;
    while (Date.now() < end) {
      const s = await this.state();
      const dx = x - s.pos[0], dz = z - s.pos[2];
      const d = Math.hypot(dx, dz);
      if (d < tol) break;
      await this.look(Math.atan2(-dx, -dz), s.pitch);  // forward = (-sin yaw, -cos yaw)
      if (d < 0.6) {  // short taps near the target
        if (down) { await this.key('KeyW', false); down = false; }
        await this.tap('KeyW', Math.max(16, Math.min(60, d * 120)));
        await sleep(120);
      } else if (!down) { await this.key('KeyW', true); down = true; }
      await sleep(25);
    }
    if (down) await this.key('KeyW', false);
    await sleep(250);
    return this.state();
  }
  async aimAt(target, eyeOffset = 1.6) {
    const s = await this.state();
    const e = [s.pos[0], s.pos[1] + eyeOffset, s.pos[2]];
    const d = [target[0] - e[0], target[1] - e[1], target[2] - e[2]];
    const yaw = Math.atan2(-d[0], -d[2]);
    const pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]));
    await this.look(yaw, pitch);
  }
  kill() {  // Chrome spawns child processes: end the whole tree
    try { spawn('taskkill', ['/PID', String(this.proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { }
  }
}

async function main() {
  console.log(`Blockfall two-client test against ${BASE} using ${CHROME}`);
  const A = new Client('A', 9301), B = new Client('B', 9302);
  await A.launch();
  await B.launch();
  try {
    for (const c of [A, B]) {
      let ready = false;
      for (let i = 0; i < 100 && !ready; i++) {
        try { ready = await c.eval("typeof Module!=='undefined' && !!Module.calledRun"); } catch { }
        if (!ready) await sleep(200);
      }
      if (!ready) throw new Error(`${c.name}: WebAssembly client did not load`);
    }

    // ---------------- T1: connection, warm-up, countdown on the pillars
    await A.eval("bfQuickPlay()");
    let sa = await A.waitFor((s) => s.phase === 'playing' && s.round.state === 0 && s.inv.some((x) => x[1] > 0), 5000);
    check('T1 a lone player warms up on a pillar with a random item', sa && sa.pos[1] >= 26 && sa.alive,
      sa ? `pos ${sa.pos.map((v) => v.toFixed(1))} inv ${JSON.stringify(sa.inv.filter((x) => x[1] > 0))}` : 'no state');
    await A.shot('t1_warmup_A.png');
    await B.eval("bfQuickPlay()");
    let sb = await B.waitFor((s) => s.phase === 'playing' && s.round.state === 1, 5000);
    sa = await A.waitFor((s) => s.round.state === 1 && s.remotes.length === 1, 3000);
    check('T1 the second player starts the countdown, both on pillars', sa && sb && sa.pos[1] >= 26 && sb.pos[1] >= 26 &&
      dist2(sa.pos, sb.pos) > 8, sa && sb ? `A ${sa.pos.map((v) => v.toFixed(1))} B ${sb.pos.map((v) => v.toFixed(1))}` : '');
    check('T1 different ids and colors, each sees the other', sa && sb && sa.id !== sb.id && sa.slot !== sb.slot &&
      sa.remotes[0].id === sb.id && sb.remotes.some((r) => r.id === sa.id));
    const startA = sa.pos;
    await A.key('KeyW', true);
    await sleep(500);
    await A.key('KeyW', false);
    sa = await A.state();
    check('T1 frozen on the pillar during the countdown', dist(sa.pos, startA) < 0.05, `moved ${dist(sa.pos, startA).toFixed(3)}`);
    await A.look(sa.yaw, -0.5);
    await sleep(300);
    await A.shot('t1_countdown_A.png');

    // ---------------- T2: round live, a random item each
    sa = await A.waitFor((s) => s.round.state === 2, 8000);
    sb = await B.waitFor((s) => s.round.state === 2, 1000);
    await sleep(400);
    sa = await A.state(); sb = await B.state();
    const nA = sa.inv.filter((x) => x[1] > 0 && x[0] !== I.Shovel).length, nB = sb.inv.filter((x) => x[1] > 0 && x[0] !== I.Shovel).length;
    check('T2 the round starts: a shovel and one random item each', sa.round.state === 2 && nA === 1 && nB === 1 &&
      sa.inv[0][0] === I.Shovel && sb.inv[0][0] === I.Shovel,
      `A ${JSON.stringify(sa.inv.filter((x) => x[1] > 0))} B ${JSON.stringify(sb.inv.filter((x) => x[1] > 0))}`);
    check('T2 next item timer counts down from 30 s', sa.round.nextItem > 25 && sa.round.nextItem <= 30, `next ${sa.round.nextItem.toFixed(1)}`);
    await A.shot('t2_live_A.png');

    // ---------------- T3: movement + sync on the ground (test teleport next to each other)
    await A.tp(3, 0);
    await B.tp(-3, 0);
    await sleep(600);
    sa = await A.state(); sb = await B.state();
    check('T3 test teleport puts both players on the ground', Math.abs(sa.pos[1] - groundHeight(3, 0)) < 0.05 &&
      Math.abs(sb.pos[1] - groundHeight(-3, 0)) < 0.05 && sa.hp === 100 && sb.hp === 100,
      `A ${sa.pos.map((v) => v.toFixed(2))} B ${sb.pos.map((v) => v.toFixed(2))} hp ${sa.hp}/${sb.hp}`);
    const a0 = sa.pos;
    await A.look(0, 0);  // walk toward -Z
    await A.key('KeyW', true);
    await sleep(500);
    await A.key('KeyW', false);
    await sleep(500);
    sa = await A.state(); sb = await B.state();
    const aInB = sb.remotes.find((r) => r.id === sa.id);
    check('T3 player A walked and B sees A at the same place', dist2(sa.pos, a0) > 1.5 && aInB && dist(aInB.pos, sa.pos) < 0.15,
      `moved ${dist2(sa.pos, a0).toFixed(2)} error ${aInB ? dist(aInB.pos, sa.pos).toFixed(3) : 'n/a'}`);
    check('T3 prediction error stays small', sa.reconcileErr < 0.3, `last correction ${sa.reconcileErr.toFixed(4)}`);

    // ---------------- T4: sword hit with knockback
    await A.tp(1, 0);
    await B.tp(-1, 0);
    await A.give(I.Sword, 1);
    const swordSlot = await A.select(I.Sword);
    sa = await A.state(); sb = await B.state();
    check('T4 number keys select the sword slot', swordSlot >= 0 && sa.held === swordSlot && sa.heldItem === I.Sword, `held ${sa.held} item ${sa.heldItem}`);
    const hpB0 = sb.hp, posB0 = sb.pos;
    await A.aimAt([sb.pos[0], sb.pos[1] + 1.0, sb.pos[2]]);
    await A.click('left');
    sb = await B.waitFor((s) => s.hp < hpB0, 2000);
    await sleep(500);
    sb = await B.state(); sa = await A.state();
    check('T4 sword hit: B loses 30 HP', sb && sb.hp === hpB0 - 30, `hp ${hpB0} -> ${sb ? sb.hp : '?'}`);
    check('T4 knockback pushes B away from A', dist2(sb.pos, posB0) > 1.5 && sb.pos[0] < posB0[0], `moved ${dist2(sb.pos, posB0).toFixed(2)}`);
    check('T4 A saw its hit confirmed', sa.events[E.Hit] >= 1);
    await A.shot('t4_sword_A.png');

    // ---------------- T5: building with blocks from the inventory, removal gives the block back
    await A.give(I.Blocks, 6);
    await A.select(I.Blocks);
    sa = await A.state();
    const bslot = sa.held;
    const nBlocks = sa.inv[bslot][1];
    const tx = Math.floor(sa.pos[0]) + 2, tz = Math.floor(sa.pos[2]);
    const gy = groundHeight(tx, tz);
    await A.aimAt([tx + 0.5, gy - 0.02, tz + 0.5]);  // the top face of the ground cell two blocks away
    await sleep(200);
    await A.click('right');
    await sleep(500);
    sa = await A.state(); sb = await B.state();
    const pc = sa.blocks.length === 1 ? sa.blocks[0] : null;
    check('T5 a block is placed and B sees it', pc && sb.blocks.length === 1 && sb.blocks[0].join() === pc.join() && sa.inv[bslot][1] === nBlocks - 1,
      `A blocks ${JSON.stringify(sa.blocks)} B ${JSON.stringify(sb.blocks)} count ${sa.inv[bslot][1]}`);
    await A.aimAt([pc[0] + 0.5, pc[1] + 0.5, pc[2] + 0.5]);
    await sleep(200);
    await A.click('middle', 800);
    await sleep(500);
    sa = await A.state(); sb = await B.state();
    check('T5 middle click removes it for both and returns the block', sa.blocks.length === 0 && sb.blocks.length === 0 && sa.inv[bslot][1] === nBlocks,
      `count ${sa.inv[bslot][1]}`);

    // ---------------- T5b: digging with the shovel
    await A.tp(3, 0);
    await A.tap('Digit1');
    await sleep(150);
    sa = await A.state();
    const dx = Math.floor(sa.pos[0]) - 2, dz = Math.floor(sa.pos[2]), dy = groundHeight(dx, dz) - 1;
    const nBl0 = sa.inv.filter((x) => x[0] === I.Blocks).reduce((n, x) => n + x[1], 0);
    await A.aimAt([dx + 0.5, dy + 0.98, dz + 0.5]);
    await sleep(200);
    await A.click('left', 700);   // (2026-12-14) breaking takes a hold now
    await sleep(500);
    sa = await A.state();
    const nBl1 = sa.inv.filter((x) => x[0] === I.Blocks).reduce((n, x) => n + x[1], 0);
    check('T5b the shovel digs a ground block and gives a block', sa.heldItem === I.Shovel && nBl1 === nBl0 + 1,
      `held ${sa.heldItem}, blocks ${nBl0} -> ${nBl1}`);

    // ---------------- T6: grenade throw
    await A.tp(1, 0);
    await B.tp(0, 0);
    await A.give(I.Grenade, 1);
    await A.select(I.Grenade);
    const nGren = (await A.state()).inv.filter((x) => x[0] === I.Grenade).reduce((n, x) => n + x[1], 0);
    sb = await B.state();
    const hpB1 = sb.hp;
    await A.look(Math.PI / 2, -1.45);  // facing -X (toward B), dropping it almost straight down between both
    await A.click('left');
    sb = await B.waitFor((s) => s.events[E.Boom] >= 1, 4000);
    await sleep(300);
    sa = await A.state(); sb = await B.state();
    check('T6 grenade explodes (both see it) and damages B', sa.events[E.Boom] >= 1 && sb.events[E.Boom] >= 1 && sb.hp < hpB1,
      `hp ${hpB1} -> ${sb.hp}`);
    const nGren2 = sa.inv.filter((x) => x[0] === I.Grenade).reduce((n, x) => n + x[1], 0);
    check('T6 the thrown grenade left A\'s inventory', nGren2 === nGren - 1, `grenades ${nGren} -> ${nGren2}`);

    // ---------------- T7: apple heals
    await B.give(I.Apple, 1);
    await B.select(I.Apple);
    sb = await B.state();
    const hpB2 = sb.hp;
    await B.click('left');
    sb = await B.waitFor((s) => s.hp > hpB2, 2000);
    check('T7 eating an apple heals 20 HP', sb && sb.hp === Math.min(100, hpB2 + 20) && sb.events[E.Heal] >= 1, `hp ${hpB2} -> ${sb ? sb.hp : '?'}`);

    // ---------------- T8: jump potion
    await A.give(I.Jump, 1);
    await A.select(I.Jump);
    await A.click('left');
    sa = await A.waitFor((s) => s.buffs[1] > 15, 2000);
    check('T8 drinking the jump potion gives the buff', !!sa, sa ? `jump ${sa.buffs[1].toFixed(1)} s` : '');
    sa = await A.state();
    const y0 = sa.pos[1];
    let peak = y0;
    await A.key('Space', true);
    const tj = Date.now();
    while (Date.now() - tj < 700) { const s = await A.state(); peak = Math.max(peak, s.pos[1]); await sleep(20); }
    await A.key('Space', false);
    check('T8 the buffed jump is higher than 2.3 blocks (normal: 1.4)', peak - y0 > 2.3, `jump ${(peak - y0).toFixed(2)}`);
    sb = await B.state();
    const aRemote = sb.remotes.find((r) => r.id === sa.id);
    check('T8 B sees A\'s buff', aRemote && (aRemote.buffs & 2) === 2, aRemote ? `bits ${aRemote.buffs}` : '');
    await sleep(800);

    // ---------------- T9: fall damage, elimination, winner, next round
    sb = await B.state();
    const hpB3 = sb.hp;
    await B.tpAir(-1, 30, 0);  // drop B from high in the sky
    sb = await B.waitFor((s) => !s.alive, 5000);
    await sleep(300);
    sb = await B.state(); sa = await A.state();
    check('T9 a long fall kills B (fall damage)', sb && !sb.alive && sb.hp === 0,
      `hp ${hpB3} -> ${sb.hp}, alive ${sb.alive}, pos ${sb.pos.map((v) => v.toFixed(1))}, kills seen ${sb.events[E.Kill]}`);
    sa = await A.waitFor((s) => s.round.state === 3, 3000);
    sb = await B.state();
    check('T9 A is the last one standing and wins the round', sa && sa.round.winner === sa.id && sa.wins === 1 &&
      sb.remotes.find((r) => r.id === sa.id).wins === 1, sa ? `winner ${sa.round.winner} wins ${sa.wins}` : '');
    check('T9 dead B spectates with a free camera', !sb.alive && sb.spec[1] > 0);
    await sleep(400);
    await A.shot('t9_winner_A.png');
    await B.shot('t9_spectator_B.png');
    sa = await A.waitFor((s) => s.round.state === 1 && s.round.n === 2, 9000);
    sb = await B.waitFor((s) => s.round.state === 1 && s.alive, 2000);
    check('T9 a new round starts: both back on pillars with empty hands', sa && sb && sa.pos[1] >= 26 && sb.pos[1] >= 26 &&
      sa.inv.every((x, i) => (i === 0 ? x[0] === I.Shovel : x[1] === 0)) && sb.inv.every((x, i) => (i === 0 ? x[0] === I.Shovel : x[1] === 0)) &&
      sa.blocks.length === 0,
      sa && sb ? `A ${sa.pos.map((v) => v.toFixed(1))} B ${sb.pos.map((v) => v.toFixed(1))}` : 'no new round');
    // ---------------- T10: loot crate -> toxic gas released -> gas rises and hurts players inside it
    sa = await A.waitFor((s) => s.round.state === 2 && s.round.n === 2, 9000);
    sb = await B.waitFor((s) => s.round.state === 2, 2000);
    const a = (Math.PI / 10), kx = Math.floor(11 * Math.cos(a)), kz = Math.floor(11 * Math.sin(a)), ky = groundHeight(kx, kz);
    await B.tp(kx + 2, kz);
    await B.tap('Digit1');  // shovel
    await sleep(150);
    await B.aimAt([kx + 0.5, ky + 0.5, kz + 0.5]);
    await sleep(200);
    await B.click('left', 800);   // hold to break the crate
    sb = await B.waitFor((s) => s.events[16] >= 1, 3000);
    // (2026-12) a crate no longer releases the gas (the match clock does); the test request releases it now
    await A.sendRaw({ t: 'gas' });
    sb = await B.waitFor((s) => s.events[16] >= 1 && s.events[17] >= 1, 3000);
    sa = await A.waitFor((s) => s.events[17] >= 1, 2000);
    check('T10 digging a crate gives loot; the released gas reaches everyone', sb && sa &&
      sb.inv.filter((x) => x[1] > 0).length >= 2, sb ? `B inv ${JSON.stringify(sb.inv.filter((x) => x[1] > 0))}` : 'no crate/gas events');
    await B.shot('t10_gas_released_B.png');
    await A.sendRaw({ t: 'gas' });  // test request: rise now (instead of waiting a minute)
    await sleep(300);
    await A.sendRaw({ t: 'gas' });
    await sleep(12500);             // two rises of 4 blocks, 6 s each -> height 11
    sb = await B.state();
    check('T10 players inside the gas take damage', sb.hp < 100 || !sb.alive, `B hp ${sb.hp}, alive ${sb.alive}`);
    sa = await A.state();
    await A.look(sa.yaw, -0.6);
    await sleep(400);
    await A.shot('t10_gas_from_pillar_A.png');
    if (sb.alive) await B.shot('t10_inside_gas_B.png');
    sa = await A.state();
    check('T10 the player on the pillar is safe above the gas', sa.alive && sa.hp === 100, `A hp ${sa.hp}`);
    sa = await A.state(); sb = await B.state();
    console.log(`\nFPS (headless, software WebGL): A ${sa.fps}, B ${sb.fps}; ping A ${sa.pingMs.toFixed(1)} ms`);
  } catch (e) {
    console.error('ERROR', e);
    check('test run completed without exceptions', false, String(e));
  } finally {
    A.kill();
    B.kill();
  }
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots in tests/results/`);
  process.exit(failed.length ? 1 : 0);
}

main();
