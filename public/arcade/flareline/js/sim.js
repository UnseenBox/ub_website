// Game rules only: no graphics, no DOM, so it can also run headless for balance tests.
// The view reads G's lists every frame and drains G.ev (one-shot events for effects and sound).
import { TAU, U, DASH, FURY, STAGES, AGILITY, JETS_IN, TIERS, EVENTS, EVENT_GAP, xpNeed, MISSILES, JETS, JET_TABLE, MISSILE_TABLE, WAVES, WEAPONS, PASSIVES, TRADES, MAX_PASSIVE, MAX_SLOTS } from './data.js';
import { planeById, UPS } from './planes.js';

export const G = { mode: 'title', ev: [], aspect: 16 / 9 };
const ev = (k, o) => { if (G.ev.length < 400) G.ev.push({ k, ...o }); };
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
let uid = 1;
// what you take into the next run: set by the hangar
// card: asks the hangar which plane the next card shows (null when there is nothing left to unlock)
export const setup = { plane: 'cub', ups: {}, card: null };

// ---------------------------------------------------------------- run setup
export const newRun = () => {
  const pl = planeById(setup.plane), start = { gun: 0, ...(pl.perk.start || {}) };
  Object.assign(G, {
    plane: pl, ups: { ...setup.ups }, coins: 0, golds: 0, rings: [], ringsHit: 0, furies: 0, evN: 0, banked: false, got: [], run7: 0, miss: false,
    mode: 'play', t: 0, kills: 0, dodged: 0, grazes: 0, chain: 0, chainT: 0, bosses: 0, won: false, god: false,
    missiles: [], jets: [], pb: [], eb: [], rockets: [], flares: [], mines: [], cores: [], items: [], marks: [], fires: [], pops: [], beams: [], drones: [],
    boss: null, popups: [], offer: null, rerolls: 2, queued: 0, slowmo: 0, shake: 0, rage: 0, fury: 0, stolen: 0, multi: 0, multiT: 0, bestChain: 0, script: 0,
    dir: { missile: 13.5, credit: 1, core: 1, event: 23, item: 16, flak: 12, calm: 0, gold: 46, tok: 1 },
    p: {
      x: 0, y: 0, ang: -Math.PI / 2, av: 0, spd: STAGES[0].speed, vx: 0, vy: 0, frame: 0, hp: 100, maxHp: 100, level: 1, xp: 0, xpNext: xpNeed(1),
      inv: 2, hurtT: 0, weapons: start, passives: {}, trade: {}, cd: {}, las: { on: 0, ang: 0 }, moved: false, burnOn: false, burnR: 0, dash: 0, ch: DASH.charges, chMax: DASH.charges, dashes: 0,
    },
  });
  G.ev.length = 0;
  recalc();
  G.p.hp = G.p.maxHp; G.p.ch = G.p.chMax;
  return G;
};
export const tier = () => Math.min(2, G.bosses);
const lvl = (id) => G.p.passives[id] || 0;
export const recalc = () => {
  const p = G.p, f = STAGES[p.frame], pl = G.plane, k = pl.perk, up = (id) => 1 + (G.ups[id] || 0) * UPS[id].per, tr = p.trade, old = p.maxHp;
  p.r = 1.15 + pl.cls * 0.1; p.view = f.view;
  p.base = f.speed;
  p.speed = f.speed * pl.spd * (1 + 0.06 * lvl('engine')) * (tr.redline ? 1.2 : 1) * (G.fury > 0 ? 1.25 : 1);
  p.turn = pl.turn * AGILITY * (1 + 0.04 * p.frame) * (1 + 0.08 * lvl('agility')) * (tr.redline ? 1.2 : 1) * (tr.heavy ? 0.9 : 1);
  p.maxHp = Math.round((pl.hp * up('hull') + p.frame * 25 + (p.level - 1) * 3) * (tr.redline ? 0.75 : 1) * (tr.heavy ? 1.6 : 1));
  if (p.maxHp > old) p.hp += p.maxHp - old;
  p.hp = Math.min(p.hp, p.maxHp);
  p.taken = (k.taken || 1) * (1 - 0.07 * lvl('armor')) * (tr.glass ? 1.25 : 1);
  p.regen = 0.5 * lvl('repair') + (k.heal || 0); p.coin = (k.coin || 1) * up('income') * (1 + pl.cls * 0.9); p.reach = DASH.reach * (k.reach || 1); p.dashRate = (k.regen || 1) * up('dash'); p.rage = k.fury || 1;
  G.s = f.view / 66;
  p.magnet = 7 * (k.magnet || 1) * up('magnet') * (1 + 0.3 * lvl('magnet')) * G.s * (G.fury > 0 ? 2.5 : 1);
  p.chMax = DASH.charges + (k.ch || 0);
  p.cdm = 1 - 0.08 * lvl('reload');
  p.dm = pl.dm * up('power') * (1 + 0.12 * lvl('warhead')) * (tr.glass ? 1.4 : 1) * (1 + 0.25 * p.frame) * (G.fury > 0 ? 1.6 : 1);
  p.stealth = (k.stealth || 1) * (1 - 0.06 * lvl('stealth'));
  p.mach = [0.55, 1.05, 1.5, 2.1][pl.cls] * f.mach * (p.speed / f.speed);
  // a tall phone sees further up and down; a phone on its side is short, so it zooms in a little to keep aircraft readable
  G.viewH = f.view * (G.aspect < 1 ? 1.45 : G.short ? 0.86 : 1);
  G.viewW = G.viewH * G.aspect;
};
// One call-out at a time; boss and upgrade call-outs are never replaced by small ones.
const BIG = { boss: 1, frame: 1, evo: 1, win: 1, fury: 1, event: 1 };
const popup = (kind, o = {}) => {
  if (!BIG[kind] && G.popups.some((q) => BIG[q.kind])) return;
  G.popups.length = 0; G.popups.push({ kind, t: 0, dur: kind === 'fury' || kind === 'event' ? 1.6 : BIG[kind] ? 2.8 : kind === 'multi' || kind === 'steal' ? 1.1 : 1.8, ...o });
};

// ---------------------------------------------------------------- spawning
// A point just off screen; bias = angle relative to the player's heading.
const edge = (bias) => {
  const p = G.p, R = 0.5 * Math.hypot(G.viewW, G.viewH) + 5;
  const a = bias === undefined ? U.rand(TAU) : p.ang + bias + U.rand(-0.5, 0.5);
  return { x: p.x + Math.cos(a) * R, y: p.y + Math.sin(a) * R };
};
export const addMissile = (kind, x, y, ang, owner = 0) => {
  const d = MISSILES[kind];
  const m = { id: uid++, kind, d, x, y, ang, av: 0, hp: d.hp, life: d.life * U.rand(0.9, 1.1), age: 0, owner, lure: null, grazed: false, near: 1e9, wob: U.rand(TAU), dead: false };
  G.missiles.push(m); ev('launch', { x, y, ang });
  return m;
};
export const addJet = (type, x, y) => {
  const d = JETS[type], p = G.p, hp = d.hp * (d.boss ? foe(0.85) : foe(0.55) * (1 + G.t / 190 + late()) * (1 + arms() * 0.11) * (1 + tier() * 0.6));
  const e = {
    id: uid++, type, d, x, y, ang: Math.atan2(p.y - y, p.x - x), av: 0, hp, max: hp, r: d.r, fire: U.rand(1, 2.5), burst: 0, gunCd: 0,
    launch: d.launch ? U.rand(1.5, d.launch.cd) : 0, lock: 0, brk: 0, stun: 0, flash: 0, side: Math.random() < 0.5 ? -1 : 1, t: 0, cloak: 0, dead: false,
  };
  G.jets.push(e); return e;
};
const addGroup = (type, n, pt = edge()) => {
  // formations arrive as a V, the others as a loose pack
  const a = Math.atan2(G.p.y - pt.y, G.p.x - pt.x), c = Math.cos(a), s = Math.sin(a), V = JETS[type].form, g = JETS[type].r * 1.75 + 0.8;
  for (let i = 0; i < n; i++) {
    const row = (i + 1) >> 1, side = i % 2 ? 1 : -1, bx = -row * g, by = row * g * side;
    if (V) addJet(type, pt.x + c * bx - s * by, pt.y + s * bx + c * by); else addJet(type, pt.x + (i ? U.rand(-6, 6) : 0), pt.y + (i ? U.rand(-6, 6) : 0));
  }
};
export const spawnBoss = (type) => {
  const pt = edge(0), b = addJet(type, pt.x, pt.y);
  G.boss = b; b.phase = 0; b.next = 3; b.beam = null;
  popup('boss', { type }); ev('alarm', {});
  return b;
};
const addCore = (x, y, v = 1, pull = false) => {
  if (G.cores.length > 320) { U.pick(G.cores).v += v; return; }
  G.cores.push({ x, y, v, vx: U.rand(-4, 4), vy: U.rand(-4, 4), pull, sp: 0, t: 0, dead: false });
};
// money: gold coins that fly to you like the cores do
export const addCoins = (x, y, n, v, spread, pull = false) => {
  for (let i = 0; i < n; i++) { const a = U.rand(TAU), r = Math.sqrt(Math.random()) * spread; addCore(x + Math.cos(a) * r, y + Math.sin(a) * r, v, pull); G.cores[G.cores.length - 1].coin = true; }
};
// a plane card floats where something valuable blew up, and drifts to you
const dropCard = (x, y, n = 1) => { for (let i = 0; i < n; i++) { const id = setup.card && setup.card(); if (id) G.items.push({ kind: 'card', id, x: x + (i - (n - 1) / 2) * 7, y: y + (i % 2) * 4, t: -0.35 - i * 0.2, sp: 0, dead: false }); } };
const burstCores = (x, y, xp, spread) => {
  const n = Math.min(24, Math.max(1, Math.round(xp)));
  for (let i = 0; i < n; i++) { const a = U.rand(TAU), r = Math.sqrt(Math.random()) * spread; addCore(x + Math.cos(a) * r, y + Math.sin(a) * r, xp / n); }
};

