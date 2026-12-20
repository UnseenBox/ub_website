// Item test with raw WebSocket clients against a fresh server started with --test: every item that the browser
// test does not cover (knock stick, strength / shield / feather / speed potions, medkit, snowball, warp orb,
// shock bomb). Two players start a round, are teleported next to each other on the ground, and use items.
// Usage: node tests\items_test.mjs [--url ws://localhost:8090/ws]
const args = process.argv.slice(2);
const URL_ = (() => { const i = args.indexOf('--url'); return i >= 0 ? args[i + 1] : 'ws://localhost:8090/ws'; })();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };

const I = { Blocks: 1, Sword: 2, Stick: 4, Shock: 6, Snow: 7, Warp: 8, Medkit: 10, Speed: 11, Feather: 13, Shield: 14, Strength: 15, Shovel: 16, Bow: 17 };
const E = { Hit: 5, Boom: 6, Kill: 7, Heal: 10, BuffOn: 11, Warp: 12, Splash: 15, CrateOpen: 16, GasRelease: 17, GasRise: 18 };
// JS copy of World::CrateCell
function crateCell(k) {
  const a = (k / 5) * 2 * Math.PI + Math.PI / 10;
  const x = Math.floor(11 * Math.cos(a)), z = Math.floor(11 * Math.sin(a));
  return [x, groundHeight(x, z), z];
}

