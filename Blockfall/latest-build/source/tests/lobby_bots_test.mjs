// Rooms and bots (raw WebSocket clients, server started with --test and bots on):
// quick play opens a public room filled with bots, a second quick player joins the same room, private rooms
// with and without bots, join by code, unknown codes, name/look sanitizing, empty rooms close, and bots that
// actually play (move, use items, build, open crates) until a round ends.
// Usage: node tests\lobby_bots_test.mjs [--url ws://localhost:8090/ws] [--long 0]
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const URL_ = arg('--url', 'ws://localhost:8090/ws');
const LONG = arg('--long', '1') !== '0';   // the round-ends-with-bots check takes up to 8.5 minutes (8 min = draw)
const V = 7;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };
const E = { Join: 0, Leave: 1, Swing: 2, Shot: 3, Throw: 4, Hit: 5, Kill: 7, ItemGet: 9, RoundStart: 13, RoundEnd: 14, CrateOpen: 16 };

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL_);
    const c = { ws, msgs: [], closed: false, seq: 0 };
    ws.onmessage = (m) => c.msgs.push(JSON.parse(m.data));
    ws.onclose = () => { c.closed = true; };
    ws.onopen = () => resolve(c);
    ws.onerror = reject;
  });
}
const send = (c, o) => c.ws.send(JSON.stringify(o));
const find = (c, t) => c.msgs.find((m) => m.t === t);
const lastSnap = (c) => [...c.msgs].reverse().find((m) => m.t === 'snap');
const events = (c, e, f = () => true) => c.msgs.filter((m) => m.t === 'ev' && m.e === e && f(m));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(50); } return !!fn(); }
async function hello(o) {
  const c = await connect();
  send(c, Object.assign({ t: 'hello', v: V, nm: 'Tester', lk: [0, 1, 1, 0, 0, 0, 0], m: 0 }, o));
  await waitFor(() => find(c, 'welcome') || find(c, 'reject'), 4000);
  const w = find(c, 'welcome');
  if (w) c.id = w.id;
  return c;
}
// keep a raw client "alive" (it sends idle inputs like a real client)
function keepIdle(c) {
  c.idle = setInterval(() => { if (!c.closed) send(c, { t: 'in', i: [[++c.seq, 0, 0, 0, 0, 0], [++c.seq, 0, 0, 0, 0, 0]] }); }, 33);
}
function close(c) { if (c.idle) clearInterval(c.idle); c.ws.close(); }

