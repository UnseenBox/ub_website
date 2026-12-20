// Training room (first-time players): hello m=3 -> a private room with the training course, a target dummy,
// no rounds, items handed out by tutorial steps. Usage: node tests\training_test.mjs [--url ws://localhost:8090/ws]
const args = process.argv.slice(2);
const URL_ = (() => { const i = args.indexOf('--url'); return i >= 0 ? args[i + 1] : 'ws://localhost:8090/ws'; })();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const connect = () => new Promise((res, rej) => { const ws = new WebSocket(URL_); const c = { ws, msgs: [] };
  ws.onmessage = (m) => c.msgs.push(JSON.parse(m.data)); ws.onopen = () => res(c); ws.onerror = rej; });
const send = (c, o) => c.ws.send(JSON.stringify(o));
const lastSnap = (c) => [...c.msgs].reverse().find((m) => m.t === 'snap');
async function waitFor(fn, ms = 5000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(40); } return !!fn(); }

async function main() {
  const A = await connect();
  send(A, { t: 'hello', v: 7, nm: 'Newbie', m: 3, bt: 0 });
  await waitFor(() => A.msgs.some((m) => m.t === 'welcome'));
  const w = A.msgs.find((m) => m.t === 'welcome');
  check('training room: private, welcome received', w && w.pv === 1);
  // course: 7x7 deck (CellPillarTop = 8) at y 29 around pillar 0 (30, 0) a 5x5 lower deck at y 23, and three dirt blocks to learn digging
  const deck = w.b.filter((c) => c[3] === 8 && c[1] === 29).length;
  const lower = w.b.filter((c) => c[3] === 8 && c[1] === 23).length;
  check('the course is built (deck + lower deck)', deck >= 48 && lower === 25, `deck ${deck} lower ${lower}`);
  const dummy = w.ps.find((p) => p.bot);
  check('a target dummy is in the room', dummy && dummy.nm === 'Target Dummy', dummy ? dummy.nm : 'none');
  await waitFor(() => lastSnap(A));
  await sleep(1500);
  const s = lastSnap(A);
  const me = s.pl.find((p) => p.id === w.id);
  check('no round starts (warm-up only, no random items)', s.rd.s === 0 && s.me.inv.filter((x) => x[1] > 0).length === 1,
        `state ${s.rd.s} items ${s.me.inv.filter((x) => x[1] > 0).length}`);
  check('player stands on the deck', me && me.p[1] === 30 && Math.abs(me.p[0] - 29.5) < 0.6, me ? me.p.join(',') : '');
  const d = s.pl.find((p) => p.id === dummy.id);
  await sleep(1500);
  const d2 = lastSnap(A).pl.find((p) => p.id === dummy.id);
  check('the dummy stands still on the deck', d && d2 && d.p[1] === 30 && Math.hypot(d2.p[0] - d.p[0], d2.p[2] - d.p[2]) < 0.01);
  const dirt = w.b.filter((c) => c[1] === 30 && c[2] === 3 && c[3] !== 0).length;
  check('three dirt blocks stand on the deck', dirt === 3, `dirt ${dirt}`);
  send(A, { t: 'tut', s: 7 });
  await waitFor(() => lastSnap(A).me.inv.some((x) => x[0] === 18 && x[1] > 0), 2000);
  check('tutorial step 7 gives the Gust Cannon', lastSnap(A).me.inv.some((x) => x[0] === 18 && x[1] > 0));
  send(A, { t: 'tut', s: 7 });
  await sleep(500);
  check('repeating a step does not stack items', lastSnap(A).me.inv.filter((x) => x[0] === 18).reduce((n, x) => n + x[1], 0) === 6);
  // a second human cannot get the training without its own hello m=3: quick play goes elsewhere
  const B = await connect();
  send(B, { t: 'hello', v: 7, nm: 'Other' });
  await waitFor(() => B.msgs.some((m) => m.t === 'welcome'));
  check('quick play never lands in a training room', B.msgs.find((m) => m.t === 'welcome').rm !== w.rm);
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  A.ws.close(); B.ws.close();
  process.exit(passed === results.length ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