// ---------------------------------------------------------------- director
// Missile attack patterns. trail: a pack on your tail. pincer: two packs from both sides, weave so they collide.
// wall: a line from the front. ring: from everywhere at once, dash out.
const volley = (shape, n, kind) => {
  const p = G.p, bias = U.rand(TAU), R = 0.5 * Math.hypot(G.viewW, G.viewH) + 4;
  for (let i = 0; i < n; i++) {
    const k = i - (n - 1) / 2; let b, r = R, sx = 0;
    if (shape === 'trail') b = p.ang + Math.PI + k * 0.13; else if (shape === 'pincer') { b = p.ang + (i % 2 ? 1 : -1) * 1.9 + (i >> 1) * 0.12; } else if (shape === 'ring') b = bias + i / n * TAU; else { b = p.ang; sx = k * 7 * G.s; }
    if (shape === 'trail') r = G.viewH * 0.6 + (i % 2) * 4;
    const x = p.x + Math.cos(b) * r - Math.sin(p.ang) * sx, y = p.y + Math.sin(b) * r + Math.cos(p.ang) * sx; addMissile(kind, x, y, Math.atan2(p.y - y, p.x - x)).pack = shape !== 'pincer' && shape !== 'ring';
  }
};
const director = (dt) => {
  const d = G.dir, p = G.p, T = tier(), t = G.t;
  // curved lines of cores to fly through: always something to steer toward
  d.core -= dt;
  if (d.core <= 0) {
    d.core = U.rand(4.5, 6.5);
    const a = p.ang + U.rand(-1.3, 1.3), D = G.viewH * U.rand(0.4, 0.62), n = 5 + T * 2, bend = U.rand(-0.22, 0.22), gap = 2.1 * G.s;
    let x = p.x + Math.cos(a) * D, y = p.y + Math.sin(a) * D, h = a + U.rand(-1, 1);
    for (let i = 0; i < n; i++) {
      G.cores.push({ x, y, v: 1 + T * 0.8, vx: 0, vy: 0, pull: false, sp: 0, t: -i * 0.06, dead: false });
      h += bend; x += Math.cos(h) * gap; y += Math.sin(h) * gap;
    }
  }
  d.item -= dt;
  if (d.item <= 0) {
    d.item = U.rand(15, 22);
    const pt = edge(U.rand(-0.8, 0.8));
    G.items.push({ kind: p.hp < p.maxHp * 0.6 ? 'heart' : U.pick(['heart', 'magnet', 'emp']), x: U.lerp(p.x, pt.x, 0.75), y: U.lerp(p.y, pt.y, 0.75), t: 0, dead: false });
  }
  if (d.calm > 0) { d.calm -= dt; return; }
  // the opening is staged: missile packs only, from easy to wild
  if (G.script < 4 && t > [0.6, 3.6, 7, 10.5][G.script]) { const k = G.script++; volley(['trail', 'trail', 'pincer', 'wall'][k], [3, 5, 6, 7][k], 'sam'); }
  d.tok = Math.min(2 + T, d.tok + dt * (0.55 + T * 0.5 + t * 0.0012));
  // a golden jet runs from you: shoot it down for a free upgrade
  if (!G.boss && (d.gold -= dt) <= 0) { d.gold = U.rand(38, 50); const pt = edge(0), e = addJet('gold', pt.x, pt.y); e.ang = p.ang; e.left = 16; popup('gold', { type: 'gold' }); ev('gold', {}); }
  // missiles from beyond the screen edge
  d.missile -= dt * (G.missiles.length < 2 && t > 12 ? 2.2 : 1); // no empty sky: the next pack hurries when you have cleared this one
  if (d.missile <= 0) {
    d.missile = Math.max(1.2, 2.7 - t * 0.004) * U.rand(0.8, 1.2) * (G.boss ? 1.7 : 1);
    const A = 1 + arms() * 0.085, cap = Math.min(64, (10 + t * 0.06 + T * 5) * A), n = Math.min(Math.round((3 + Math.random() * (2.2 + t / 60)) * A), 20, Math.floor(cap - G.missiles.length));
    if (n > 0) volley(U.weighted([['trail', 4], ['pincer', 3], ['wall', 3], ['ring', t > 50 ? 1.6 : 0]]), n, U.weighted(MISSILE_TABLE[T]));
  }
  // enemy planes: first one, then a second, then more and more
  const x = t - JETS_IN.from;
  if (x > 0) {
    const slow = 1 + x / JETS_IN.every + (x / JETS_IN.ramp) ** 2, cap = Math.min(54, 12 + t * 0.075 + T * 5, slow) * (1 + arms() * 0.03) * (G.boss ? 0.5 : 1), early = Math.min(1, x / 260);
    d.credit = Math.min(14, d.credit + dt * (0.1 + 0.9 * early * early) * (1 + t * 0.0075) * (G.boss ? 0.4 : 1));
    for (let g = 0; g < 4 && G.jets.length + 1 <= cap; g++) {
      const type = x < 25 ? 'fighter' : U.weighted(JET_TABLE[T]), def = JETS[type], n = Math.max(1, Math.min(def.group || 1, Math.floor(cap - G.jets.length), 1 + Math.floor(x / 34)));
      if (d.credit < def.cost * n) break;
      d.credit -= def.cost * n; addGroup(type, n, edge(U.rand(-1, 1))); // ahead of you, so you meet them head-on
    }
  }
  if (!G.boss && (d.event -= dt) <= 0) { d.event = EVENT_GAP; skyEvent(EVENTS[G.evN++ % EVENTS.length]); }
  // flak from the ground in the later tiers: marked circles ahead of you
  if (T >= 1 && (d.flak -= dt) <= 0) {
    d.flak = U.rand(5, 8) / T;
    for (let i = 0; i < 2 + T; i++) {
      const l = U.rand(0.7, 1.7);
      G.marks.push({ x: p.x + p.vx * l + U.rand(-9, 9), y: p.y + p.vy * l + U.rand(-9, 9), r: 4.2 * G.s, t: -i * 0.15, delay: 1.25, dmg: 14, dead: false });
    }
  }
  const g = TIERS[G.bosses];
  if (g && !G.boss && p.level >= g.last) spawnBoss(g.boss);
};

// Set pieces: a ring run, a missile storm to steal, a money plane, an enemy wave.
export const skyEvent = (kind) => {
  const p = G.p, T = tier();
  if (kind === 'wave') { const q = WAVES[T], w = { type: q.type, n: Math.max(6, Math.round(q.n * Math.min(1, G.t / 220))) }; popup('wave', w); for (let i = 0; i < 2; i++) addGroup(w.type, w.n >> 1, edge(i ? 0.55 : -0.55)); ev('wave', {}); return; }
  popup('event', { type: kind }); ev('event', { type: kind });
  if (kind === 'rings') {
    const gap = 15 * G.s, bend = U.rand(0.16, 0.3) * (Math.random() < 0.5 ? -1 : 1); let a = p.ang, x = p.x + p.vx * 1.1, y = p.y + p.vy * 1.1; G.rings.length = 0;
    for (let i = 0; i < 8; i++) { x += Math.cos(a) * gap; y += Math.sin(a) * gap; a += i < 4 ? bend : -bend * 1.3; G.rings.push({ x, y, ang: a, i, t: 0, r: 4.6 * G.s, dead: false }); } G.miss = false;
  } else if (kind === 'storm') {
    // they come from behind in one fan, and you get your dashes back to take them all
    p.ch = p.chMax; const n = 14 + T * 3 + Math.min(8, G.t / 60 | 0), R = G.viewH * 0.72;
    for (let i = 0; i < n; i++) { const b = p.ang + Math.PI + (i - (n - 1) / 2) * 0.11, r = R + (i % 3) * 4, x = p.x + Math.cos(b) * r, y = p.y + Math.sin(b) * r, m = addMissile(i % 4 === 3 && T ? 'hunter' : 'sam', x, y, Math.atan2(p.y - y, p.x - x)); m.pack = true; }
  } else if (kind === 'cargo') {
    const pt = edge(U.rand(-0.3, 0.3)), e = addJet('cargo', pt.x, pt.y); e.ang = p.ang + e.side * 0.5; e.left = 24; e.spill = 0.85; if (G.t > 100) addGroup('fighter', 3, edge(0));
  }
};