// JS copy of World::GroundHeight (shared/world.cpp)
function groundHeight(x, z) {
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
// keep both clients' input streams alive (the server idles a stalled client, that is fine too)
async function idle(c, ticks) { for (let i = 0; i < ticks; i += 2) { send(c, { t: 'in', i: [[++c.seq, 0, 0, 0, 0, 0], [++c.seq, 0, 0, 0, 0, 0]] }); await sleep(33); } }
async function tp(c, x, z, yOff = 0.1) { send(c, { t: 'tp', p: [x + 0.5, groundHeight(x, z) + yOff, z + 0.5] }); await sleep(500); }
// put a fresh item in slot s, select it
// put the item into slot s (or onto an existing stack of it: the random start item may be the same kind),
// select the slot that holds it and return that slot
async function hold(c, s, item, n = 1) {
  send(c, { t: 'sel', s });
  send(c, { t: 'give', i: item, n });
  await sleep(250);
  const slot = lastSnap(c).me.inv.findIndex((x) => x[0] === item && x[1] > 0);
  if (slot !== s) { send(c, { t: 'sel', s: slot }); await sleep(100); }
  return slot;
}
async function use(c, s, yaw, pitch) { send(c, { t: 'use', s, y: yaw, p: pitch }); await sleep(650); }  // > every item cooldown
const hpOf = (c) => me(c).hp;

async function main() {
  const A = await connect(), B = await connect();
  for (const c of [A, B]) send(c, { t: 'hello', v: 7 });
  await waitFor(() => A.msgs.some((m) => m.t === 'welcome') && B.msgs.some((m) => m.t === 'welcome'));
  A.id = A.msgs.find((m) => m.t === 'welcome').id;
  B.id = B.msgs.find((m) => m.t === 'welcome').id;
  await waitFor(() => lastSnap(A) && lastSnap(A).rd.s === 2, 9000);  // countdown -> live
  check('round is live', lastSnap(A).rd.s === 2);

  const west = Math.PI / 2;   // yaw looking toward -X
  const east = -Math.PI / 2;  // yaw looking toward +X

  // knock stick: tiny damage, huge knockback
  await tp(A, 2, 0); await tp(B, 0, 0);
  const sA1 = await hold(A, 1, I.Stick);
  const b0 = me(B).p;
  await use(A, sA1, west, -0.3);
  await sleep(900);
  let hit = evs(B, E.Hit, (m) => m.b === B.id && m.w === I.Stick).at(-1);
  check('knock stick: 4 damage and a big push', hit && hit.n === 4 && Math.hypot(me(B).p[0] - b0[0], me(B).p[2] - b0[2]) > 4,
    hit ? `dmg ${hit.n}, pushed ${Math.hypot(me(B).p[0] - b0[0], me(B).p[2] - b0[2]).toFixed(1)}` : 'no hit');

  // strength potion: sword 30 -> 45
  await tp(A, 2, 0); await tp(B, 0, 0);
  const sA2 = await hold(A, 2, I.Strength);
  await use(A, sA2, 0, 0);
  check('strength potion gives the buff', evs(A, E.BuffOn, (m) => m.a === A.id && m.b === 4).length === 1);
  const sA3 = await hold(A, 3, I.Sword);
  await use(A, sA3, west, -0.3);
  await sleep(300);
  hit = evs(B, E.Hit, (m) => m.b === B.id && m.w === I.Sword).at(-1);
  check('strength: sword hits for 45 instead of 30', hit && hit.n === 45, hit ? `dmg ${hit.n}` : 'no hit');

  // shield potion: damage halved (45 -> 23)
  await tp(A, 2, 0); await tp(B, 0, 0);
  const sB1 = await hold(B, 1, I.Shield);
  await use(B, sB1, 0, 0);
  await sleep(200);
  await use(A, sA3, west, -0.3);
  await sleep(300);
  hit = evs(B, E.Hit, (m) => m.b === B.id && m.w === I.Sword).at(-1);
  check('shield: the strong sword hit is halved (45 -> 23)', hit && hit.n === 23 && (me(B).bf & 8) === 8, hit ? `dmg ${hit.n}` : 'no hit');

  // medkit heals up to +60
  const hpBefore = hpOf(B);
  const sB2 = await hold(B, 2, I.Medkit);
  await use(B, sB2, 0, 0);
  await sleep(200);
  const heal = evs(B, E.Heal, (m) => m.a === B.id && m.w === I.Medkit).at(-1);
  check('medkit heals +60 (capped at 100)', heal && heal.n === Math.min(60, 100 - hpBefore) && hpOf(B) === Math.min(100, hpBefore + 60),
    `hp ${hpBefore} -> ${hpOf(B)}`);

  // snowball: 2 damage + push
  await tp(A, 5, 0); await tp(B, 0, 0);
  const sA4 = await hold(A, 4, I.Snow, 3);
  const snowBefore = lastSnap(A).me.inv[sA4][1];
  const eyeY = groundHeight(5, 0) + 1.6, targetY = groundHeight(0, 0) + 0.8;
  const pitch = Math.atan2(targetY - eyeY, 5);  // at B's body (the throw's upward boost and gravity roughly cancel)
  await use(A, sA4, west, pitch);
  await waitFor(() => evs(B, E.Splash).length > 0, 2000);
  await sleep(200);
  hit = evs(B, E.Hit, (m) => m.b === B.id && m.w === I.Snow).at(-1);
  check('snowball hits B with a push (2 dmg, halved to 1 by the still active shield)', hit && hit.n === 1 && Math.hypot(hit.q[0], hit.q[2]) > 5, hit ? `dmg ${hit.n}` : 'no hit');
  check('snowball count went down by one', lastSnap(A).me.inv[sA4][1] === snowBefore - 1, `${snowBefore} -> ${lastSnap(A).me.inv[sA4][1]}`);

  // warp orb: thrower lands where it hits, no fall damage
  await tp(A, 5, 0);
  const sA5 = await hold(A, 5, I.Warp);
  const fallBefore = evs(A, E.Hit, (m) => m.b === A.id && m.w === -2).length;
  await use(A, sA5, east, 0.35);  // lob it east
  await waitFor(() => evs(A, E.Warp, (m) => m.a === A.id && m.q[0] > 8).length > 0, 3000);
  await idle(A, 30);
  const warp = evs(A, E.Warp, (m) => m.a === A.id && m.q[0] > 8).at(-1);
  check('warp orb teleports the thrower to the landing spot', warp && Math.abs(me(A).p[0] - warp.q[0]) < 1.0 && me(A).a,
    warp ? `to ${warp.q.map((v) => v.toFixed(1))}, now ${me(A).p.map((v) => v.toFixed(1))}` : 'no warp');
  check('warping causes no fall damage', evs(A, E.Hit, (m) => m.b === A.id && m.w === -2).length === fallBefore);

  // feather potion: a 20-block drop does no damage
  const sB3 = await hold(B, 3, I.Feather);
  await use(B, sB3, 0, 0);
  const hpF = hpOf(B);
  send(B, { t: 'tp', p: [0.5, groundHeight(0, 0) + 20, 0.5] });
  await idle(B, 60 * 5);
  check('feather potion: slow fall, no fall damage', me(B).a && hpOf(B) === hpF && Math.abs(me(B).p[1] - groundHeight(0, 0)) < 0.05,
    `hp ${hpF} -> ${hpOf(B)}, y ${me(B).p[1].toFixed(2)}`);

  // speed potion: buff bit visible to others
  const sB4 = await hold(B, 4, I.Speed);
  await use(B, sB4, 0, 0);
  await sleep(200);
  check('speed potion: buff active and shown in snapshots', (lastSnap(A).pl.find((p) => p.id === B.id).bf & 1) === 1 && lastSnap(B).me.bt[0] > 18);

  // shock bomb: explodes on impact, big knockback
  await tp(A, 6, 0); await tp(B, 0, 0);
  const sA6 = await hold(A, 6, I.Shock);
  const sb0 = me(B).p;
  const p2 = Math.atan2(groundHeight(1, 0) - (groundHeight(6, 0) + 1.6), 5);
  await use(A, sA6, west, p2);  // at the ground right in front of B
  await waitFor(() => evs(B, E.Boom, (m) => m.w === I.Shock).length > 0, 2000);
  await sleep(600);
  hit = evs(B, E.Hit, (m) => m.b === B.id && m.w === I.Shock).at(-1);
  check('shock bomb explodes on impact and launches B', evs(B, E.Boom, (m) => m.w === I.Shock).length === 1 && hit && hit.n <= 10 &&
    Math.hypot(hit.q[0], hit.q[1], hit.q[2]) > 12, hit ? `dmg ${hit.n}, knock ${Math.hypot(hit.q[0], hit.q[1], hit.q[2]).toFixed(1)}` : 'no hit');

  // bow: an arrow hits B
  await tp(A, 6, 0); await tp(B, 0, 0);
  const sA7 = await hold(A, 7, I.Bow, 4);
  const pb = Math.atan2(groundHeight(0, 0) + 1.4 - (groundHeight(6, 0) + 1.6), 6);  // upper body: clears the hill in between
  await use(A, sA7, west, pb);
  await sleep(300);
  hit = evs(B, E.Hit, (m) => m.b === B.id && m.w === I.Bow).at(-1);
  check('bow: an arrow hits B (22 dmg, 11 with shield)', hit && (hit.n === 22 || hit.n === 11) && lastSnap(A).me.inv[sA7][1] === 3,
    hit ? `dmg ${hit.n}, arrows ${lastSnap(A).me.inv[sA7][1]}` : 'no hit');

  // shovel: digs terrain (+1 block), cannot dig a pillar
  await tp(A, 2, 0);
  send(A, { t: 'sel', s: 0 });
  await sleep(150);
  const blocksOf = (c) => lastSnap(c).me.inv.filter((x) => x[0] === I.Blocks).reduce((n, x) => n + x[1], 0);
  const nb0 = blocksOf(A);
  const dig = [3, groundHeight(3, 0) - 1, 0];
  send(A, { t: 'bld', pl: 0, c: dig });
  await sleep(300);
  check('shovel digs a ground block and gives the block', B.msgs.some((m) => m.t === 'blk' && m.c.join() === dig.join() && m.v === 0) && blocksOf(A) === nb0 + 1,
    `blocks ${nb0} -> ${blocksOf(A)}`);
  send(A, { t: 'sel', s: 1 });  // not the shovel: digging terrain is refused
  await sleep(150);
  const dig2 = [1, groundHeight(1, 0) - 1, 0];
  send(A, { t: 'bld', pl: 0, c: dig2 });
  await sleep(300);
  check('digging terrain without the shovel is refused', !B.msgs.some((m) => m.t === 'blk' && m.c.join() === dig2.join()));
  await tp(A, 28, 0);
  send(A, { t: 'sel', s: 0 });
  await sleep(300);
  send(A, { t: 'bld', pl: 0, c: [30, groundHeight(28, 0) + 1, 0] });
  await sleep(300);
  check('pillars cannot be dug', !B.msgs.some((m) => m.t === 'blk' && m.c[0] === 30 && m.c[2] === 0));

  // loot crate: the shovel opens it, one good item, and the toxic gas is released
  const [kx, ky, kz] = crateCell(0);
  await tp(A, kx + 2, kz);
  send(A, { t: 'sel', s: 0 });
  await sleep(250);
  send(A, { t: 'bld', pl: 0, c: [kx, ky, kz] });
  await waitFor(() => evs(A, E.CrateOpen).length > 0, 2000);
  await sleep(300);
  const open = evs(A, E.CrateOpen).at(-1);
  check('a crate gives one good item to the player who opened it', open && open.a === A.id && open.n > 0 &&
    lastSnap(A).me.inv.some((x) => x[0] === open.b && x[1] >= open.n), open ? `loot ${open.b} x${open.n}` : 'no crate event');
  // (2026-12) crates no longer release the gas: the match clock does (gather -> warning -> gas). The test request
  // releases it here so the rest of the gas checks run without waiting 90 s.
  check('opening a crate does NOT release the gas (match clock does)', evs(B, E.GasRelease).length === 0 && lastSnap(B).rd.ga === 0);
  send(A, { t: 'gas' });
  await waitFor(() => evs(B, E.GasRelease).length > 0, 2000);
  await sleep(200);
  check('the gas starts just under the ground, next rise in 45 s', evs(B, E.GasRelease).length === 1 && lastSnap(B).rd.ga === 1 &&
    Math.abs(lastSnap(B).rd.gy - 3) < 0.01 && lastSnap(B).rd.gt > 40, JSON.stringify(lastSnap(B).rd));

  // gas rises (test request skips the minute) and hurts players whose head is inside it
  await tp(A, 2, 0);
  send(B, { t: 'tp', p: [30.5, 30.1, 0.5] }); await sleep(300);  // B waits on pillar 0, above the gas (the round goes on)
  send(A, { t: 'gas' });
  await waitFor(() => evs(A, E.GasRise).length > 0, 2000);
  check('the gas rises by 4 blocks', evs(A, E.GasRise).at(-1).n === 7);
  send(A, { t: 'gas' });           // a second rise covers the players' heads on the ground
  await waitFor(() => evs(A, E.GasRise).length > 1, 2000);
  await idle(A, 60 * 13);
  const gasHits = evs(A, E.Hit, (m) => m.b === A.id && m.w === -3);
  check('standing in the gas hurts', gasHits.length >= 2 && lastSnap(A).rd.gy > 10, `gas hits ${gasHits.length}, level ${lastSnap(A).rd.gy}`);
  send(A, { t: 'tp', p: [30.5, 30.1, 0.5] });  // onto pillar 0, far above the gas
  await sleep(300);
  const n1 = evs(A, E.Hit, (m) => m.b === A.id && m.w === -3).length;
  await sleep(1500);
  check('above the gas there is no gas damage', evs(A, E.Hit, (m) => m.b === A.id && m.w === -3).length === n1);

  // the gas stops 4 blocks under the build limit (y 48): someone on the highest blocks is never reached
  for (let i = 0; i < 14; ++i) { send(A, { t: 'gas' }); await sleep(60); }
  await sleep(300);
  const rises = evs(A, E.GasRise).map((m) => m.n);
  check('the gas stops rising at height 44 and says so', Math.max(...rises) === 44 && rises.filter((n) => n === 44).length === 1 &&
    lastSnap(A).rd.gt === -1, `rises ${rises.join(',')}, gt ${lastSnap(A).rd.gt}`);

  for (const c of [A, B]) try { c.ws.close(); } catch { }
  await sleep(200);
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} item checks passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
