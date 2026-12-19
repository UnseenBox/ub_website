// Shop / economy update (2026-12): server checks with raw WebSocket clients against a fresh --test --bots 0 server.
// Equipped cosmetics travel in the look, thrown items land and are picked up by walking over them, breaking takes
// time (server pace), eliminations leave the killer's tombstone (or the environment marker), and the round end
// sends each player their coin reward + challenge stats computed by the server.
// Usage: node tests\economy_test.mjs [--url ws://localhost:8090/ws]
const args = process.argv.slice(2);
const URL_ = (() => { const i = args.indexOf('--url'); return i >= 0 ? args[i + 1] : 'ws://localhost:8090/ws'; })();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const I = { Blocks: 1, Gust: 18 };
const E = { Kill: 7, RoundEnd: 14, Pickup: 33, Tomb: 34 };
const ST = { Pushes: 0, Items: 1, Alive: 2, Placed: 3, Kills: 4, Airbag: 5, Wins: 6, Dug: 7, Pickups: 8, Matches: 9 };

function groundHeight(x, z) {  // JS copy of World::GroundHeight
  const fx = x + 0.5, fz = z + 0.5, r = Math.hypot(fx, fz), a = Math.atan2(fz, fx);
  const edge = 38 + 2.2 * Math.sin(3 * a + 0.7) + 1.4 * Math.sin(5 * a + 2.1) + 0.8 * Math.sin(9 * a);
  if (r > edge) return 0;
  if (r > edge - 3) return 4;
  const h = 1.6 * Math.sin(fx * 0.13 + 1.0) * Math.cos(fz * 0.11 - 0.5) + 1.2 * Math.sin((fx + fz) * 0.07);
  return 4 + Math.max(0, Math.min(2, Math.round(h)));
}
function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL_);
    const c = { ws, msgs: [], seq: 0, world: new Map() };
    ws.onmessage = (m) => {
      const o = JSON.parse(m.data);
      c.msgs.push(o);
      if (o.t === 'blk') c.world.set(o.c.join(','), o.v);
      if (o.t === 'blks' || o.t === 'fall') for (const x of o.c) c.world.set(x.slice(0, 3).join(','), o.t === 'fall' ? 0 : x[3]);
    };
    ws.onopen = () => resolve(c);
    ws.onerror = reject;
  });
}
const send = (c, o) => c.ws.send(JSON.stringify(o));
const lastSnap = (c) => [...c.msgs].reverse().find((m) => m.t === 'snap');
const me = (c) => lastSnap(c).pl.find((p) => p.id === c.id);
const inv = (c) => lastSnap(c).me.inv;
const evs = (c, e, f = () => true) => c.msgs.filter((m) => m.t === 'ev' && m.e === e && f(m));
const cell = (c, x, y, z) => c.world.get([x, y, z].join(','));
async function waitFor(fn, ms = 6000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(40); } return !!fn(); }
async function tp(c, x, y, z) { send(c, { t: 'tp', p: [x, y, z] }); await sleep(450); }
async function tpG(c, x, z) { await tp(c, x + 0.5, groundHeight(x, z) + 0.1, z + 0.5); }
async function hold(c, item, n = 1) {
  send(c, { t: 'give', i: item, n });
  await sleep(250);
  const slot = inv(c).findIndex((x) => x[0] === item && x[1] > 0);
  send(c, { t: 'sel', s: slot });
  await sleep(120);
  return slot;
}
async function hello(c, o) {
  send(c, Object.assign({ t: 'hello', v: 7 }, o));
  await waitFor(() => c.msgs.some((m) => m.t === 'welcome'));
  const w = c.msgs.find((m) => m.t === 'welcome');
  c.id = w.id;
  return w;
}