// ---------------------------------------------------------------- damage
// how armed you are: the sky fills up to match, so there is always plenty to destroy
const arms = () => { let n = -1; for (const k in G.p.weapons) n += G.p.weapons[k] + 1; return n; };
const late = () => { const x = Math.max(0, G.t - 330) / 110; return x + x * x * 0.7; }; // long runs keep getting harder, then much harder
// better planes meet better enemies: they catch up with part of your power, never all of it
const foe = (k) => (G.plane.dm * (1 + (G.ups.power || 0) * UPS.power.per)) ** k;
const edm = () => (G.plane.hp * (1 + (G.ups.hull || 0) * UPS.hull.per) / 100) ** 0.6 * (1 + tier() * 0.42 + G.t / 900 + late() * 0.5); // enemy damage grows with the tier
export const damagePlayer = (d, x, y) => {
  const p = G.p;
  if (G.mode !== 'play' || G.god || p.inv > 0 || p.dash > 0 || G.fury > 0) return false;
  p.hp -= d * p.taken; p.hurtT = 0.35; p.inv = d > 7 ? 0.55 : 0.08; G.shake = Math.max(G.shake, d > 7 ? 0.8 : 0.25);
  ev('hurt', { x: x ?? p.x, y: y ?? p.y, d });
  if (p.hp <= 0) { p.hp = 0; G.mode = 'dead'; G.shake = 1.4; ev('death', { x: p.x, y: p.y }); }
  return true;
};
const killMissile = (m, how) => {
  if (m.dead) return;
  m.dead = true;
  const v = 1 + tier() * 0.8;
  if (how === 'fizzle') { G.dodged++; ev('fizzle', { x: m.x, y: m.y, ang: m.ang }); addCore(m.x, m.y, v, true); return; }
  ev('boom', { x: m.x, y: m.y, r: m.kind === 'micro' ? 1 : 1.7 });
  if (how === 'player') return;
  G.dodged++;
  if (m.kind !== 'micro' || Math.random() < 0.4) addCore(m.x, m.y, (how === 'clash' ? 2 : 1) * v);
  // a blast sets off missiles flying close together, and hurts jets caught in it
  for (const o of G.missiles) if (!o.dead && d2(o, m) < 4.8) killMissile(o, 'clash');
  for (const e of G.jets) if (!e.dead && e.id !== m.owner && d2(e, m) < (2 + e.r) ** 2) hurtJet(e, 22 * (1 + tier()));
};
export const hurtMissile = (m, d) => { m.hp -= d; if (m.hp <= 0) killMissile(m, 'shot'); };
export const hurtJet = (e, d) => {
  if (e.dead) return;
  e.hp -= d; e.flash = 0.08;
  while (e.spill > 0 && e.hp < e.max * e.spill) { e.spill -= 0.15; addCoins(e.x, e.y, 3, 1 + tier(), 4); ev('spill', { x: e.x, y: e.y }); }
  if (e.hp <= 0) killJet(e);
};
const killJet = (e) => {
  e.dead = true; G.kills++; G.multi++; G.multiT = 0.45; addChain(FURY.kill * Math.min(3, 0.6 + e.d.xp * 0.3));
  const big = !!e.d.boss;
  ev('boom', { x: e.x, y: e.y, r: big ? 9 : 1.6 + e.r, jet: true, boss: big, type: e.type, ang: e.ang, vx: Math.cos(e.ang) * 8, vy: Math.sin(e.ang) * 8 });
  G.shake = Math.max(G.shake, big ? 1.5 : Math.min(0.5, 0.12 + e.r * 0.08));
  burstCores(e.x, e.y, e.d.xp * (1 + tier() * 0.35) * (1 + Math.min(G.chain, 50) * 0.01), big ? 12 : 1 + e.r);
  if (big) addCoins(e.x, e.y, 30, [2, 4, 8][tier()], 14); else if (e.type === 'gold') addCoins(e.x, e.y, 18, 1 + tier(), 6); else if (e.type === 'cargo') addCoins(e.x, e.y, 16, 1 + tier(), 6);
  else if (Math.random() < 0.16 + e.d.xp * 0.1) addCoins(e.x, e.y, 1 + (e.d.xp > 8 ? 4 : 0), 1 + tier(), 1.5);
  if (big) dropCard(e.x, e.y, 1 + Math.min(2, G.bosses)); else if (e.type === 'cargo') dropCard(e.x, e.y); else if (e.type === 'gold' && Math.random() < 0.35) dropCard(e.x, e.y);
  // formations go up together
  if (!big) for (const o of G.jets) if (!o.dead && !o.d.boss && d2(o, e) < (3.6 + e.r + o.r) ** 2) hurtJet(o, (5 + e.r * 3) * G.p.dm);
  if (e.type === 'gold') { G.golds++; G.queued++; popup('gift'); ev('gift', { x: e.x, y: e.y }); for (const c of G.cores) c.pull = true; }
  if (!big && Math.random() < 0.012) G.items.push({ kind: 'heart', x: e.x, y: e.y, t: 0, dead: false });
  if (big) bossDown();
};
// every kill, near miss and stolen missile keeps the chain alive and feeds the fury meter
const addChain = (rage) => {
  G.chain++; G.chainT = 3.2; G.bestChain = Math.max(G.bestChain, G.chain);
  if (G.fury > 0) return;
  G.rage += rage * G.p.rage / (1 + G.t / 110);
  if (G.rage >= 1) { G.rage = 0; G.furies++; G.fury = G.furyMax = FURY.time + (G.plane.perk.furyT || 0); recalc(); G.slowmo = Math.max(G.slowmo, 0.5); popup('fury'); ev('fury', { x: G.p.x, y: G.p.y }); }
};
// a missile changes sides and goes after the nearest enemy
const steal = (m, used) => {
  m.dead = true; G.dodged++; G.stolen++; addChain(FURY.steal);
  const t = nearestJet(m.x, m.y, 90 * G.s, used) || nearestJet(m.x, m.y, 90 * G.s); if (t) used.add(t);
  G.rockets.push({ id: uid++, x: m.x, y: m.y, ang: m.ang, tgt: t, age: 0.25, life: 4, dmg: (m.kind === 'micro' ? 20 : 46) * G.p.dm, blast: 4.2 * G.s, hj: true, dead: false });
  addCore(m.x, m.y, 1 + tier() * 0.8, true); ev('steal', { x: m.x, y: m.y });
};
const stealNear = (R) => { const p = G.p, used = new Set(); let n = 0; for (const m of G.missiles) if (!m.dead && d2(m, p) < R * R) { steal(m, used); n++; } return n; };
export const dash = () => {
  const p = G.p; if (G.mode !== 'play' || p.ch < 1 || p.dash > 0) return false;
  p.ch--; p.dash = DASH.time; p.dashes++; G.shake = Math.max(G.shake, 0.35); p.spd = p.speed * DASH.speed; p.haul = 0;
  ev('dash', { x: p.x, y: p.y, ang: p.ang }); return true;
};
const bossDown = () => {
  const p = G.p;
  G.boss = null; G.bosses++; G.slowmo = 1.6;
  Object.assign(G.dir, { calm: 5, event: 16, credit: 0 });
  for (const m of G.missiles) if (!m.dead) { m.dead = true; ev('boom', { x: m.x, y: m.y, r: 1.4 }); addCore(m.x, m.y, 1); }
  for (const l of [G.marks, G.eb]) for (const o of l) o.dead = true;
  for (const c of G.cores) c.pull = true;
  p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35);
  if (G.bosses < 4) setFrame(G.bosses); // faster, wider, stronger
  if (G.bosses === 3) G.won = true;
};
const setFrame = (i) => {
  const p = G.p; if (p.frame >= i) return;
  p.frame = i; recalc(); p.inv = 2.5; G.slowmo = Math.max(G.slowmo, 1.4);
  for (const m of G.missiles) if (d2(m, p) < (14 * G.s) ** 2) killMissile(m, 'shot');
  popup('frame', { frame: i }); ev('tier', { x: p.x, y: p.y, frame: i });
};

