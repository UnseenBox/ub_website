// Server validation test with raw WebSocket clients (no browser): player limit, version check, round flow
// (countdown on pillars -> live with a random item each -> last one standing wins), fall damage, malformed
// input, and rejection of illegal build / use requests. Needs a fresh server started with --test.
// Usage: node tests\server_protocol_test.mjs [--url ws://localhost:8090/ws]
const args = process.argv.slice(2);
const URL_ = (() => { const i = args.indexOf('--url'); return i >= 0 ? args[i + 1] : 'ws://localhost:8090/ws'; })();
const V = 7;  // protocol version
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };

// item ids (shared/items.h)
const I = { None: 0, Blocks: 1, Sword: 2, Pistol: 3, Grenade: 5, Apple: 9, Speed: 11, Shovel: 16 };
// event ids (shared/protocol.h)
const E = { Join: 0, Leave: 1, Swing: 2, Shot: 3, Hit: 5, Kill: 7, Spawn: 8, ItemGet: 9, Heal: 10, BuffOn: 11, RoundStart: 13, RoundEnd: 14 };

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
const send = (c, o) => c.ws.send(typeof o === 'string' ? o : JSON.stringify(o));
const find = (c, t) => c.msgs.find((m) => m.t === t);
const lastSnap = (c) => [...c.msgs].reverse().find((m) => m.t === 'snap');
const me = (c) => { const s = lastSnap(c); return s && s.pl.find((p) => p.id === c.id); };
const events = (c, e, f = () => true) => c.msgs.filter((m) => m.t === 'ev' && m.e === e && f(m));
const invCount = (c, item) => { const s = lastSnap(c); return s ? s.me.inv.filter((x) => x[0] === item).reduce((a, x) => a + x[1], 0) : 0; };
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(50); } return !!fn(); }
// walk forward for `ticks` inputs (2 inputs per message, like the real client)
async function walk(c, ticks, yaw, buttons = 0) {
  for (let i = 0; i < ticks; i += 2) {
    send(c, { t: 'in', i: [[++c.seq, 1, 0, buttons, yaw, 0], [++c.seq, 1, 0, buttons, yaw, 0]] });
    await sleep(33);
  }
}
async function idle(c, ticks) {
  for (let i = 0; i < ticks; i += 2) { send(c, { t: 'in', i: [[++c.seq, 0, 0, 0, 0, 0], [++c.seq, 0, 0, 0, 0, 0]] }); await sleep(33); }
}