async function main() {
  const A = await connect(), B = await connect(), C = await connect();
  // A wears: Galaxy skin 14, crown 10, no face, wings 4, galaxy item skin 7, lightning 5, vortex tombstone 7
  const lookA = [0, 1, 1, 0, 0, 0, 0, 14, 10, 0, 4, 7, 5, 7];
  const wa = await hello(A, { nm: 'Alice', m: 1, bt: 0, lk: lookA });
  await hello(B, { nm: 'Bob', m: 2, c: wa.rm });
  await hello(C, { nm: 'Cara', m: 2, c: wa.rm, lk: [0, 1, 1, 0, 0, 0, 0, 99, 0, 0, 0, 0, 0, 0] });
  const aInfo = B.msgs.find((m) => m.t === 'pi' && m.id === A.id) || (B.msgs.find((m) => m.t === 'welcome').ps || []).find((p) => p.id === A.id);
  check('equipped cosmetics reach the other players in the look', aInfo && JSON.stringify(aInfo.lk) === JSON.stringify(lookA), aInfo && JSON.stringify(aInfo.lk));
  const cInfo = A.msgs.find((m) => m.t === 'pi' && m.id === C.id);
  check('an unknown cosmetic id is cleared (no crash, no fake item)', cInfo && cInfo.lk[7] === 0, cInfo && JSON.stringify(cInfo.lk));
  await waitFor(() => lastSnap(A) && lastSnap(A).rd.s === 2, 12000);
  check('round is live', lastSnap(A).rd.s === 2);

  // ---- throw (G) and walk-over pickup
  await tpG(A, 4, 4); await tpG(B, 12, 12); await tpG(C, -12, -12);
  await hold(A, I.Blocks, 10);
  send(A, { t: 'thr' });
  await sleep(300);
  const drop = () => (lastSnap(A).en || []).find((e) => e.k === 5);
  const d0 = drop();
  check('throwing the held stack makes a dropped item (10 blocks)', d0 && d0.a === I.Blocks && Math.round(d0.r) === 10, JSON.stringify(d0));
  check('the thrower no longer has it', !inv(A).some((x) => x[0] === I.Blocks && x[1] > 0));
  await waitFor(() => drop() && Math.abs(drop().p[1] - (groundHeight(Math.floor(drop().p[0]), Math.floor(drop().p[2])) + 0.2)) < 0.3, 2500);
  const dl = drop();
  check('the dropped item falls and lands on the ground', dl && Math.abs(dl.p[1] - (groundHeight(Math.floor(dl.p[0]), Math.floor(dl.p[2])) + 0.2)) < 0.3,
        dl && JSON.stringify(dl.p));
  await tp(B, dl.p[0], dl.p[1] - 0.1, dl.p[2]);
  await waitFor(() => evs(B, E.Pickup, (m) => m.a === B.id).length > 0, 1500);
  const pk = evs(B, E.Pickup, (m) => m.a === B.id)[0];
  await sleep(150);
  check('walking over it picks it up (Pickup event, 10 blocks)', pk && pk.b === I.Blocks && pk.n === 10 &&
        inv(B).some((x) => x[0] === I.Blocks && x[1] === 10), JSON.stringify(pk));
  check('the drop is gone', !drop());

  // ---- breaking takes time: the server refuses the next break before most of the dig time
  const bx = -6, bz = 8, gy = groundHeight(bx, bz);
  await tpG(B, bx - 2, bz);
  const bs = inv(B).findIndex((x) => x[0] === I.Blocks);
  send(B, { t: 'sel', s: bs }); await sleep(100);
  send(B, { t: 'bld', pl: 1, c: [bx, gy, bz] }); await sleep(150);
  send(B, { t: 'bld', pl: 1, c: [bx, gy, bz + 1] }); await sleep(150);
  check('two blocks placed', cell(B, bx, gy, bz) === 3 && cell(B, bx, gy, bz + 1) === 3);
  send(B, { t: 'sel', s: 8 }); await sleep(100);           // empty hand: built blocks take 2 x 0.3 s
  send(B, { t: 'bld', pl: 0, c: [bx, gy, bz] }); await sleep(120);
  send(B, { t: 'bld', pl: 0, c: [bx, gy, bz + 1] }); await sleep(150);
  const fast = cell(B, bx, gy, bz + 1);
  await sleep(500);
  send(B, { t: 'bld', pl: 0, c: [bx, gy, bz + 1] }); await sleep(200);
  check('a second break right away is refused; after the dig time it works', cell(B, bx, gy, bz) === 0 && fast === 3 &&
        cell(B, bx, gy, bz + 1) === 0, `first ${cell(B, bx, gy, bz)} fast ${fast} later ${cell(B, bx, gy, bz + 1)}`);

  // ---- elimination by A (gust into the void): A's vortex tombstone; C falls alone: environment marker
  await tpG(A, 0, 30); await tpG(B, 0, 32);          // near the island edge, B outside of A
  const g = await hold(A, I.Gust, 3);
  send(A, { t: 'use', s: g, y: Math.PI, p: 0.1 });    // yaw pi looks toward +Z
  await sleep(300);
  await tp(B, 0.5, -40, 70);                          // finish the fall quickly (credit stays with A for 8 s)
  await waitFor(() => evs(A, E.Tomb, (m) => m.b === B.id).length > 0, 2500);
  const tb = evs(A, E.Tomb, (m) => m.b === B.id)[0];
  check('kill credit: Kill event names A', evs(A, E.Kill, (m) => m.b === B.id && m.a === A.id).length > 0,
        JSON.stringify(evs(A, E.Kill, (m) => m.b === B.id)[0]));
  check("tombstone uses the killer's equipped tombstone (vortex = 7)", tb && tb.a === A.id && tb.n === 7, JSON.stringify(tb));
  check('a void death puts the tombstone on the last ground, not in the void', tb && tb.p[1] > 0, tb && JSON.stringify(tb.p));
  await tp(C, -60.5, -40, -60.5);
  await waitFor(() => evs(A, E.Tomb, (m) => m.b === C.id).length > 0, 2500);
  const tc = evs(A, E.Tomb, (m) => m.b === C.id)[0];
  check('no killer: environment marker (n -1), nobody credited', tc && tc.a === -1 && tc.n === -1, JSON.stringify(tc));

  // ---- round end: everyone who played from the start gets a server-computed reward
  await waitFor(() => A.msgs.some((m) => m.t === 'rwd') && B.msgs.some((m) => m.t === 'rwd'), 4000);
  const ra = A.msgs.find((m) => m.t === 'rwd'), rb = B.msgs.find((m) => m.t === 'rwd');
  check('winner A: reward message with a kill bonus and the kill stat', ra && ra.b.kill === 10 && ra.s[ST.Kills] === 1 &&
        ra.s[ST.Wins] === 1 && ra.c === ra.b.fin + ra.b.surv + ra.b.kill + ra.b.win + ra.b.mile, JSON.stringify(ra));
  check('short round (< 40 s): no finish / win coins (no farming quick rounds)', ra && ra.b.fin === 0 && ra.b.win === 0 && ra.s[ST.Matches] === 0);
  check('A pushed someone and used 2 items (stats)', ra && ra.s[ST.Pushes] >= 1 && ra.s[ST.Items] >= 1, ra && JSON.stringify(ra.s));
  check('B: pickup, placed and dug stats; no kills', rb && rb.s[ST.Pickups] === 1 && rb.s[ST.Placed] === 2 && rb.s[ST.Dug] === 2 &&
        rb.s[ST.Kills] === 0 && rb.b.kill === 0, rb && JSON.stringify(rb));

  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} economy checks passed`);
  for (const c of [A, B, C]) c.ws.close();
  process.exit(passed === results.length ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