// ---------------------------------------------------------------- targeting helpers
const nearestJet = (x, y, R, used) => {
  let b = null, bd = R * R;
  for (const e of G.jets) { if (e.dead || (used && used.has(e))) continue; const q = (e.x - x) ** 2 + (e.y - y) ** 2; if (q < bd) { bd = q; b = e; } }
  return b;
};
const nearestThreat = (x, y, R, used) => {
  let b = nearestJet(x, y, R, used), bd = b ? (b.x - x) ** 2 + (b.y - y) ** 2 : R * R;
  for (const m of G.missiles) { if (m.dead || (used && used.has(m))) continue; const q = (m.x - x) ** 2 + (m.y - y) ** 2; if (q < bd) { bd = q; b = m; } }
  return b;
};
const hurtAny = (t, d) => (t.kind ? hurtMissile(t, d) : hurtJet(t, d));
const blast = (x, y, r, dmg, quiet) => {
  if (!quiet) ev('boom', { x, y, r: r * 0.6 }); else if (quiet === 'pop') ev('pop', { x, y, r });
  for (const e of G.jets) if (!e.dead && (e.x - x) ** 2 + (e.y - y) ** 2 < (r + e.r) ** 2) hurtJet(e, dmg);
  for (const m of G.missiles) if (!m.dead && (m.x - x) ** 2 + (m.y - y) ** 2 < r * r) hurtMissile(m, dmg);
};
const shoot = (x, y, ang, dmg, spd, life, o = {}) => G.pb.push({ x, y, ang, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, dmg, life, pierce: 0, boom: 0, hit: null, dead: false, ...o });
// aim where a moving target will be
const lead = (x, y, t, spd) => {
  const v = t.d.spd * G.p.base, d = Math.hypot(t.x - x, t.y - y) / spd;
  return Math.atan2(t.y + Math.sin(t.ang) * v * d - y, t.x + Math.cos(t.ang) * v * d - x);
};
const pulse = (x, y, R, dmg) => {
  ev('emp', { x, y, r: R });
  for (const m of G.missiles) if (!m.dead && (m.x - x) ** 2 + (m.y - y) ** 2 < R * R) killMissile(m, 'shot');
  for (const e of G.jets) if (!e.dead && (e.x - x) ** 2 + (e.y - y) ** 2 < (R + e.r) ** 2) { hurtJet(e, dmg); if (!e.d.boss) e.stun = 1.2; }
  for (const b of G.eb) if ((b.x - x) ** 2 + (b.y - y) ** 2 < R * R) b.dead = true;
};