async function main() {
  // version mismatch is rejected
  const bad = await connect();
  send(bad, { t: 'hello', v: 999 });
  await sleep(300);
  check('wrong protocol version is rejected', !!find(bad, 'reject') && !find(bad, 'welcome'), JSON.stringify(find(bad, 'reject')));

  // one player alone: warm-up, on a pillar, gets an item right away
  const solo = await connect();
  send(solo, { t: 'hello', v: V });
  await waitFor(() => lastSnap(solo));
  solo.id = find(solo, 'welcome').id;
  await waitFor(() => events(solo, E.ItemGet, (m) => m.a === solo.id).length > 0, 2000);
  check('a lone player is in warm-up on a pillar and receives a random item',
    lastSnap(solo).rd.s === 0 && find(solo, 'welcome').a === 1 && find(solo, 'welcome').p[1] >= 26 &&
    events(solo, E.ItemGet, (m) => m.a === solo.id && m.n > 0).length === 1,
    `rd ${JSON.stringify(lastSnap(solo).rd)} spawn ${find(solo, 'welcome').p}`);
  solo.ws.close();
  await sleep(300);

  // 10 players fill one room (quick play); the 11th quick player gets a new room; joining the full room by code fails
  const clients = [];
  for (let i = 0; i < 11; i++) { const c = await connect(); send(c, { t: 'hello', v: V, nm: 'Tester' + i }); clients.push(c); await sleep(40); }
  await sleep(500);
  const roomOf = (c) => find(c, 'welcome') && find(c, 'welcome').rm;
  const mainRoom = roomOf(clients[0]);
  const welcomed = clients.filter((c) => roomOf(c) === mainRoom);
  for (const c of welcomed) c.id = find(c, 'welcome').id;
  const slots = welcomed.map((c) => find(c, 'welcome').slot);
  check('10 players accepted into one room with unique colors', welcomed.length === 10 && new Set(slots).size === 10, `slots ${slots}`);
  check('unique ids from the connection', new Set(welcomed.map((c) => c.id)).size === 10);
  const eleventh = clients[10];
  check('11th quick-play player gets a new room', roomOf(eleventh) && roomOf(eleventh) !== mainRoom, `${roomOf(eleventh)} vs ${mainRoom}`);
  eleventh.ws.close();
  const twelfth = await connect();
  send(twelfth, { t: 'hello', v: V, m: 2, c: mainRoom });
  await sleep(400);
  check('joining a full room by code is rejected', !!find(twelfth, 'reject') && find(twelfth, 'reject').c === 'full' && !find(twelfth, 'welcome'));
  await sleep(300);
  check('rejected connection is closed by the server', twelfth.closed);
  check('names reach the roster', find(clients[9], 'welcome').ps.some((p) => p.nm === 'Tester0'));
  const P = welcomed;

  // countdown: arena reset, everyone on a distinct pillar high in the sky, frozen
  await waitFor(() => P.every((c) => lastSnap(c) && lastSnap(c).rd.s === 1), 3000);
  check('two or more players start a countdown with a fresh arena', P.every((c) => lastSnap(c).rd.s === 1) && find(P[0], 'reset'));
  const spawns = P.map((c) => me(c).p);
  check('every player stands on a different pillar high above the ground',
    new Set(spawns.map((p) => `${Math.floor(p[0])},${Math.floor(p[2])}`)).size === 10 && spawns.every((p) => p[1] >= 26 && p[1] <= 34),
    spawns.map((p) => p.map((v) => v.toFixed(1)).join('/')).join(' '));
  let p1 = P[0], p2 = P[1];
  const before = me(p1).p;
  await walk(p1, 30, 0, 1);  // try to walk and jump during the countdown
  send(p1, { t: 'use', s: 0, y: 0, p: 0 });  // and to punch
  await sleep(300);
  const after = me(p1).p;
  check('players are frozen and cannot act during the countdown',
    Math.hypot(after[0] - before[0], after[2] - before[2]) < 0.01 && Math.abs(after[1] - before[1]) < 0.01 &&
    events(p1, E.Swing, (m) => m.a === p1.id).length === 0, `moved ${before} -> ${after}`);

  // live: RoundStart and one random item for everyone instantly
  await waitFor(() => P.every((c) => lastSnap(c).rd.s === 2), 7000);
  await sleep(300);
  check('the round goes live after the countdown', P.every((c) => lastSnap(c).rd.s === 2 && events(c, E.RoundStart).length === 1));
  // count the items received after the RoundStart event (the first players also got a warm-up item)
  const afterStart = (c) => c.msgs.slice(c.msgs.findIndex((m) => m.t === 'ev' && m.e === E.RoundStart));
  const got = P.map((c) => afterStart(c).filter((m) => m.t === 'ev' && m.e === E.ItemGet && m.a === c.id && m.n > 0).length);
  const filled = P.map((c) => lastSnap(c).me.inv.filter((x) => x[1] > 0 && x[0] !== I.Shovel).length);
  const shovels = P.map((c) => lastSnap(c).me.inv[0][0] === I.Shovel);
  check('every player has a shovel in slot 1 at round start', shovels.every(Boolean));
  check('every player receives exactly one random item at round start', got.every((n) => n === 1) && filled.every((n) => n === 1),
    `events ${got} slots ${filled}`);
  const kinds = new Set(P.map((c) => events(c, E.ItemGet, (m) => m.a === c.id).at(-1).b));
  check('the start items are random (not all the same)', kinds.size >= 2, `kinds ${[...kinds]}`);
  // the item checks below need a player whose start item does not interfere (blocks, pistol, apple, speed)
  p1 = P.find((c) => ![I.Blocks, I.Pistol, I.Apple, I.Speed].includes(events(c, E.ItemGet, (m) => m.a === c.id).at(-1).b));
  p2 = P.find((c) => c !== p1);
  check('next item timer runs (30 s)', lastSnap(p1).rd.ni > 25 && lastSnap(p1).rd.ni <= 30, `ni ${lastSnap(p1).rd.ni}`);

  // malformed messages are ignored and the connection survives
  send(p1, '{not json');
  send(p1, { t: 'in', i: [[1, 'x', 0, 0, 0, 0]] });
  send(p1, { t: 'bld', pl: 1, c: [1, 'q', 2] });
  send(p1, { t: 'use', s: 99, y: 0, p: 0 });
  send(p1, { t: 'nope' });
  await sleep(300);
  check('malformed messages do not disconnect or crash', !p1.closed && !!lastSnap(p1));

  // building: needs blocks in hand; illegal requests are refused
  const sp = me(p1).p;
  const [cx, cy, cz] = [Math.floor(sp[0]), Math.floor(sp[1]), Math.floor(sp[2])];
  // select an empty slot (the start item is in slot 0)
  send(p1, { t: 'sel', s: 4 });
  await sleep(150);
  const blkBefore = p1.msgs.filter((m) => m.t === 'blk').length;
  send(p1, { t: 'bld', pl: 1, c: [cx + 1, cy - 1, cz] });   // legal spot, but no blocks in hand
  await sleep(200);
  check('placing without blocks in hand is refused', p1.msgs.filter((m) => m.t === 'blk').length === blkBefore);
  send(p1, { t: 'give', i: I.Blocks, n: 5 });                // test-mode request (server started with --test)
  await sleep(200);
  check('test mode gives items into the selected empty slot', lastSnap(p1).me.inv[4][0] === I.Blocks && lastSnap(p1).me.inv[4][1] === 5);
  send(p1, { t: 'bld', pl: 1, c: [cx + 30, cy, cz] });       // far away
  await sleep(150);
  send(p1, { t: 'bld', pl: 1, c: [cx + 2, cy + 2, cz] });    // floating in the air, nothing to attach to
  await sleep(150);
  send(p1, { t: 'bld', pl: 0, c: [cx, cy - 1, cz] });        // removing the permanent pillar top
  await sleep(150);
  send(p1, { t: 'bld', pl: 1, c: [cx, cy, cz] });            // inside the player
  await sleep(150);
  send(p1, { t: 'bld', pl: 1, c: [500, 19, 0] });            // out of the world
  await sleep(300);
  check('illegal build requests are refused', p1.msgs.filter((m) => m.t === 'blk').length === blkBefore);
  send(p1, { t: 'bld', pl: 1, c: [cx + 1, cy - 1, cz] });   // next to the pillar top: legal
  await sleep(250);
  const placed = p2.msgs.find((m) => m.t === 'blk' && m.c.join() === `${cx + 1},${cy - 1},${cz}` && m.v === 3);
  const used = invCount(p1, I.Blocks);
  send(p1, { t: 'bld', pl: 0, c: [cx + 1, cy - 1, cz] });
  await sleep(250);
  const removed = p2.msgs.find((m) => m.t === 'blk' && m.c.join() === `${cx + 1},${cy - 1},${cz}` && m.v === 0);
  check('legal place uses a block, removing gives it back, both broadcast', placed && removed && used === 4 && invCount(p1, I.Blocks) === 5,
    `after place ${used}, after remove ${invCount(p1, I.Blocks)}`);

  // using items: wrong slot refused, cooldown enforced, ammo used up
  send(p1, { t: 'sel', s: 5 });
  send(p1, { t: 'give', i: I.Pistol, n: 3 });
  await sleep(250);
  send(p1, { t: 'use', s: 4, y: 0, p: 1.2 });                 // not the selected slot
  await sleep(200);
  check('using an item from a slot that is not selected is refused', events(p1, E.Shot).length === 0);
  for (let i = 0; i < 10; i++) send(p1, { t: 'use', s: 5, y: 0, p: 1.2 });  // 10 shots in one burst
  await sleep(250);
  check('server enforces the pistol cooldown (spam of 10 shots -> 1)', events(p1, E.Shot).length === 1, `shots ${events(p1, E.Shot).length}`);
  for (let i = 0; i < 4; i++) { send(p1, { t: 'use', s: 5, y: 0, p: 1.2 }); await sleep(350); }
  await sleep(200);
  check('the pistol is gone after its last round', events(p1, E.Shot).length === 3 && lastSnap(p1).me.inv[5][1] === 0,
    `shots ${events(p1, E.Shot).length} slot ${lastSnap(p1).me.inv[5]}`);
  // healing at full health is refused (nothing wasted); a potion gives its buff
  send(p1, { t: 'sel', s: 6 });
  send(p1, { t: 'give', i: I.Apple, n: 1 });
  send(p1, { t: 'give', i: I.Speed, n: 1 });
  await sleep(250);
  send(p1, { t: 'use', s: 6, y: 0, p: 0 });
  await sleep(200);
  check('an apple is not eaten at full health', events(p1, E.Heal).length === 0 && invCount(p1, I.Apple) === 1);
  const potionSlot = lastSnap(p1).me.inv.findIndex((x) => x[0] === I.Speed);
  send(p1, { t: 'sel', s: potionSlot });
  await sleep(100);
  send(p1, { t: 'use', s: potionSlot, y: 0, p: 0 });
  await sleep(250);
  check('drinking a potion gives the buff', events(p1, E.BuffOn, (m) => m.a === p1.id && m.b === 0).length === 1 &&
    lastSnap(p1).me.bt[0] > 15 && (me(p1).bf & 1) === 1, `bt ${lastSnap(p1).me.bt}`);

  // fall damage: walking off a pillar is deadly, and a dead player stays out of the live round
  const faller = P.find((c) => c !== p1 && c !== p2);
  const yaw = Math.atan2(me(faller).p[0], me(faller).p[2]);  // toward the center
  await walk(faller, 40, yaw);
  await idle(faller, 120);
  await waitFor(() => !me(faller).a, 3000);
  const fallHit = events(faller, E.Hit, (m) => m.b === faller.id && m.w === -2);
  check('falling from a pillar causes fall damage', fallHit.length === 1 && fallHit[0].n >= 100, `hits ${JSON.stringify(fallHit)}`);
  check('the fall kills and the player is out of the round', !me(faller).a && events(faller, E.Kill, (m) => m.b === faller.id && m.w === -2).length === 1);
  await sleep(4000);
  check('no respawn during a live round', !me(faller).a && lastSnap(faller).rd.al === 9, `alive ${lastSnap(faller).rd.al}`);

  // disconnect frees the color for a new player, who spectates the running round
  const leaver = P.find((c) => c !== p1 && c !== p2 && c !== faller);
  const leaverSlot = find(leaver, 'welcome').slot;
  const leaverId = leaver.id;
  leaver.ws.close();
  await sleep(400);
  const late = await connect();
  send(late, { t: 'hello', v: V });
  await waitFor(() => find(late, 'welcome'));
  const lw = find(late, 'welcome');
  check('a disconnect frees its color for a new player', lw && lw.slot === leaverSlot, lw ? `slot ${lw.slot}` : 'no welcome');
  check('joining during a live round = spectator until the next round', lw && lw.a === 0);
  check('other players are told about the disconnect', events(p2, E.Leave, (m) => m.a === leaverId).length === 1);

  // last one standing: everyone except p1 walks off their pillar
  const runners = P.filter((c) => c !== p1 && c !== faller && c !== leaver);
  await Promise.all(runners.map((c) => walk(c, 40, Math.atan2(me(c).p[0], me(c).p[2]))));
  await Promise.all(runners.map((c) => idle(c, 120)));
  await waitFor(() => events(p1, E.RoundEnd).length > 0, 6000);
  const end = events(p1, E.RoundEnd)[0];
  check('the last player standing wins the round', end && end.a === p1.id, JSON.stringify(end));
  await sleep(300);
  check('the win is counted and the round is over', me(p1).w === 1 && lastSnap(p1).rd.s === 3 && lastSnap(p1).rd.wn === p1.id);
  // next round: countdown again, the spectator plays now
  await waitFor(() => lastSnap(late) && lastSnap(late).rd.s === 1, 9000);
  const lateMe = lastSnap(late).pl.find((p) => p.id === lw.id);
  check('a new round starts and the spectator gets a pillar', lastSnap(late).rd.s === 1 && lastSnap(late).rd.n === 2 && lateMe && lateMe.a === 1,
    `rd ${JSON.stringify(lastSnap(late).rd)}`);

  for (const c of [...clients, late, bad]) try { c.ws.close(); } catch { }
  await sleep(300);
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} server checks passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
