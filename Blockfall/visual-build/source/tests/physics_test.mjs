// Physics identity update (2026-12): server checks with raw WebSocket clients against a fresh --test server.
// Reaction states (push / stagger / ragdoll), block durability, support + collapse, anchor hold, tower charge
// (spawn pillars stay), pogo, slime, bubble ride, gravity orb, gravity gun, airbag, match phase clock.
// Usage: node tests\physics_test.mjs [--url ws://localhost:8090/ws]
const args = process.argv.slice(2);
const URL_ = (() => { const i = args.indexOf('--url'); return i >= 0 ? args[i + 1] : 'ws://localhost:8090/ws'; })();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`); };

const I = { Blocks: 1, Gust: 18, Bubble: 19, GravGun: 20, Pogo: 21, Charge: 22, Slime: 23, Airbag: 24, Orb: 25, Reinf: 26, Anchor: 27 };
const E = { Hit: 5, Ragdoll: 29, Bubble: 22, Grab: 23, Launch: 24, Charge: 25, Airbag: 26, Slime: 27, Orb: 28, FallLand: 30 };
const Cell = { Air: 0, Built: 3, Pillar: 7, Reinf: 12, Anchor: 13, Airbag: 14 };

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
const evs = (c, e, f = () => true) => c.msgs.filter((m) => m.t === 'ev' && m.e === e && f(m));
const cell = (c, x, y, z) => c.world.get([x, y, z].join(','));
async function waitFor(fn, ms = 6000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(40); } return !!fn(); }
async function tp(c, x, y, z) { send(c, { t: 'tp', p: [x + 0.5, y, z + 0.5] }); await sleep(450); }
async function tpG(c, x, z, yOff = 0.1) { await tp(c, x, groundHeight(x, z) + yOff, z); }
async function hold(c, item, n = 1) {
  send(c, { t: 'give', i: item, n });
  await sleep(250);
  const slot = lastSnap(c).me.inv.findIndex((x) => x[0] === item && x[1] > 0);
  send(c, { t: 'sel', s: slot });
  await sleep(120);
  return slot;
}
async function use(c, s, yaw, pitch, wait = 750) { send(c, { t: 'use', s, y: yaw, p: pitch }); await sleep(wait); }
// yaw / pitch that look from the eye of c to a world point
function aim(c, x, y, z) {
  const p = me(c).p, ex = p[0], ey = p[1] + 1.6, ez = p[2];
  const dx = x - ex, dy = y - ey, dz = z - ez;
  return [Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))];
}
async function place(c, x, y, z) { send(c, { t: 'bld', pl: 1, c: [x, y, z] }); await sleep(140); }
async function removeBlk(c, x, y, z) { send(c, { t: 'bld', pl: 0, c: [x, y, z] }); await sleep(260); }
async function inputs(c, n, btn = 0, f = 0) { for (let i = 0; i < n; i += 2) { send(c, { t: 'in', i: [[++c.seq, f, 0, btn, 0, 0], [++c.seq, f, 0, btn, 0, 0]] }); await sleep(33); } }

async function main() {
  const A = await connect(), B = await connect();
  for (const c of [A, B]) send(c, { t: 'hello', v: 7 });
  await waitFor(() => A.msgs.some((m) => m.t === 'welcome') && B.msgs.some((m) => m.t === 'welcome'));
  A.id = A.msgs.find((m) => m.t === 'welcome').id;
  B.id = B.msgs.find((m) => m.t === 'welcome').id;
  await waitFor(() => lastSnap(A) && lastSnap(A).rd.s === 2, 9000);
  check('round is live', lastSnap(A).rd.s === 2);

  // ---- match phase clock: gather phase with the gas countdown
  const rd0 = lastSnap(A).rd;
  await sleep(1100);
  const rd1 = lastSnap(A).rd;
  check('match phase: gather, gas countdown running', rd0.ph === 0 && rd0.gw > 80 && rd1.gw < rd0.gw && rd0.ga === 0,
        `ph ${rd0.ph} gw ${rd0.gw} -> ${rd1.gw}`);
  check('crates no longer release the gas (match clock does)', !evs(A, 17).length);

  // ---- small push: no ragdoll
  const west = Math.PI / 2;
  await tpG(A, 2, 8); await tpG(B, 0, 8);
  send(A, { t: 'sel', s: 8 }); await sleep(100);  // empty hand: punch
  await use(A, 8, west, -0.2, 300);
  const ctAfterPunch = me(B).ct;
  check('a punch only pushes (no ragdoll)', evs(A, E.Hit, (m) => m.b === B.id).length > 0 && ctAfterPunch === 0 && !evs(A, E.Ragdoll).length,
        `ct ${ctAfterPunch}`);

  // ---- gust cannon at point blank: ragdoll, flies away, recovers
  await tpG(A, 2, 8); await tpG(B, 0, 8);
  const g = await hold(A, I.Gust, 3);
  const b0 = me(B).p;
  send(A, { t: 'use', s: g, y: west, p: 0 });
  await waitFor(() => evs(A, E.Ragdoll, (m) => m.a === B.id).length > 0, 1500);
  await sleep(200);
  const ctB = me(B).ct;
  check('gust cannon: ragdoll + Gust event', evs(A, 21).length > 0 && evs(A, E.Ragdoll, (m) => m.a === B.id).length > 0 && ctB === 2, `ct ${ctB}`);
  await sleep(600);
  const b1 = me(B).p;
  check('gust cannon: pushed several blocks', Math.hypot(b1[0] - b0[0], b1[2] - b0[2]) > 3.5, `moved ${Math.hypot(b1[0] - b0[0], b1[2] - b0[2]).toFixed(1)}`);
  const recovered = await waitFor(() => me(B).ct === 0, 3000);
  check('ragdoll ends by itself (max 2.2 s)', recovered);

  // ---- reinforced block: 3 hits with fists; plain block: 1
  const bx = -6, bz = -8, gy = groundHeight(bx, bz);
  await tpG(A, bx - 2, bz);
  await hold(A, I.Reinf, 4);
  await place(A, bx, gy, bz);
  check('reinforced block placed', cell(A, bx, gy, bz) === Cell.Reinf, `${cell(A, bx, gy, bz)}`);
  // (2026-12-14) breaking now takes time instead of hits: a reinforced block breaks in one go, but the next break
  // is only allowed after its long dig time (1.1 s x 2 bare-handed x 0.7 = 1.54 s)
  send(A, { t: 'sel', s: 8 }); await sleep(100);
  await removeBlk(A, bx, gy, bz);
  const afterOne = cell(A, bx, gy, bz);
  await hold(A, I.Blocks, 2);
  await place(A, bx, gy, bz);
  send(A, { t: 'sel', s: 8 }); await sleep(100);
  await removeBlk(A, bx, gy, bz);
  const tooSoon = cell(A, bx, gy, bz);
  check('reinforced block: breaks, then the next break waits for its long dig time', afterOne === Cell.Air && tooSoon === Cell.Built,
        `after ${afterOne} tooSoon ${tooSoon}`);
  await sleep(1300);
  await removeBlk(A, bx, gy, bz);

  // ---- collapse: a column with an overhang loses its middle block -> the top falls as one piece and lands
  const cx = -10, cz = -14, cg = groundHeight(cx, cz);
  await tpG(A, cx - 2, cz);
  const bs = await hold(A, I.Blocks, 20);
  for (let k = 0; k < 4; ++k) await place(A, cx, cg + k, cz);
  await place(A, cx + 1, cg + 3, cz);
  await place(A, cx + 2, cg + 3, cz);
  check('tower with an overhang built', [0, 1, 2, 3].every((k) => cell(A, cx, cg + k, cz) === Cell.Built) && cell(A, cx + 2, cg + 3, cz) === Cell.Built);
  const fallsBefore = A.msgs.filter((m) => m.t === 'fall').length;
  await removeBlk(A, cx, cg + 1, cz);
  await waitFor(() => A.msgs.filter((m) => m.t === 'fall').length > fallsBefore, 1500);
  const fall = A.msgs.filter((m) => m.t === 'fall').at(-1);
  check('unsupported part starts falling (4 cells)', fall && fall.c.length === 4, fall ? `${fall.c.length} cells` : 'no fall');
  await waitFor(() => evs(A, E.FallLand, (m) => fall && m.a === fall.id).length > 0, 3000);
  check('falling piece lands and becomes blocks again', evs(A, E.FallLand, (m) => fall && m.a === fall.id).length > 0 &&
        cell(A, cx, cg + 1, cz) === Cell.Built, `cell at y+1: ${cell(A, cx, cg + 1, cz)}`);

  // ---- anchor: holds a loose top for ~6 s, then it falls
  const ax = -14, az = -4, ag = groundHeight(ax, az);
  await tpG(A, ax - 2, az);
  await hold(A, I.Blocks, 10);
  for (let k = 0; k < 3; ++k) await place(A, ax, ag + k, az);
  await hold(A, I.Anchor, 1);
  await place(A, ax, ag + 3, az);
  check('anchor block placed', cell(A, ax, ag + 3, az) === Cell.Anchor);
  const fb = A.msgs.filter((m) => m.t === 'fall').length;
  send(A, { t: 'sel', s: 8 }); await sleep(100);
  await removeBlk(A, ax, ag + 1, az);
  await sleep(2500);
  check('anchor holds the loose top up', A.msgs.filter((m) => m.t === 'fall').length === fb && cell(A, ax, ag + 3, az) === Cell.Anchor);
  await waitFor(() => A.msgs.filter((m) => m.t === 'fall').length > fb, 6000);
  check('... and lets go after its hold time', A.msgs.filter((m) => m.t === 'fall').length > fb);

  // ---- tower charge next to spawn pillar 0: built blocks gone, the pillar stays
  const px = 30, pz = 0, pg = groundHeight(px - 1, pz);
  await tpG(A, px - 4, pz);
  await hold(A, I.Blocks, 6);
  for (let k = 0; k < 3; ++k) await place(A, px - 1, pg + k, pz);
  const ch = await hold(A, I.Charge, 1);
  const [cy, cp] = aim(A, px - 1 + 0.5, pg + 1.5, pz + 0.5);
  await use(A, ch, cy, cp, 200);
  check('tower charge planted (Charge n=0)', evs(A, E.Charge, (m) => m.n === 0).length > 0);
  await tpG(A, px - 12, pz);
  await waitFor(() => evs(A, E.Charge, (m) => m.n === 1).length > 0, 4500);
  await sleep(300);
  check('tower charge explodes after its fuse', evs(A, E.Charge, (m) => m.n === 1).length > 0);
  check('built blocks around it are destroyed', [0, 1, 2].every((k) => !cell(A, px - 1, pg + k, pz)));
  const pillarHit = A.msgs.some((m) => (m.t === 'blk' && m.c[0] === px && m.c[2] === pz) ||
                                       (m.t === 'blks' && m.c.some((x) => x[0] === px && x[2] === pz)));
  check('the spawn pillar is not damaged', !pillarHit);

  // ---- pogo: a drop of 8 blocks bounces back up, no fall damage
  const ox = 8, oz = -16, og = groundHeight(ox, oz);
  await tpG(A, ox, oz);
  await hold(A, I.Pogo, 1);
  const hitsBefore = evs(A, E.Hit, (m) => m.b === A.id && m.w === -2).length;
  await tp(A, ox, og + 8, oz);
  let minY = 1e9, maxAfter = -1e9, landed = false;
  for (let i = 0; i < 40; ++i) {
    await sleep(50);
    const y = me(A).p[1];
    if (y < minY) minY = y;
    if (minY < og + 0.3) landed = true;
    if (landed) maxAfter = Math.max(maxAfter, y);
  }
  check('pogo: lands and bounces back up', landed && maxAfter > og + 2.0, `min ${minY.toFixed(2)} max after ${maxAfter.toFixed(2)}`);
  check('pogo: no fall damage', evs(A, E.Hit, (m) => m.b === A.id && m.w === -2).length === hitsBefore);

  // ---- slime ball: a slime patch appears
  await tpG(A, 0, -20); await sleep(800);
  const sl = await hold(A, I.Slime, 1);
  await use(A, sl, 0, -0.7, 900);
  check('slime ball makes a slime patch', evs(A, E.Slime).length > 0 && lastSnap(A).en.some((e) => e.k === 2));

  // ---- bubble: blow one upward, jump in, ride it up
  await tpG(A, 12, 12); await sleep(300);
  const bb = await hold(A, I.Bubble, 2);
  const y0 = me(A).p[1];
  await use(A, bb, 0, 1.4, 120);
  await inputs(A, 20, 1);
  const rode = await waitFor(() => me(A).ct === 3, 1500);
  check('bubble cannon: one bubble, jump in and ride it', evs(A, E.Bubble, (m) => m.n === 0).length === 1 && rode,
        `ct ${me(A).ct}`);
  await sleep(1500);
  check('the bubble carries you up', me(A).p[1] > y0 + 2.5, `y ${me(A).p[1].toFixed(1)} from ${y0.toFixed(1)}`);
  await sleep(600);
  await inputs(A, 10, 1);
  await waitFor(() => me(A).ct !== 3, 1500);
  check('jump climbs out (bubble pops)', me(A).ct !== 3 && evs(A, E.Bubble, (m) => m.n === 1).length > 0);
  await sleep(1500);

  // ---- gravity orb pulls B toward its center
  await tpG(A, -2, 20); await tpG(B, 4, 20);
  const ob = await hold(A, I.Orb, 1);
  const [oy, op] = aim(A, 1.5, groundHeight(1, 20) + 0.2, 20.5);
  await use(A, ob, oy, op, 500);
  const field = lastSnap(A).en.find((e) => e.k === 3);
  const d0 = field ? Math.hypot(me(B).p[0] - field.p[0], me(B).p[2] - field.p[2]) : 0;
  await sleep(1200);
  const d1 = field ? Math.hypot(me(B).p[0] - field.p[0], me(B).p[2] - field.p[2]) : 0;
  check('gravity orb opens a field (Orb event)', evs(A, E.Orb).length > 0 && !!field);
  check('the field pulls players in', field && d1 < d0 - 0.4, `distance ${d0.toFixed(2)} -> ${d1.toFixed(2)}`);
  await sleep(4000);

  // ---- gravity gun: grab a plain built block, then launch it
  const gx = 16, gz = -2, gg = groundHeight(gx, gz);
  await tpG(A, gx - 3, gz);
  await hold(A, I.Blocks, 2);
  await place(A, gx, gg, gz);
  const gs = await hold(A, I.GravGun, 3);
  const [gyw, gp] = aim(A, gx + 0.5, gg + 0.5, gz + 0.5);
  await use(A, gs, gyw, gp, 500);
  check('gravity gun grabs the block (cell gone, gb = 3)', evs(A, E.Grab).length > 0 && me(A).gb === 3 && !cell(A, gx, gg, gz),
        `gb ${me(A).gb}`);
  await use(A, gs, gyw + 1.0, 0.1, 500);
  check('gravity gun launches it', evs(A, E.Launch).length > 0 && me(A).gb === 0);

  // ---- airbag: a deadly fall is caught once
  const fx = -20, fz = 10, fg = groundHeight(fx, fz);
  await tpG(A, fx, fz);
  await hold(A, I.Airbag, 1);
  const hp0 = me(A).hp;
  await tp(A, fx, fg + 34, fz);
  const saved = await waitFor(() => evs(A, E.Airbag, (m) => m.a === A.id).length > 0, 5000);
  await sleep(2500);
  check('airbag deploys on a deadly fall', saved);
  check('... and the player survives', me(A).a === 1 && me(A).hp > 0, `hp ${me(A).hp} (was ${hp0})`);
  check('the cushion is made of airbag cells', A.msgs.some((m) => m.t === 'blks' && m.c.some((x) => x[3] === Cell.Airbag)));

  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  A.ws.close(); B.ws.close();
  process.exit(passed === results.length ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