// ---------------------------------------------------------------- weapons (l = level index 0..3, 4 = evolved)
// a weapon you have just picked runs in overdrive for a few seconds: faster, stronger, so you feel it at once
const over = (id) => G.p.over && G.p.over.id === id;
const pow = (id) => G.p.dm * (over(id) ? 1.6 : 1);
const ready = (id, dt, cd) => {
  const c = G.p.cd; c[id] = (c[id] ?? cd * 0.5) - dt;
  if (c[id] > 0) return false;
  c[id] = cd * G.p.cdm * (G.fury > 0 ? 0.5 : 1) * (over(id) ? 0.4 : 1); return true;
};
// a blast that keeps going: smaller ones go off around it a moment later
const nuke = (x, y, r, dmg, kids) => {
  blast(x, y, r, dmg, true); ev('nuke', { x, y, r }); G.shake = Math.max(G.shake, Math.min(0.55, 0.12 + r * 0.03));
  for (let i = 0; i < kids; i++) { const a = i / kids * TAU + U.rand(0.5), q = r * U.rand(0.75, 1.15); G.pops.push({ x: x + Math.cos(a) * q, y: y + Math.sin(a) * q, r: r * 0.5, dmg: dmg * 0.5, t: 0.1 + i * 0.055, dead: false }); }
};
const missileOut = (i, l) => {
  const p = G.p, s = i % 2 ? 1 : -1, R = 42 * G.s, t = nearestJet(p.x, p.y, R, p.locked) || nearestThreat(p.x, p.y, R, p.locked) || nearestThreat(p.x, p.y, R); if (t) p.locked.add(t);
  G.rockets.push({ id: uid++, x: p.x - Math.sin(p.ang) * s * 1.6, y: p.y + Math.cos(p.ang) * s * 1.6, ang: p.ang + s * (0.7 + (i >> 1) % 4 * 0.3), tgt: t, age: 0, life: 3, dmg: [20, 23, 27, 32, 38][l] * pow('aam'), blast: [2.6, 2.9, 3.2, 3.6, 4.2][l] * G.s, own: true, dead: false });
  ev('launch', { x: p.x, y: p.y, ang: p.ang + s * 0.8, own: true });
};
const W = {
  // twin heavy cannons with explosive shells
  gun(dt, l) {
    const p = G.p, cone = [0.6, 0.65, 0.7, 0.78, 1.05][l], R = 29 * G.s, sp = 92 * G.s;
    if (!ready('gun', dt, 1 / [7, 8.5, 10, 12, 16][l])) return;
    let best = null, bs = 1e9;
    const look = (t) => {
      const dx = t.x - p.x, dy = t.y - p.y, q = dx * dx + dy * dy;
      if (t.dead || q > R * R) return;
      const a = Math.abs(U.turn(p.ang, Math.atan2(dy, dx))); if (a > cone) return;
      const s = q * (1 + a * 2) * (t.kind ? 3 : 1); if (s < bs) { bs = s; best = t; }
    };
    G.jets.forEach(look); G.missiles.forEach(look);
    if (!best) { p.cd.gun = 0.04; return; }
    const a = p.ang + U.clamp(U.turn(p.ang, lead(p.x, p.y, best, sp)), -cone, cone), n = [2, 2, 3, 4, 6][l], dmg = [4, 5.5, 6, 7, 8][l] * pow('gun'), fan = [0, 0, 0.035, 0.05, 0.06][l];
    const c = Math.cos(p.ang), s = Math.sin(p.ang);
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2, o = k * 1.15;
      shoot(p.x + c * 2 - s * o, p.y + s * 2 + c * o, a + k * fan + U.rand(-0.02, 0.02), dmg, sp, R / sp * 1.2, { pierce: l >= 3 ? 1 : 0, boom: l >= 1 && i === (n >> 1) ? [0, 1.5, 1.8, 2.2, 3][l] * G.s : 0, lv: l });
    }
    ev('gun', { x: p.x + c * 2.4, y: p.y + s * 2.4, l });
  },
  // a whole rack of homing missiles, one after another, each hunting something else
  aam(dt, l) {
    const p = G.p;
    if (p.rack > 0 && (p.rackT -= dt) <= 0) { p.rackT = 0.045; missileOut(p.rackN++, l); p.rack--; }
    if (!ready('aam', dt, [2.5, 2.35, 2.2, 2, 1.7][l])) return;
    if (!nearestThreat(p.x, p.y, 42 * G.s)) { p.cd.aam = 0.15; return; }
    p.rack = [4, 6, 8, 11, 18][l]; p.rackN = 0; p.rackT = 0; p.locked = new Set();
  },
  // two wings of fire; every flare blows up what it touches
  flare(dt, l) {
    const p = G.p, n = [10, 14, 18, 24, 34][l];
    if (!ready('flare', dt, [3.8, 3.5, 3.1, 2.7, 2.2][l])) return;
    if (!nearestThreat(p.x, p.y, 26 * G.s)) { p.cd.flare = 0.12; return; }
    const fresh = [];
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1, k = (i >> 1) / Math.max(1, (n >> 1) - 1), a = p.ang + Math.PI + s * (0.2 + k * 1.75), sp = (26 + k * 34) * G.s;
      fresh.push({ id: uid++, x: p.x, y: p.y, vx: p.vx * 0.55 + Math.cos(a) * sp, vy: p.vy * 0.55 + Math.sin(a) * sp, life: 1.9 + U.rand(0.5), hot: [12, 15, 19, 24, 34][l] * pow('flare'), dead: false });
    }
    G.flares.push(...fresh);
    for (const m of G.missiles) if (!m.dead && !m.lure && d2(m, p) < (30 * G.s) ** 2 && Math.random() < [0.75, 0.82, 0.88, 0.94, 1][l]) m.lure = U.pick(fresh);
    ev('flare', { x: p.x, y: p.y, ang: p.ang, l });
  },
  // armed wingmen: cannons and missiles of their own
  wing(dt, l) {
    const p = G.p, n = [2, 2, 3, 4, 6][l], R = 27 * G.s, sp = 88 * G.s, ca = Math.cos(p.ang), sa = Math.sin(p.ang);
    while (G.drones.length < n) G.drones.push({ id: uid++, x: p.x - ca * 60, y: p.y - sa * 60, ang: p.ang, av: 0, cd: U.rand(0.3), mc: U.rand(0.4, 1.4) });
    for (let i = 0; i < n; i++) {
      const w = G.drones[i], s = i % 2 ? 1 : -1, row = 1 + (i >> 1), bx = -2.8 * row, by = 5 * row * s, k = 1 - Math.exp(-7 * dt);
      w.x += p.vx * dt; w.y += p.vy * dt;
      w.x += (p.x + ca * bx - sa * by - w.x) * k; w.y += (p.y + sa * bx + ca * by - w.y) * k; w.ang = p.ang; w.av = p.av;
      const ok = over('wing') ? 0.5 : 1;
      if ((w.mc -= dt) <= 0) {
        const t = nearestThreat(w.x, w.y, R * 1.3); w.mc = t ? [2.6, 2.1, 1.8, 1.5, 1.1][l] * p.cdm * ok : 0.2;
        if (t) { G.rockets.push({ id: uid++, x: w.x, y: w.y, ang: w.ang + s * 0.5, tgt: t, age: 0.1, life: 2.6, dmg: [20, 24, 28, 34, 42][l] * p.dm, blast: 2.8 * G.s, own: true, dead: false }); ev('launch', { x: w.x, y: w.y, ang: w.ang, own: true }); }
      }
      if ((w.cd -= dt) > 0) continue;
      const t = nearestThreat(w.x, w.y, R);
      w.cd = t ? [0.15, 0.12, 0.11, 0.09, 0.075][l] * p.cdm * ok : 0.08;
      if (t) { shoot(w.x, w.y, lead(w.x, w.y, t, sp) + U.rand(-0.04, 0.04), [3.5, 4.5, 5.5, 6.5, 8][l] * pow('wing'), sp, R / sp * 1.1, { small: true }); ev('wgun', { x: w.x + ca * 1.6, y: w.y + sa * 1.6 }); }
    }
  },
  // a beam as wide as your plane that reaches past the edge of the screen
  laser(dt, l) {
    const p = G.p, L = p.las, R = [46, 50, 54, 58, 60][l] * G.s, w = [1.5, 1.9, 2.4, 3, 2.4][l] * G.s, dps = [110, 145, 185, 240, 200][l] * pow('laser');
    if (l >= 4) { L.on = 1; L.ang += 2.6 * dt; }
    else if (L.on > 0) {
      L.on -= dt; const t = nearestThreat(p.x, p.y, R);
      if (t) L.ang += U.clamp(U.turn(L.ang, Math.atan2(t.y - p.y, t.x - p.x)), -6.5 * dt, 6.5 * dt);
    } else if (ready('laser', dt, [3.2, 3, 2.7, 2.3][l])) {
      const t = nearestThreat(p.x, p.y, R); if (!t) { p.cd.laser = 0.1; return; }
      L.on = L.max = [1.1, 1.35, 1.6, 2][l]; L.ang = Math.atan2(t.y - p.y, t.x - p.x); ev('laser', { x: p.x, y: p.y, l }); G.shake = Math.max(G.shake, 0.35);
    }
    if (L.on <= 0) return;
    G.shake = Math.max(G.shake, l >= 4 ? 0.06 : 0.16);
    for (let b = 0, n = l >= 4 ? 3 : 1; b < n; b++) {
      const a = L.ang + b * TAU / n, c = Math.cos(a), s = Math.sin(a);
      const hit = (t, rr) => { const dx = t.x - p.x, dy = t.y - p.y, f = dx * c + dy * s; return f > 0 && f < R && Math.abs(dy * c - dx * s) < rr + w; };
      for (const e of G.jets) if (!e.dead && hit(e, e.r)) { hurtJet(e, dps * dt); ev('melt', { x: e.x, y: e.y, ang: a }); }
      for (const m of G.missiles) if (!m.dead && hit(m, m.d.r)) hurtMissile(m, dps * dt);
      for (const q of G.eb) if (!q.dead && hit(q, 0)) q.dead = true;
      G.beams.push({ x: p.x, y: p.y, ang: a, len: R, w: w * (l >= 4 ? 1 : Math.min(1, L.on * 7, (L.max - L.on) * 14 + 0.2)), own: true, lv: l });
    }
  },
  // lightning that jumps from enemy to enemy, and a shockwave
  emp(dt, l) {
    const p = G.p, R = [17, 19.5, 22, 25, 32][l] * G.s;
    if (ready('bolt', dt, [0.85, 0.72, 0.6, 0.48, 0.3][l] * (over('emp') ? 0.5 : 1))) {
      const used = new Set(); let x = p.x, y = p.y, n = 0;
      for (; n < [3, 4, 6, 8, 12][l]; n++) {
        const t = nearestThreat(x, y, n ? 15 * G.s : R * 1.15, used); if (!t) break;
        used.add(t); ev('bolt', { x, y, x2: t.x, y2: t.y, n }); x = t.x; y = t.y; hurtAny(t, [16, 20, 26, 34, 46][l] * pow('emp')); if (!t.kind && !t.d.boss) t.stun = 0.5;
      }
      if (!n) p.cd.bolt = 0.1;
    }
    if (!ready('emp', dt, [5, 4.6, 4.2, 3.7, 3][l])) return;
    if (!nearestThreat(p.x, p.y, R)) { p.cd.emp = 0.15; return; }
    pulse(p.x, p.y, R, [26, 34, 44, 58, 90][l] * pow('emp')); G.shake = Math.max(G.shake, 0.4);
  },
  // bombs that take a piece of the sky with them
  mine(dt, l) {
    const p = G.p, n = [1, 2, 2, 3, 4][l];
    if (!ready('mine', dt, [1.35, 1.3, 1.1, 1, 0.7][l])) return;
    for (let i = 0; i < n; i++) {
      const a = p.ang + Math.PI + (i - (n - 1) / 2) * 0.85, c = Math.cos(a), s = Math.sin(a);
      G.mines.push({ id: uid++, x: p.x + c * 2.5, y: p.y + s * 2.5, vx: c * 16, vy: s * 16, t: 0, life: 5, r: [6, 6.8, 7.6, 8.6, 10.5][l] * G.s, dmg: [42, 50, 60, 74, 100][l] * pow('mine'), kids: [3, 4, 5, 6, 8][l], dead: false });
    }
    ev('drop', { x: p.x, y: p.y });
  },
  // a dragon's breath out of the back of your plane
  burn(dt, l) {
    const p = G.p, big = over('burn') ? 1.25 : 1, R = [15, 17.5, 20.5, 24, 30][l] * G.s * big, half = [0.4, 0.46, 0.52, 0.6, 0.75][l], dps = [75, 95, 120, 155, 220][l] * pow('burn'), back = p.ang + Math.PI;
    p.burnOn = true; p.burnR = R; p.burnW = half;
    const inCone = (t, r) => { const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy); return d < R + r && Math.abs(U.turn(back, Math.atan2(dy, dx))) < half + r / Math.max(2, d); };
    for (const e of G.jets) if (!e.dead && inCone(e, e.r)) hurtJet(e, dps * dt);
    for (const m of G.missiles) if (!m.dead && inCone(m, m.d.r)) hurtMissile(m, dps * dt);
    if (l >= 2 && ready('burnz', dt, l >= 4 ? 0.09 : 0.16)) G.fires.push({ x: p.x - Math.cos(p.ang) * 6, y: p.y - Math.sin(p.ang) * 6, r: (l >= 4 ? 3.2 : 2.2) * G.s, t: 0, life: l >= 4 ? 3 : 1.8, dps: 60 * pow('burn'), blue: l >= 4, dead: false });
  },
};
// picking a weapon: it fires at once, at full power, and something to shoot comes along
const PREY = { gun: 'wall', laser: 'wall', aam: 'ring', emp: 'ring', wing: 'ring', flare: 'trail', mine: 'trail', burn: 'trail' };
const overdrive = (id, fresh) => {
  const p = G.p; p.over = { id, t: fresh ? 5 : 3 }; p.cd[id] = 0; if (id === 'emp') p.cd.bolt = 0; if (id === 'laser') p.las.on = 0;
  if (id === 'wing') for (const w of G.drones) { w.cd = 0; w.mc = 0; }
  p.inv = Math.max(p.inv, fresh ? 1.6 : 0.9); p.ch = Math.min(p.chMax, p.ch + 1);
  if (!G.boss) volley(PREY[id], (fresh ? 8 : 5) + tier() * 2, 'sam');
  for (const m of G.missiles) if (!m.dead && d2(m, p) < (9 * G.s) ** 2) killMissile(m, 'shot');
  ev('over', { x: p.x, y: p.y, ang: p.ang, id, fresh });
};

// ---------------------------------------------------------------- enemies
const steerTo = (o, want, rate, dt) => {
  rate *= AGILITY;
  const s = U.clamp(U.turn(o.ang, want), -rate * dt, rate * dt);
  o.ang += s; o.av = U.lerp(o.av, s / dt, Math.min(1, dt * 6));
};
const fly = (o, v, dt) => { o.x += Math.cos(o.ang) * v * dt; o.y += Math.sin(o.ang) * v * dt; };
const fireAt = (e, ang, spread, dmg, sp = 2.5) => {
  const a = ang + U.rand(-spread, spread), v = G.p.base * sp;
  G.eb.push({ x: e.x + Math.cos(ang) * e.r, y: e.y + Math.sin(ang) * e.r, ang: a, vx: Math.cos(a) * v, vy: Math.sin(a) * v, dmg, life: 1.5, dead: false });
  ev('egun', { x: e.x, y: e.y });
};
const launchFrom = (e, kind, n) => {
  for (let i = 0; i < n; i++) { const a = e.ang + (i - (n - 1) / 2) * 0.7; addMissile(kind, e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, a, e.id); }
};
const updateJet = (e, dt) => {
  const p = G.p, d = e.d;
  e.t += dt; e.flash -= dt;
  if (e.stun > 0) { e.stun -= dt; fly(e, p.base * d.spd * 0.5, dt); return; }
  const dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1, to = Math.atan2(dy, dx), off = Math.abs(U.turn(e.ang, to));
  if (d.boss) updateBoss(e, dt, dx, dy, dist, to);
  else {
    let want = to, spd = d.spd;
    if (d.ai === 'chase') {
      // make a pass, break away, come round again: a dogfight, not a conga line
      if (e.brk > 0) { e.brk -= dt; want = to + Math.PI + e.side * 0.7; }
      else if (dist < 5.5) { e.brk = U.rand(0.9, 1.7); e.side = -e.side; }
      if (dist > 26 * G.s) spd *= 1.25;
    } else if (d.ai === 'stand') {
      const ring = 19 * G.s;
      want = dist > ring * 1.2 ? to : dist < ring * 0.7 ? to + Math.PI * 0.8 * e.side : to + e.side * 1.35;
      if (dist > ring * 1.6) spd *= 1.3;
    } else if (d.ai === 'flee') {
      // keeps ahead of you and weaves; catches its breath now and then so you can close in
      want = to + Math.PI + Math.sin(e.t * 1.7) * 0.9; spd = dist < 16 * G.s ? (Math.sin(e.t * 0.9) > 0.2 ? 1.12 : 0.78) : 0.6;
      if ((e.left -= dt) <= 0) spd = 2.4; if (e.left < -4) { e.dead = true; return; }
    } else if (d.ai === 'haul') {
      // lumbers along ahead of you, then climbs away
      want = e.t < 1.5 ? p.ang + e.side * 0.5 : e.ang + Math.sin(e.t * 0.7) * 0.25; if (dist > 34 * G.s) want = to + e.side * 0.9; if ((e.left -= dt) <= 0) spd = 2; if (e.left < -4) { e.dead = true; return; }
    } else if (d.ai === 'cross') want = e.t < 1 ? to : to + e.side * 0.9;
    else { const l = Math.min(0.8, dist / (p.base * 2)); want = Math.atan2(dy + p.vy * l, dx + p.vx * l); }
    for (const o of G.jets) if (o !== e && !o.dead) { const q = d2(o, e); if (q < 10 && q > 0.001) want += U.clamp(U.turn(e.ang, Math.atan2(e.y - o.y, e.x - o.x)), -0.6, 0.6) * (1 - q / 10); }
    steerTo(e, want, d.turn, dt); fly(e, p.base * spd, dt);
  }
  if (d.gun && e.brk <= 0) {
    e.fire -= dt;
    if (e.fire <= 0 && dist < d.gun.range * G.s && off < 0.28 && G.dir.tok >= 1) { G.dir.tok--; e.fire = d.gun.cd * U.rand(0.8, 1.3); e.burst = d.gun.burst; }
    if (e.burst > 0 && (e.gunCd -= dt) <= 0) { e.burst--; e.gunCd = 1 / d.gun.rate; fireAt(e, e.ang, 0.05, d.gun.dmg * edm()); }
  }
  if (d.launch) {
    e.launch -= dt;
    // a visible lock-on before each launch
    if (e.lock > 0) { e.lock -= dt; if (e.lock <= 0) launchFrom(e, d.launch.kind, d.launch.n); }
    else if (e.launch <= 0 && dist < 34 * G.s && G.missiles.length < 30) { e.lock = 0.75; e.launch = d.launch.cd * U.rand(0.85, 1.25); ev('lock', { x: e.x, y: e.y }); }
  }
  // left far behind: come back in from ahead
  if (dist > 0.5 * Math.hypot(G.viewW, G.viewH) + (d.boss ? 30 : 9)) {
    if (d.boss) { const k = (1 - Math.exp(-1.5 * dt)) * 0.5; e.x += dx * k; e.y += dy * k; }
    else if (e.type !== 'gold' && e.type !== 'cargo') { const pt = edge(U.rand(-0.9, 0.9)); e.x = pt.x; e.y = pt.y; e.ang = Math.atan2(p.y - e.y, p.x - e.x); e.warp = true; }
  }
  // dashing or furious, you are the weapon
  if (!e.dead && dist < e.r + p.r + 1 && (p.dash > 0 || G.fury > 0)) {
    if (!d.boss) { G.shake = Math.max(G.shake, 0.3); ev('ram', { x: e.x, y: e.y }); hurtJet(e, 400 * p.dm); } else if (!(e.ramT > G.t)) { e.ramT = G.t + 0.6; hurtJet(e, 70 * p.dm); ev('ram', { x: p.x, y: p.y }); }
    return;
  }
  if (!e.dead && d.ram && dist < e.r * 0.8 + p.r && damagePlayer(d.ram * edm(), e.x, e.y)) { p.inv = 1.1; ev('boom', { x: (e.x + p.x) / 2, y: (e.y + p.y) / 2, r: 1.4 }); hurtJet(e, 40 * p.dm); }
};
const updateBoss = (e, dt, dx, dy, dist, to) => {
  const p = G.p, d = e.d, rage = e.hp < e.max * 0.5;
  let want = to, spd = d.spd, turn = d.turn;
  e.next -= dt * (rage ? 1.35 : 1);
  if (e.type === 'fortress') {
    want = to + e.side * 1.05; if (dist > 24 * G.s) { want = to; spd = 1.25; turn = 1; }
    if (e.next <= 0) {
      e.phase++; e.next = 3.4;
      if (e.phase % 3 === 0) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; G.marks.push({ x: p.x + Math.cos(a) * 11 * G.s, y: p.y + Math.sin(a) * 11 * G.s, r: 3.6 * G.s, t: -i * 0.05, delay: 1.3, dmg: 14, dead: false }); }
      else if (e.phase % 3 === 1) for (let i = 0; i < 5; i++) { const s = i % 2 ? 1 : -1; addMissile('sam', e.x - Math.sin(e.ang) * s * (2 + i), e.y + Math.cos(e.ang) * s * (2 + i), e.ang + s * 1.1, e.id); }
      else addGroup('fighter', 2, { x: e.x, y: e.y });
    }
    if ((e.gunCd -= dt) <= 0 && dist < 22 * G.s) { e.gunCd = 0.42; fireAt(e, to, 0.22, 3, 2); }
  } else if (e.type === 'carrier') {
    want = to + e.side * 1.2; if (dist > 28 * G.s) { want = to; spd = 1.25; turn = 1; }
    if (e.beam) {
      const b = e.beam, hot = b.t > 1.1;
      b.t += dt; b.ang += b.w * dt * (hot ? 1 : 0.25);
      for (let i = 0; i < b.n; i++) {
        const a = b.ang + i * TAU / b.n, c = Math.cos(a), s = Math.sin(a), f = dx * c + dy * s;
        G.beams.push({ x: e.x, y: e.y, ang: a, len: 60 * G.s, w: hot ? 1.5 : 0.2, own: false, warn: !hot });
        if (hot && f > 0 && Math.abs(dy * c - dx * s) < 1.5 + p.r * 0.6) damagePlayer(15 * edm());
      }
      if (b.t > 5) e.beam = null;
    }
    if (e.next <= 0) {
      e.phase++; e.next = 3.2;
      if (e.phase % 4 === 0) { e.beam = { ang: to + 0.9 * e.side, w: -0.42 * e.side, t: 0, n: rage ? 3 : 2 }; e.next = 5.4; ev('lock', { x: e.x, y: e.y }); }
      else if (e.phase % 2) addGroup('drone', 6, { x: e.x, y: e.y });
      else launchFrom(e, U.pick(['hunter', 'sam', 'cluster']), 3);
    }
  } else {
    // the Wraith fades out, reappears and dives through you with a fan of darts
    const m = e.phase % 3;
    e.cloak = U.clamp(e.cloak + (m === 2 ? dt * 1.6 : -dt * 2.5), 0, 0.92);
    if (e.brk > 0) { e.brk -= dt; want = to + Math.PI + e.side; } else if (dist < 6) { e.brk = 1.6; e.side = -e.side; }
    if (m === 2) { spd = 1.6; want = to + e.side * 1.4; }
    if (e.next <= 0) {
      e.phase++; e.next = 2.7;
      if (e.phase % 3 === 0) launchFrom(e, 'dart', rage ? 6 : 4);
      else if (e.phase % 3 === 1) { launchFrom(e, 'cluster', 2); launchFrom(e, 'hunter', 2); }
    }
    e.fire -= dt;
    if (e.fire <= 0 && Math.abs(U.turn(e.ang, to)) < 0.3 && dist < 26 * G.s) { e.fire = 1.6; e.burst = 8; }
    if (e.burst > 0 && (e.gunCd -= dt) <= 0) { e.burst--; e.gunCd = 0.08; fireAt(e, e.ang, 0.07, 6); }
  }
  steerTo(e, want, turn, dt); fly(e, p.base * spd, dt);
};
const graze = (m) => {
  G.grazes++; addChain(FURY.graze); G.p.ch = Math.min(G.p.chMax, G.p.ch + DASH.graze);
  addCore(m.x, m.y, 1 + Math.min(4, G.chain * 0.5), true);
  ev('graze', { x: m.x, y: m.y, n: G.chain });
};
const updateMissile = (m, dt) => {
  const p = G.p, d = m.d;
  m.age += dt; m.life -= dt;
  if (m.lure && m.lure.dead) m.lure = null;
  const tg = m.lure || p, dx = tg.x - m.x, dy = tg.y - m.y, dist = Math.hypot(dx, dy) || 1;
  if (m.life > 0.35) steerTo(m, Math.atan2(dy, dx) + Math.sin(m.age * 5 + m.wob) * 0.1, d.turn * (m.lure ? 2.4 : p.stealth) * (m.age < 0.25 ? 0.3 : 1), dt);
  fly(m, p.base * d.spd * Math.min(1, 0.45 + m.age * 1.4) * (m.life < 0.35 ? 0.6 : 1), dt);
  if (m.life <= 0) return killMissile(m, 'fizzle');
  if (m.lure) { if (dist < 1.4) { const f = m.lure; f.dead = true; killMissile(m, 'shot'); blast(f.x, f.y, 3 * G.s, f.hot); } return; }
  if (d.split && dist < 11 * G.s && m.age > 0.6) {
    m.dead = true; ev('split', { x: m.x, y: m.y });
    for (let i = 0; i < d.split; i++) addMissile('micro', m.x, m.y, m.ang + (i - (d.split - 1) / 2) * 0.42, m.owner);
    return;
  }
  if (dist < d.r + p.r * 0.75) { killMissile(m, 'player'); damagePlayer(d.dmg * edm(), m.x, m.y); return; }
  // near miss: its closest approach has just passed
  if (!m.grazed && dist > m.near && m.near < 3.8) { m.grazed = true; graze(m); }
  m.near = Math.min(m.near, dist);
  if (m.age > 0.7) for (const e of G.jets) if (!e.dead && e.id !== m.owner && d2(e, m) < (e.r + d.r) ** 2) { hurtJet(e, 24 * (1 + tier())); return killMissile(m, 'clash'); }
};

// ---------------------------------------------------------------- level-ups and cards
const gainXp = (v) => {
  const p = G.p; p.xp += v;
  while (p.xp >= p.xpNext) { p.xp -= p.xpNext; p.level++; p.xpNext = xpNeed(p.level); G.queued++; recalc(); p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.06); }
};
export const rollCards = () => {
  const p = G.p, pool = [], w = p.weapons, s = p.passives, nw = Object.keys(w).length, ns = Object.keys(s).length;
  for (const id in WEAPONS) {
    if (!(id in w)) { if (nw < MAX_SLOTS) pool.push([{ kind: 'new', id }, nw < 3 ? 3.2 : 1.8]); }
    else if (w[id] < 3) pool.push([{ kind: 'up', id }, 3]);
    else if (w[id] === 3) pool.push([{ kind: 'evo', id }, 9]);
  }
  for (const id in PASSIVES) if (id in s ? s[id] < MAX_PASSIVE : ns < MAX_SLOTS) pool.push([{ kind: 'pas', id }, id in s ? 1.7 : 1.3]);
  if (p.level >= 6 && !Object.keys(p.trade).length) for (const id in TRADES) pool.push([{ kind: 'trade', id }, 0.35]);
  const out = [];
  while (out.length < 3 && pool.length) { const c = U.weighted(pool); out.push(c); pool.splice(pool.findIndex((q) => q[0] === c), 1); }
  while (out.length < 3) out.push({ kind: 'fix', id: 'heart' });
  return out;
};
const openCards = () => { G.offer = rollCards(); G.mode = 'cards'; ev('level', {}); };
export const reroll = () => { if (G.rerolls <= 0 || G.mode !== 'cards') return false; G.rerolls--; G.offer = rollCards(); return true; };
export const pickCard = (i) => {
  const c = G.offer && G.offer[i], p = G.p; if (!c) return false;
  if (c.kind === 'new') p.weapons[c.id] = 0;
  else if (c.kind === 'up') p.weapons[c.id]++;
  else if (c.kind === 'evo') { p.weapons[c.id] = 4; popup('evo', { id: c.id }); ev('evo', { x: p.x, y: p.y }); G.slowmo = 0.7; }
  else if (c.kind === 'pas') p.passives[c.id] = lvl(c.id) + 1;
  else if (c.kind === 'trade') p.trade[c.id] = true;
  else p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3);
  recalc(); G.offer = null; G.mode = 'play'; p.inv = Math.max(p.inv, 0.6);
  if (c.id in p.weapons && c.kind !== 'pas') overdrive(c.id, c.kind !== 'up');
  return true;
};

// ---------------------------------------------------------------- frame update. steer: {x,y} direction, or null to fly straight
const sweep = (list) => { let j = 0; for (const o of list) if (!o.dead) list[j++] = o; list.length = j; };
export const update = (dt, steer) => {
  if (G.mode !== 'play' || dt <= 0) return;
  const p = G.p, ms = G.missiles;
  G.t += dt; p.inv -= dt; p.hurtT -= dt; G.shake = Math.max(0, G.shake - dt * 1.9); G.slowmo = Math.max(0, G.slowmo - dt * 2);
  if (G.chainT > 0 && (G.chainT -= dt) <= 0) G.chain = 0;
  // dash, fury and multi-kills
  p.ch = Math.min(p.chMax, p.ch + dt / DASH.regen * p.dashRate * (1 + 0.08 * lvl('agility')));
  if (p.dash > 0) { p.dash -= dt; p.haul += stealNear(p.reach * G.s); if (p.dash <= 0) { p.inv = Math.max(p.inv, 0.35); if (p.haul > 2) { G.slowmo = Math.max(G.slowmo, 0.3); popup('steal', { n: p.haul }); } } }
  if (G.fury > 0) { stealNear(5 * G.s); if ((G.fury -= dt) <= 0) { G.fury = 0; p.inv = Math.max(p.inv, 1.2); recalc(); ev('furyend', {}); } }
  if (G.multi && (G.multiT -= dt) <= 0) { if (G.multi >= 5) { popup('multi', { n: G.multi }); G.slowmo = Math.max(G.slowmo, 0.25); ev('multi', { n: G.multi }); } G.multi = 0; }
  for (const q of G.popups) q.t += dt;
  if (G.popups.length && G.popups[0].t >= G.popups[0].dur) G.popups.length = 0;
  if (p.over && (p.over.t -= dt) <= 0) p.over = null;
  if (p.regen) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
  // flight: smooth roll-in, faster on the straight, slower in hard turns
  let wantAv = 0;
  if (steer && (steer.x || steer.y)) { p.moved = true; wantAv = U.clamp(U.turn(p.ang, Math.atan2(steer.y, steer.x)) * 7, -p.turn, p.turn) * (p.dash > 0 ? 1.6 : 1); }
  p.av += (wantAv - p.av) * (1 - Math.exp(-16 * dt));
  p.ang += p.av * dt;
  p.spd += (p.speed * (p.dash > 0 ? DASH.speed : 1.1 - 0.2 * Math.abs(p.av) / p.turn) - p.spd) * (1 - Math.exp(-(p.spd > p.speed * 1.2 ? 5 : 3) * dt));
  p.vx = Math.cos(p.ang) * p.spd; p.vy = Math.sin(p.ang) * p.spd;
  p.x += p.vx * dt; p.y += p.vy * dt;

  G.beams.length = 0; p.burnOn = false;
  director(dt);
  for (const id in p.weapons) W[id](dt, p.weapons[id]);
  for (let i = 0, n = G.jets.length; i < n && G.mode === 'play'; i++) if (!G.jets[i].dead) updateJet(G.jets[i], dt);
  for (let i = 0, n = ms.length; i < n && G.mode === 'play'; i++) if (!ms[i].dead) updateMissile(ms[i], dt);
  // missiles that cross paths destroy each other: the reward for weaving
  for (let i = 0; i < ms.length; i++) {
    const a = ms[i]; if (a.dead || a.age < 0.8) continue;
    for (let j = i + 1; j < ms.length; j++) { const b = ms[j]; if (!b.dead && !(a.pack && b.pack) && b.age >= 0.8 && d2(a, b) < 0.9) { killMissile(a, 'clash'); killMissile(b, 'clash'); ev('clash', { x: a.x, y: a.y }); break; } }
  }
  for (const b of G.pb) {
    b.x += b.vx * dt; b.y += b.vy * dt; if ((b.life -= dt) <= 0) { b.dead = true; continue; }
    const land = (t) => {
      if (b.hit === t) return;
      hurtAny(t, b.dmg); ev('spark', { x: b.x, y: b.y, ang: b.ang });
      if (b.boom) blast(b.x, b.y, b.boom, b.dmg * 0.6, 'pop');
      if (b.pierce > 0) { b.pierce--; b.hit = t; } else b.dead = true;
    };
    for (const e of G.jets) if (!b.dead && !e.dead && d2(b, e) < (e.r + 0.5) ** 2) land(e);
    for (const m of ms) if (!b.dead && !m.dead && d2(b, m) < (m.d.r + 0.55) ** 2) land(m);
  }
  for (const b of G.eb) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if ((b.life -= dt) <= 0) b.dead = true;
    else if (d2(b, p) < (p.r * 0.7) ** 2) { b.dead = true; damagePlayer(b.dmg, b.x, b.y); }
  }
  for (const r of G.rockets) {
    r.age += dt; r.life -= dt;
    if (!r.tgt || r.tgt.dead) r.tgt = (r.hj && nearestJet(r.x, r.y, 70 * G.s)) || nearestThreat(r.x, r.y, 30 * G.s);
    if (r.tgt) r.ang += U.clamp(U.turn(r.ang, Math.atan2(r.tgt.y - r.y, r.tgt.x - r.x)), -(r.own ? 8 : 5.5) * dt, (r.own ? 8 : 5.5) * dt);
    fly(r, p.base * ((r.hj || r.own ? 1.6 : 1.2) + Math.min(1.1, r.age * 1.6)), dt);
    if (r.life <= 0 || (r.tgt && d2(r, r.tgt) < ((r.tgt.r || 0.6) + 0.7) ** 2)) { r.dead = true; blast(r.x, r.y, r.blast, r.dmg); }
  }
  for (const f of G.flares) {
    const k = Math.exp(-1.5 * dt);
    f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= k; f.vy *= k; if (f.life <= 0) f.dead = true;
    if (f.hot && !f.dead) for (const e of G.jets) if (!e.dead && d2(e, f) < (e.r + 1) ** 2) { f.dead = true; blast(f.x, f.y, 3 * G.s, f.hot); break; }
  }
  for (const m of G.mines) {
    const k = Math.exp(-2 * dt);
    m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.vx *= k; m.vy *= k;
    if (m.t > 0.25 && (m.t > m.life || nearestThreat(m.x, m.y, m.r * 0.62))) { m.dead = true; nuke(m.x, m.y, m.r, m.dmg, m.kids); }
  }
  for (const q of G.pops) if ((q.t -= dt) <= 0 && !q.dead) { q.dead = true; blast(q.x, q.y, q.r, q.dmg); }
  for (const f of G.fires) {
    f.t += dt; if (f.t > f.life) { f.dead = true; continue; }
    for (const e of G.jets) if (!e.dead && d2(e, f) < (f.r + e.r) ** 2) hurtJet(e, f.dps * dt);
    for (const m of ms) if (!m.dead && d2(m, f) < f.r * f.r) hurtMissile(m, f.dps * dt);
  }
  for (const m of G.marks) {
    m.t += dt; if (m.dead || m.t < m.delay) continue;
    m.dead = true; ev('boom', { x: m.x, y: m.y, r: m.r * 0.6, flak: true });
    if (d2(m, p) < (m.r + p.r * 0.4) ** 2) damagePlayer(m.dmg * edm(), m.x, m.y);
  }
  const far2 = (G.viewH * 2.2) ** 2;
  for (const c of G.cores) {
    c.t += dt; const q = d2(c, p);
    if (q < p.magnet ** 2) c.pull = true;
    if (c.pull) {
      c.sp = Math.min(p.spd * 3.2, c.sp + p.spd * 5 * dt);
      const d = Math.sqrt(q) || 1, st = Math.min(d, c.sp * dt); c.x += (p.x - c.x) / d * st; c.y += (p.y - c.y) / d * st;
      if (d - st < p.r + 0.9) { c.dead = true; if (c.coin) { G.coins += c.v * p.coin; ev('coin', { x: p.x, y: p.y }); } else { gainXp(c.v); ev('core', { x: p.x, y: p.y, v: c.v }); } }
    } else { const k = Math.exp(-3 * dt); c.x += c.vx * dt; c.y += c.vy * dt; c.vx *= k; c.vy *= k; if (q > far2) c.dead = true; }
  }
  // ring run: each ring pays more than the last, a clean run refills the dash
  for (const r of G.rings) {
    r.t += dt; if (r.t > 16) r.dead = true;
    if (d2(r, p) > (r.r + p.r) ** 2) continue;
    r.dead = true; for (const q of G.rings) { if (q.i < r.i) { q.dead = true; G.miss = true; } } if (r.i === 0) G.miss = false; r.clean = !G.miss && G.ringsHit >= 0;
    G.ringsHit++; addCoins(r.x, r.y, 1 + (r.i >> 1), 1 + tier(), 1, true); addChain(FURY.graze); p.spd = Math.max(p.spd, p.speed * 1.45); ev('ring', { x: r.x, y: r.y, i: r.i }); if (r.i === 7 && ++G.run7 && r.clean) dropCard(r.x + p.vx * 0.5, r.y + p.vy * 0.5); if (r.i === 7) { p.ch = p.chMax; G.slowmo = Math.max(G.slowmo, 0.25); }
  }
  for (const it of G.items) {
    it.t += dt; if (it.t < 0) continue; let q = d2(it, p);
    if (it.kind === 'card') { it.sp = Math.min(p.spd * 2.6, it.sp + p.spd * 1.7 * dt); const d = Math.sqrt(q) || 1, s = Math.min(d, it.t > 0.7 ? it.sp * dt : 0); it.x += (p.x - it.x) / d * s; it.y += (p.y - it.y) / d * s; q = (d - s) ** 2; } else if (q > far2 * 1.5) it.dead = true;
    if (q > (p.r + 2) ** 2) continue;
    it.dead = true; ev('item', { x: it.x, y: it.y, kind: it.kind, id: it.id });
    if (it.kind === 'card') G.got.push(it.id); else if (it.kind === 'heart') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3);
    else if (it.kind === 'magnet') for (const c of G.cores) c.pull = true;
    else pulse(p.x, p.y, 26 * G.s, 40 * p.dm);
  }
  for (const k of ['missiles', 'jets', 'pb', 'eb', 'rockets', 'flares', 'mines', 'cores', 'items', 'marks', 'fires', 'rings', 'pops']) sweep(G[k]);
  if (G.queued > 0 && G.mode === 'play') { G.queued--; openCards(); }
};

// ---------------------------------------------------------------- test pilot: dodges missiles, collects cores, turns on weak jets
export const pilot = () => {
  const p = G.p; let x = Math.cos(p.ang) * 0.5, y = Math.sin(p.ang) * 0.5, danger = 0;
  for (const m of G.missiles) {
    if (m.lure) continue;
    const d = Math.hypot(p.x - m.x, p.y - m.y); if (d > 15 * G.s) continue;
    // break across its nose when it is close, which is what makes it overshoot
    const s = U.turn(m.ang, p.ang) >= 0 ? 1 : -1, a = m.ang + s * (d < 8 * G.s ? 1.75 : 1.2), w = (1 - d / (15 * G.s)) * 4;
    x += Math.cos(a) * w; y += Math.sin(a) * w; danger += w;
  }
  if (pilot.dash !== false) { const n = G.missiles.filter((m) => d2(m, p) < (DASH.reach * 0.8 * G.s) ** 2).length; if (n >= 2 || (n && d2(G.missiles.reduce((a, b) => (d2(a, p) < d2(b, p) ? a : b)), p) < 20)) dash(); }
  for (const m of G.marks) { const dx = p.x + p.vx * 0.4 - m.x, dy = p.y + p.vy * 0.4 - m.y, d = Math.hypot(dx, dy) || 1; if (d < m.r * 1.6) { x += dx / d * 4; y += dy / d * 4; danger += 2; } }
  for (const e of G.jets) { const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1; if (d < e.r + 5) { x += dx / d * 3; y += dy / d * 3; danger++; } }
  if (danger < 2.2) {
    let b = null, bs = 1e9;
    for (const it of G.items) { const q = d2(it, p) * 0.2; if (q < bs) { bs = q; b = it; } }
    for (const c of G.cores) { const a = Math.abs(U.turn(p.ang, Math.atan2(c.y - p.y, c.x - p.x))), q = d2(c, p) * (1 + a); if (q < bs) { bs = q; b = c; } }
    if (G.rings.length && !G.boss) { const r = G.rings[0]; b = r; }
    const e = G.boss || G.jets.find((q) => q.type === 'gold' || q.type === 'cargo') || nearestJet(p.x, p.y, 30 * G.s);
    if (G.boss) {
      // strafing passes: run in, break off before ramming, come round again
      const q = Math.sqrt(d2(G.boss, p)), R = G.boss.r;
      if (q < R + 8 * G.s) G.away = true; else if (q > R + 20 * G.s) G.away = false;
      if (!G.away) b = G.boss;
    } else if (e && p.hp > p.maxHp * 0.4 && (!b || Math.random() < 0.6)) b = e;
    if (b) { const a = Math.atan2(b.y - p.y, b.x - p.x); x += Math.cos(a) * 1.6; y += Math.sin(a) * 1.6; }
  }
  return { x, y };
};