async function main() {
  // ---- quick play: a new public room filled with bots
  const A = await hello({ nm: 'Alice<b>!!', lk: [1, 4, 5, 8, 9, 5, 6] });
  keepIdle(A);
  const wa = find(A, 'welcome');
  check('quick play gives a public room with a 5-letter code', wa && /^[A-Z2-9]{5}$/.test(wa.rm) && wa.pv === 0, wa && wa.rm);
  await waitFor(() => A.msgs.filter((m) => m.t === 'pi').length >= 5, 3000);
  const bots = A.msgs.filter((m) => m.t === 'pi' && m.bot === 1);
  check('a lone player gets 5 bots (6 players)', bots.length === 5, `bots ${bots.length}`);
  check('bots have distinct names and looks', new Set(bots.map((b) => b.nm)).size === bots.length && bots.every((b) => b.lk.length === 14));
  const meA = wa.ps.find((p) => p.id === A.id);
  check('name is sanitized, look kept', meA && meA.nm === 'Aliceb' && JSON.stringify(meA.lk) === '[1,4,5,8,9,5,6,0,0,0,0,0,0,0]', JSON.stringify(meA));
  await waitFor(() => lastSnap(A) && lastSnap(A).rd.s === 2, 9000);
  check('with bots the round starts right away (live within 9 s)', lastSnap(A) && lastSnap(A).rd.s === 2 && lastSnap(A).pl.length === 6);

  // ---- a second quick player lands in the same room
  const B = await hello({ nm: 'Bob' });
  keepIdle(B);
  check('second quick-play player joins the same public room', find(B, 'welcome') && find(B, 'welcome').rm === wa.rm);
  check('the new player is announced to the room with name and look', await waitFor(() => A.msgs.some((m) => m.t === 'pi' && m.nm === 'Bob'), 2000));

  // ---- private rooms
  const C = await hello({ nm: 'Carol', m: 1, bt: 0 });
  keepIdle(C);
  const wc = find(C, 'welcome');
  check('create: private room without bots', wc && wc.pv === 1 && wc.rm !== wa.rm && wc.ps.length === 1, wc && `${wc.rm} ${wc.ps.length}`);
  const D = await hello({ nm: 'Dave', m: 2, c: wc.rm.toLowerCase() });
  keepIdle(D);
  check('join by code (any case) enters the private room', find(D, 'welcome') && find(D, 'welcome').rm === wc.rm && find(D, 'welcome').ps.length === 2);
  const Q = await hello({ nm: 'Quinn' });
  check('quick play never lands in a private room', find(Q, 'welcome') && find(Q, 'welcome').rm !== wc.rm);
  close(Q);
  const X = await hello({ m: 2, c: 'ZZZZZ' });
  check('unknown room code is rejected', find(X, 'reject') && find(X, 'reject').c === 'notfound', JSON.stringify(find(X, 'reject')));
  const P = await hello({ nm: 'Pat', m: 1, bt: 1 });
  check('create with bots: private room with 5 bots', find(P, 'welcome') && find(P, 'welcome').pv === 1 &&
    (await waitFor(() => P.msgs.filter((m) => m.t === 'pi' && m.bot === 1).length === 5, 2000)));
  close(P);

  // ---- room list (the menu's Browse Rooms): public rooms only, then the server hangs up
  const listRooms = async () => {
    const c = await connect();
    send(c, { t: 'rooms', v: V });
    await waitFor(() => find(c, 'rooms') && c.closed, 3000);
    return c;
  };
  let L = await listRooms();
  let lr = find(L, 'rooms');
  const rowA = lr && lr.r.find((r) => r.c === wa.rm);
  check('room list shows the public room with host, humans, bots, round state', rowA && rowA.h >= 2 && rowA.b >= 1 &&
    rowA.n === 'Aliceb' && typeof rowA.s === 'number' && lr.mx === 10, JSON.stringify(rowA));
  check('room list hides private rooms', lr && !lr.r.some((r) => r.c === wc.rm));
  check('the server closes the connection after the room list', L.closed);
  const G = await hello({ nm: 'Gina', m: 1, bt: 0, pb: 1 });
  keepIdle(G);
  const wg = find(G, 'welcome');
  check('create a public room', wg && wg.pv === 0 && wg.rm !== wa.rm && wg.ps.length === 1, wg && `${wg.rm} pv ${wg.pv}`);
  L = await listRooms();
  lr = find(L, 'rooms');
  check('a created public room is listed and joinable by its code', lr && lr.r.some((r) => r.c === wg.rm && r.h === 1 && r.b === 0));
  close(G);
  const code = wc.rm;
  close(C); close(D);
  await sleep(1800);
  const Y = await hello({ m: 2, c: code });
  check('an empty room closes', find(Y, 'reject') && find(Y, 'reject').c === 'notfound');
  close(B);

  // ---- bots play: A stays idle; bots must move, use items and build
  const t0 = Date.now();
  const startPos = new Map();
  for (const p of lastSnap(A).pl) startPos.set(p.id, p.p);
  // sample every second: a bot that keeps the same position AND view for 8 s in a row is "frozen"
  const frozenRun = new Map(), worst = new Map();
  let prevSnap = lastSnap(A);
  for (let i = 0; i < 25; ++i) {
    await sleep(1000);
    const cur = lastSnap(A);
    for (const p of cur.pl) {
      const q = prevSnap.pl.find((x) => x.id === p.id);
      if (!q || p.id === A.id || !p.a) { frozenRun.set(p.id, 0); continue; }
      const same = Math.hypot(p.p[0] - q.p[0], p.p[1] - q.p[1], p.p[2] - q.p[2]) < 0.05 && Math.abs(p.y - q.y) < 0.02;
      const run = same ? (frozenRun.get(p.id) || 0) + 1 : 0;
      frozenRun.set(p.id, run);
      worst.set(p.id, Math.max(worst.get(p.id) || 0, run));
    }
    prevSnap = cur;
  }
  const frozenBots = [...worst.entries()].filter(([, r]) => r >= 8);
  check('no bot stands frozen (same spot and view) for 8 s', frozenBots.length === 0, `longest still runs ${JSON.stringify([...worst.values()])}`);
  const s = lastSnap(A);
  const moved = s.pl.filter((p) => p.id !== A.id && startPos.has(p.id) && (Math.hypot(p.p[0] - startPos.get(p.id)[0], p.p[2] - startPos.get(p.id)[2]) > 1.5 || Math.abs(p.p[1] - startPos.get(p.id)[1]) > 1.5));
  const acts = events(A, E.Swing).length + events(A, E.Shot).length + events(A, E.Throw).length + events(A, E.Hit).length +
               A.msgs.filter((m) => m.t === 'ev' && (m.e === 10 || m.e === 11)).length;  // heal / buff
  const built = A.msgs.filter((m) => m.t === 'blk').length;
  check('bots move around within 25 s', moved.length >= 1 || built > 10, `moved ${moved.length}, block changes ${built}`);
  if (!LONG) check('bots use items (attack / throw / heal / buff)', acts >= 1, `actions ${acts}`);
  if (!LONG) check('bots build or dig', built >= 1, `block changes ${built}`);

  if (LONG) {
    // a round must end (last one standing or draw) even when the only human does nothing
    const ended = await waitFor(() => events(A, E.RoundEnd).length > 0, 500000);
    const crates = events(A, E.CrateOpen).length;
    const builtAll = A.msgs.filter((m) => m.t === 'blk').length;
    check('bots build or dig during the round (random items decide when)', builtAll >= 1, `block changes ${builtAll}`);
    const actsAll = events(A, E.Swing).length + events(A, E.Shot).length + events(A, E.Throw).length + events(A, E.Hit).length +
                    A.msgs.filter((m) => m.t === 'ev' && (m.e === 10 || m.e === 11)).length;
    check('bots use items during the round (attack / throw / heal / buff)', actsAll >= 1, `actions ${actsAll}`);
    check('a round with bots and an idle human ends', ended, `after ${((Date.now() - t0) / 1000).toFixed(0)} s, crates opened ${crates}, kills ${events(A, E.Kill).length}`);
    if (ended) {
      const ok = await waitFor(() => lastSnap(A) && lastSnap(A).rd.s === 1, 9000);
      check('the next round starts in the same room', ok && find(A, 'welcome').rm === wa.rm);
    }
  }
  close(A);
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  process.exit(passed === results.length ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
