// Vote test with raw WebSocket clients against a fresh server started with --test.
// Two players A and B join, wait for Live, then test voting scenarios.
// Usage: node tests\vote_test.mjs [--url ws://localhost:8097/ws]
const args = process.argv.slice(2);
const URL_ = (() => { const i = args.indexOf('--url'); return i >= 0 ? args[i + 1] : 'ws://localhost:8097/ws'; })();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };

const E = { VoteStart: 19, VoteEnd: 20 };

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL_);
    const c = { ws, msgs: [], seq: 0 };
    ws.onmessage = (m) => c.msgs.push(JSON.parse(m.data));
    ws.onopen = () => resolve(c);
    ws.onerror = reject;
  });
}
const send = (c, o) => c.ws.send(JSON.stringify(o));
const lastSnap = (c) => [...c.msgs].reverse().find((m) => m.t === 'snap');
const me = (c) => lastSnap(c).pl.find((p) => p.id === c.id);
const evs = (c, e, f = () => true) => c.msgs.filter((m) => m.t === 'ev' && m.e === e && f(m));
async function waitFor(fn, ms = 6000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(40); } return !!fn(); }
// keep both clients' input streams alive
async function idle(c, ticks) { for (let i = 0; i < ticks; i += 2) { send(c, { t: 'in', i: [[++c.seq, 0, 0, 0, 0, 0], [++c.seq, 0, 0, 0, 0, 0]] }); await sleep(33); } }

async function main() {
  const A = await connect(), B = await connect();
  for (const c of [A, B]) send(c, { t: 'hello', v: 7 });
  await waitFor(() => A.msgs.some((m) => m.t === 'welcome') && B.msgs.some((m) => m.t === 'welcome'));
  A.id = A.msgs.find((m) => m.t === 'welcome').id;
  B.id = B.msgs.find((m) => m.t === 'welcome').id;

  // 1. wait until a snapshot has rd.s === 2 (Live). CHECK it happens within 15 s.
  await waitFor(() => lastSnap(A) && lastSnap(A).rd.s === 2, 15000);
  check('round is live', lastSnap(A).rd.s === 2);
  await idle(A, 10); await idle(B, 10);

  const oldRound = lastSnap(A).rd.n;

  // 2. A sends {t:'vote',y:1}. CHECK an ev with e:19 and a = A's id arrives; CHECK rd.vs > 0, rd.vy === 1, rd.vq === 2; CHECK A's me.mv === 1.
  send(A, { t: 'vote', y: 1 });
  await waitFor(() => evs(A, E.VoteStart, (m) => m.a === A.id).length > 0, 2000);
  await sleep(100);
  const vs1 = evs(A, E.VoteStart, (m) => m.a === A.id);
  check('VoteStart event from A', vs1.length === 1 && vs1[0].a === A.id, vs1.length ? `a=${vs1[0].a}` : 'no event');
  check('rd.vs > 0 (vote time left)', lastSnap(A).rd.vs > 0, `vs=${lastSnap(A).rd.vs}`);
  check('rd.vy === 1 (yes count)', lastSnap(A).rd.vy === 1, `vy=${lastSnap(A).rd.vy}`);
  check('rd.vq === 2 (votes needed)', lastSnap(A).rd.vq === 2, `vq=${lastSnap(A).rd.vq}`);
  check('A me.mv === 1', lastSnap(A).me.mv === 1, `mv=${lastSnap(A).me.mv}`);
  await idle(A, 10); await idle(B, 10);

  // 3. B sends {t:'vote',y:0}. CHECK an ev e:20 with n:0 arrives within 2 s (it can no longer pass: 2 humans, 1 no, needs 2), and the round number rd.n is unchanged and rd.s is still 2.
  send(B, { t: 'vote', y: 0 });
  await waitFor(() => evs(A, E.VoteEnd, (m) => m.n === 0).length > 0, 2000);
  await sleep(100);
  const ve1 = evs(A, E.VoteEnd, (m) => m.n === 0);
  check('VoteEnd event with n=0 (failed)', ve1.length === 1, ve1.length ? `n=${ve1[0].n}` : 'no event');
  check('round number unchanged', lastSnap(A).rd.n === oldRound, `round=${lastSnap(A).rd.n}`);
  check('rd.s still 2 (Live)', lastSnap(A).rd.s === 2, `s=${lastSnap(A).rd.s}`);
  await idle(A, 10); await idle(B, 10);

  // 4. A sends y:1 again at once: CHECK no new e:19 within 1.5 s (cooldown).
  send(A, { t: 'vote', y: 1 });
  await sleep(1500);
  const vs2 = evs(A, E.VoteStart, (m) => m.a === A.id);
  check('no new VoteStart from A during cooldown', vs2.length === 1, `got ${vs2.length} VoteStart events`);
  await idle(A, 10); await idle(B, 10);

  // 5. B sends y:1 (B has no cooldown): CHECK e:19 with a = B. Then A sends y:1: CHECK e:20 with n:1 arrives, a {t:'reset'} message arrives, and later snapshots show rd.n = old round + 1 and rd.s = 1 (Countdown) or 2.
  send(B, { t: 'vote', y: 1 });
  await waitFor(() => evs(A, E.VoteStart, (m) => m.a === B.id).length > 0, 2000);
  await sleep(100);
  const vs3 = evs(A, E.VoteStart, (m) => m.a === B.id);
  check('VoteStart event from B', vs3.length === 1 && vs3[0].a === B.id, vs3.length ? `a=${vs3[0].a}` : 'no event');
  await idle(A, 10); await idle(B, 10);

  send(A, { t: 'vote', y: 1 });
  await waitFor(() => evs(A, E.VoteEnd, (m) => m.n === 1).length > 0, 2000);
  await sleep(100);
  const ve2 = evs(A, E.VoteEnd, (m) => m.n === 1);
  check('VoteEnd event with n=1 (passed)', ve2.length === 1, ve2.length ? `n=${ve2[0].n}` : 'no event');

  // Check for reset message
  await waitFor(() => A.msgs.some((m) => m.t === 'reset'), 2000);
  check('reset message received after vote passed', A.msgs.some((m) => m.t === 'reset'));

  // Wait for new round snapshots
  await waitFor(() => lastSnap(A) && lastSnap(A).rd.n === oldRound + 1, 5000);
  check('new round number is old + 1', lastSnap(A).rd.n === oldRound + 1, `round=${lastSnap(A).rd.n}`);
  check('new round state is Countdown (1) or Live (2)', lastSnap(A).rd.s === 1 || lastSnap(A).rd.s === 2, `s=${lastSnap(A).rd.s}`);

  for (const c of [A, B]) try { c.ws.close(); } catch { }
  await sleep(200);
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} vote checks passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });