// Sound engine. Everything you hear is a recording from the audio/ folder (all CC0, sources in audio/CREDITS.txt): nothing is synthesised here.
// play(kind, event) fires one-shots; tick() drives the living layers: engines, wind, missiles on your tail, lock tone, guns, beams, rain and music.
import { G, tier } from './sim.js';
import { U } from './data.js';

const DIR = 'audio/', LEAD = 0.1; // looped files are wrapped on both sides, so any stretch of the right length loops cleanly
let ctx = null, B = null, man = null, loops = null, voices = 0, musCur = null, want = '', gate = 0, gateOn = false, gunT = 0, hb = 0, flyT = 0, coreN = 0, coreT = 0, coinN = 0, coinT = 0, lowHp = false, was = null;
const buf = {}, peak = {}, sets = {}, last = {}, lastVar = {}, pending = {};
export const A = { muted: false, count: {}, get ready() { return !!man && Object.keys(man).filter((k) => !k.startsWith('mus')).every((k) => buf[k]); }, get ctx() { return ctx; }, get buses() { return B; }, get loops() { return loops; }, get voices() { return voices; }, get track() { return musCur && musCur.name; } };

// ---------------------------------------------------------------- loading: decoded ahead of the first click
let dec = null;
const load = (name) => pending[name] || (pending[name] = (async () => {
  const r = await fetch(`${DIR}${name}.mp3`); if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const b = await dec.decodeAudioData(await r.arrayBuffer()); buf[name] = b;
  if (/^fly/.test(name)) { const d = b.getChannelData(0), h = 2048; let m = 0; for (let i = 0; i + h < d.length; i += h) { let s = 0; for (let j = i; j < i + h; j += 8) s += d[j] * d[j]; if (s > m) { m = s; peak[name] = i / b.sampleRate; } } }
  else if (!man[name].loop) { const d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.012) i++; peak[name] = Math.max(0, i / b.sampleRate - 0.002); } // skip encoder padding so hits land on time
})().catch((e) => { delete pending[name]; console.warn('Sound not loaded', String(e.message || e)); }));
const boot = async () => {
  try {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return; dec = new OC(2, 1, 44100);
    man = await (await fetch(DIR + 'sounds.json')).json();
    for (const k of Object.keys(man)) { const s = k.replace(/\d$/, ''); if (!man[k].loop) (sets[s] = sets[s] || []).push(k); }
    const q = Object.keys(man).filter((k) => !k.startsWith('mus')); q.splice(8, 0, 'mus_title');
    await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) await load(q.shift()); }));
    startLoops(); load('mus_0');
  } catch (e) { console.warn('Sound is off', e); }
};

// ---------------------------------------------------------------- mixer
const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
const lp = (f, to) => { const q = ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = f; q.Q.value = 0.5; q.connect(to); return q; };
export const unlock = () => {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' });
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.16; lim.connect(ctx.destination);
      B = { lim, out: gain(A.muted ? 0 : 0.85, lim) };
      B.world = lp(20000, B.out); B.duck = gain(1, B.world); // duck: everything that steps back when something huge explodes
      B.sfx = gain(1, B.world); B.eng = gain(0, B.duck); B.ui = gain(1, B.out); B.musLP = lp(20000, B.duck); B.mus = gain(0, B.musLP);
      startLoops();
    }
    if (ctx.state !== 'running') ctx.resume(); // also after a phone call or another app took the sound
  } catch (e) { console.warn('Sound is off', e); }
};
export const setMuted = (m) => { A.muted = m; if (B) B.out.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.02); };
export const suspend = (off) => { if (ctx) off ? ctx.suspend() : ctx.resume(); };
const to = (param, v, tc = 0.08) => param.setTargetAtTime(v, ctx.currentTime, tc);
const duck = (depth, hold) => { const g = B.duck.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.015); g.setTargetAtTime(1, t + hold, 0.35); };

// ---------------------------------------------------------------- one-shots
const pickVar = (set) => { const v = sets[set]; if (!v) return null; let i = (Math.random() * v.length) | 0; if (v.length > 1 && i === lastVar[set]) i = (i + 1) % v.length; lastVar[set] = i; return v[i]; };
// o: g gain, r rate, v random pitch spread, pan, lp muffling, at delay, ui, off start offset, fi fade in, len, pr keeps it when busy
const shot = (set, o = {}) => {
  if (!ctx || ctx.state !== 'running' || A.muted) return null;
  const name = pickVar(set), b = name && buf[name]; if (!b || (voices > 30 && !o.pr) || (o.g ?? 1) < 0.015) return null;
  const t = ctx.currentTime + (o.at || 0), s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = (o.r || 1) * (1 + (Math.random() - 0.5) * 2 * (o.v ?? 0.05));
  let n = o.ui ? B.ui : B.sfx; if (o.lp && o.lp < 15000) n = lp(o.lp, n);
  let p = null; if (ctx.createStereoPanner && (o.pan || o.sweep)) { p = ctx.createStereoPanner(); p.pan.value = U.clamp(o.pan || 0, -1, 1); if (o.sweep) { p.pan.setValueAtTime(-o.sweep, t); p.pan.linearRampToValueAtTime(o.sweep, t + 1.3); } p.connect(n); n = p; }
  if (o.fi) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.g ?? 1, t + o.fi); } else g.gain.value = o.g ?? 1;
  s.connect(g); g.connect(n); voices++; s.onended = () => { voices--; g.disconnect(); if (p) p.disconnect(); };
  s.start(t, o.off ?? (peak[name] || 0)); if (o.len) { g.gain.setTargetAtTime(0, t + o.len, 0.05); s.stop(t + o.len + 0.3); }
  A.count[set] = (A.count[set] || 0) + 1; return s;
};
const ok = (n, gap) => { const t = ctx.currentTime; if (last[n] !== undefined && t - last[n] < gap) return false; last[n] = t; return true; };
// place an event around the player: quieter, duller and further to the side with distance
const at = (e, o = {}) => {
  const p = G.p, R = p.view; if (e.x === undefined) return o;
  const dx = (e.x - p.x) / R, d = Math.hypot(dx, (e.y - p.y) / R), near = U.clamp(1.15 - d, 0.12, 1);
  return { ...o, g: (o.g ?? 1) * near, pan: U.clamp(dx * 1.3, -0.85, 0.85), lp: 1200 + 18000 * near * near };
};
const S = {
  boom: (e) => {
    const r = e.r || 1;
    if (e.boss) { shot('boomX', { g: 1.25, pr: 1, v: 0.02 }); duck(0.12, 1.6); return; }
    if (e.flak) { if (ok('flak', 0.07)) shot('flak', at(e, { g: 0.5, v: 0.12 })); return; }
    if (e.jet && r > 2.6) { if (ok('boomL', 0.09)) { shot('boomL', at(e, { g: r > 4 ? 1.1 : 0.8, r: r > 4 ? 0.8 : 1, v: 0.1, pr: 1 })); duck(r > 4 ? 0.3 : 0.55, r > 4 ? 0.5 : 0.16); } return; }
    if (r < 1.5) { if (ok('boomS', 0.05)) shot('boomS', at(e, { g: 0.42, v: 0.14 })); return; }
    if (ok('boomM', 0.07)) shot('boomM', at(e, { g: 0.6, v: 0.12 }));
  },
  launch: (e) => { if (e.own) { if (ok('rocket', 0.07)) shot('rocket', { g: 0.4, v: 0.1, pan: (Math.random() - 0.5) * 0.5 }); } else if (ok('launch', 0.1)) shot('launch', at(e, { g: 0.55, v: 0.08 })); },
  wgun: () => { if (ok('wgun', 0.09)) shot('gun', { g: 0.16, r: 1.35, v: 0.08, pan: (Math.random() - 0.5) * 0.8 }); },
  pop: (e) => { if (ok('pop', 0.09)) shot('boomS', at(e, { g: 0.3, r: 1.15, v: 0.14 })); },
  nuke: (e) => { if (ok('nuke', 0.12)) { shot('boomL', at(e, { g: 1.05, r: 0.72, v: 0.08, pr: 1 })); shot('boomM', at(e, { g: 0.6, r: 0.8, v: 0.1 })); duck(0.45, 0.25); } },
  bolt: (e) => { if (!e.n && ok('bolt', 0.16)) { shot('zap', { g: 0.85, r: 0.85, v: 0.14, pr: 1, pan: at(e).pan }); shot('split', { g: 0.4, r: 1.2, v: 0.1 }); } },
  over: (e) => { shot('boomL', { g: 0.9, r: 0.85, pr: 1, v: 0.04 }); if (e.fresh) shot('thunder', { g: 0.7, r: 1.1, pr: 1, v: 0.05 }); duck(0.4, 0.3); },
  gun: () => { gunT = 0.13; if (G.p.weapons.gun > 3) { if (ok('gun', 0.11)) shot('gun', { g: 0.2, v: 0.06 }); } else if (ok('gun', 0.05)) shot('gun', { g: 0.4, v: 0.05, pan: (Math.random() - 0.5) * 0.24 }); },
  egun: (e) => { if (ok('egun', 0.075)) shot('egun', at(e, { g: 0.34, v: 0.06 })); },
  spark: (e) => { if (ok('spark', 0.05)) shot(Math.random() < 0.16 ? 'ric' : 'hit', at(e, { g: 0.24, v: 0.12 })); },
  hurt: (e) => { const big = e.d > 7; if (!ok(big ? 'hurtX' : 'hurt', 0.12)) return; shot(big ? 'hurtX' : 'hurt', { g: big ? 1 : 0.62, pan: at(e).pan * 0.6, pr: 1 }); if (big) duck(0.3, 0.25); },
  death: () => { shot('death', { g: 1.2, pr: 1, v: 0 }); shot('stall', { g: 0.5, at: 0.7, pr: 1, v: 0 }); duck(0.1, 1.5); },
  fizzle: (e) => { if (ok('fizzle', 0.12)) shot('fizzle', at(e, { g: 0.4 })); },
  split: (e) => { if (ok('split', 0.1)) shot('split', at(e, { g: 0.75 })); },
  clash: (e) => { if (ok('clash', 0.1)) shot('clash', at(e, { g: 0.95, pr: 1 })); },
  graze: (e) => { if (ok('graze', 0.06)) shot('graze', { g: 0.62, r: 1 + Math.min(12, e.n || 0) * 0.04, pan: U.clamp(at(e).pan * 5, -0.8, 0.8), v: 0.06, pr: 1 }); },
  lock: () => { if (ok('lock', 0.2)) shot('lock', { g: 0.34, v: 0 }); },
  emp: () => { if (ok('emp', 0.2)) { shot('emp', { g: 1, pr: 1, v: 0.04 }); shot('thunder', { g: 0.6, r: 1.2, v: 0.08, pr: 1 }); duck(0.25, 0.5); } },
  flare: () => { if (ok('flare', 0.15)) shot('flare', { g: 0.55, v: 0.08, pan: (Math.random() - 0.5) * 0.6 }); },
  laser: () => { if (ok('laser', 0.2)) { shot('zap', { g: 0.9, r: 0.7, v: 0.05, pr: 1 }); shot('boomM', { g: 0.75, r: 0.7, v: 0.06, pr: 1 }); shot('thunder', { g: 0.4, r: 1.4, v: 0.05 }); duck(0.45, 0.4); } },
  // a run of pickups climbs a scale on a tuned crystal glass
  dash: () => { shot('rocket', { g: 0.95, r: 0.7, v: 0.04, pr: 1 }); shot('launch', { g: 0.75, r: 0.82, pr: 1 }); duck(0.6, 0.12); },
  steal: (e) => { if (ok('steal', 0.07)) shot('split', at(e, { g: 0.5, r: 1.25, v: 0.06, pr: 1 })); },
  ram: (e) => { if (ok('ram', 0.08)) shot('clash', at(e, { g: 0.8, r: 0.85, pr: 1 })); },
  fury: () => { shot('emp', { g: 0.9, r: 0.8, pr: 1 }); shot('start', { g: 1, r: 1.15, pr: 1, v: 0 }); duck(0.2, 0.7); },
  furyend: () => shot('fizzle', { g: 0.7, r: 0.8, pr: 1 }),
  multi: (e) => { if (ok('multi', 0.3)) shot('clash', { g: 0.75, r: 1 + Math.min(0.35, e.n * 0.015), v: 0, pr: 1 }); },
  coin: () => { if (!ok('coin', 0.05)) return; const t = ctx.currentTime; coinN = t - coinT < 0.6 ? Math.min(10, coinN + 1) : 0; coinT = t; shot('core', { g: 0.34, r: 1.5 * 2 ** (coinN / 24), v: 0.01 }); },
  ring: (e) => { shot('core', { g: 0.8, r: 0.75 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12][e.i] / 12), v: 0, pr: 1 }); if (ok('ringw', 0.1)) shot('graze', { g: 0.5, r: 1.1, pr: 1 }); if (e.i === 7) shot('evo', { g: 0.6, r: 1.25, v: 0, pr: 1 }); },
  spill: () => { if (ok('spill', 0.1)) shot('pick', { g: 0.7, r: 1.2, pr: 1 }); },
  event: (e) => { if (ok('event', 1)) e.type === 'storm' ? shot('alarm', { g: 0.6, r: 1.1, pr: 1, v: 0, len: 1.6 }) : shot('item', { g: 0.8, r: 0.9, v: 0, pr: 1 }); },
  mission: () => { if (ok('mission', 0.3)) shot('heal', { g: 0.8, ui: 1, v: 0, pr: 1 }); },
  buy: () => { shot('tier', { g: 0.95, ui: 1, v: 0, pr: 1 }); shot('evo', { g: 0.6, ui: 1, at: 0.15, v: 0, pr: 1 }); },
  up: () => { shot('pick', { g: 0.8, ui: 1, pr: 1 }); shot('level', { g: 0.4, ui: 1, r: 1.2, v: 0, pr: 1 }); },
  deny: () => shot('click', { g: 0.6, ui: 1, r: 0.6, pr: 1 }),
  tick: () => { if (ok('tickc', 0.045)) shot('core', { g: 0.2, ui: 1, r: 1.5, v: 0.03 }); },
  gold: () => { if (ok('gold', 1)) shot('item', { g: 0.75, r: 0.8, v: 0, pr: 1 }); },
  gift: () => { shot('evo', { g: 0.8, r: 1.2, v: 0, pr: 1 }); },
  core: () => { if (!ok('core', 0.045)) return; const t = ctx.currentTime; coreN = t - coreT < 0.55 ? Math.min(14, coreN + 1) : 0; coreT = t; shot('core', { g: 0.26, r: 0.75 * 2 ** ([0, 2, 4, 7, 9][coreN % 5] / 12 + ((coreN / 5) | 0)), v: 0 }); },
  prize: (e) => { shot('evo', { g: 0.75, r: e.full ? 1 : 1.25, v: 0, pr: 1 }); shot('clash', { g: 0.4, r: 1.3, v: 0.03 }); if (e.full) { shot('tier', { g: 0.95, pr: 1, v: 0 }); duck(0.25, 1.2); } },
  item: (e) => { if (e.kind === 'card') return; if (ok('item', 0.1)) shot(e.kind === 'heart' ? 'heal' : 'item', { g: 0.7, v: 0, pr: 1 }); },
  level: () => shot('level', { g: 0.8, ui: 1, v: 0, pr: 1 }),
  slam: (e) => { shot('clash', { g: 0.55, ui: 1, r: 0.72 + e.i * 0.09, v: 0.02, pr: 1 }); shot('boomM', { g: 0.4, ui: 1, r: 0.75, v: 0.04 }); if (e.big) shot('thunder', { g: 0.7, ui: 1, pr: 1 }); },
  pick: (e) => { shot('pick', { g: 0.8, ui: 1, pr: 1 }); if (e.big) { shot('boomL', { g: 0.9, ui: 1, r: 0.9, pr: 1 }); shot('clash', { g: 0.7, ui: 1, r: 0.8, pr: 1 }); } if (e.evo) shot('thunder', { g: 1, ui: 1, pr: 1 }); },
  hover: () => { if (ok('hover', 0.05)) shot('hover', { g: 0.45, ui: 1 }); },
  click: () => shot('click', { g: 0.6, ui: 1, pr: 1 }),
  reroll: () => shot('reroll', { g: 0.75, ui: 1, pr: 1 }),
  evo: () => { if (ok('evo', 0.5)) { shot('evo', { g: 1, pr: 1, v: 0 }); duck(0.3, 1.6); } },
  tier: () => { if (ok('tier', 1)) { shot('tier', { g: 1.15, pr: 1, v: 0 }); duck(0.15, 2.6); } },
  start: () => { if (ok('start', 0.5)) shot('start', { g: 1, pr: 1, v: 0 }); },
  alarm: () => { if (ok('alarm', 1)) { shot('alarm', { g: 0.9, pr: 1, v: 0 }); duck(0.35, 2.8); } },
  wave: () => { if (ok('wave', 1)) shot('wave', { g: 0.6, pr: 1, v: 0 }); },
  gameover: () => shot('over', { g: 0.95, ui: 1, pr: 1, v: 0 }),
  thunder: () => { if (ok('thunder', 1)) shot('thunder', { g: 0.75, at: 0.1 + Math.random() * 0.6, v: 0.08, pan: (Math.random() - 0.5) * 1.2, pr: 1 }); },
};
export const play = (k, e = {}) => { if (!ctx || ctx.state !== 'running' || A.muted || !S[k]) return; try { S[k](e); } catch (err) { console.warn('Sound', k, err); } };

// ---------------------------------------------------------------- loops that run all the time, faded by tick()
const LOOP = { prop: 'eng_prop', rev: 'eng_rev', jet: 'eng_jet', strike: 'eng_strike', ab: 'eng_ab', hyper: 'eng_hyper', wind: 'wind', rain: 'rain', bomber: 'bomber', bossjet: 'eng_ab', chase: 'fire', burn: 'fire', beam: 'beam', bossbeam: 'beam', arc: 'arc', gat: 'gatling', tone: 'tone' };
const OWN = { bomber: 1, bossjet: 1, chase: 1, beam: 1, bossbeam: 1, arc: 1, gat: 1, tone: 1, burn: 1 }; // not part of your own engine
const startLoops = () => {
  if (!ctx || loops || !A.ready) return; loops = {};
  for (const [k, f] of Object.entries(LOOP)) {
    const s = ctx.createBufferSource(), g = gain(0, OWN[k] ? B.duck : B.eng); s.buffer = buf[f]; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + man[f].loop;
    let p = null; if (ctx.createStereoPanner) { p = ctx.createStereoPanner(); s.connect(p); p.connect(g); } else s.connect(g);
    s.start(0, LEAD + Math.random() * man[f].loop * 0.9); loops[k] = { s, g, p };
  }
};
const lay = (k, g, r, pan) => { const l = loops[k]; to(l.g.gain, g); if (r) to(l.s.playbackRate, r); if (pan !== undefined && l.p) to(l.p.pan, U.clamp(pan, -0.9, 0.9)); };
// your aircraft, frame by frame: which engines run and how loud
const ENG = [{ prop: 0.5, rev: 0.1 }, { jet: 0.26, strike: 0.26 }, { jet: 0.1, strike: 0.36, ab: 0.28 }, { jet: 0.1, hyper: 0.46, ab: 0.34 }], LAYERS = ['prop', 'rev', 'jet', 'strike', 'ab', 'hyper'];

// ---------------------------------------------------------------- music: one track per stage, one for bosses, crossfaded
const music = (name) => {
  if (want !== name) { want = name; load(name); }
  if (!buf[name] || (musCur && musCur.name === name)) return;
  const t = ctx.currentTime, fi = musCur ? 1.2 : 0.5; if (musCur) { const o = musCur; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, 0.45); o.s.stop(t + 3); }
  const s = ctx.createBufferSource(), g = gain(0, B.mus); s.buffer = buf[name]; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + man[name].loop; s.connect(g); g.gain.setTargetAtTime(1, t, fi / 3); s.start(t, LEAD);
  for (const k of Object.keys(buf)) if (k.startsWith('mus_') && k !== name && k !== 'mus_boss') { delete buf[k]; delete pending[k]; } // decoded music is large: keep only what can play next
  musCur = { name, s, g }; if (name !== 'mus_title') load('mus_boss');
};

// ---------------------------------------------------------------- every frame
// nearest missile on your tail: where it is and how fast it closes
const chaser = () => { let m = null, b = 1e9; for (const q of G.missiles) { if (q.dead) continue; const d = Math.hypot(q.x - G.p.x, q.y - G.p.y); if (d < b) { b = d; m = q; } } return m && { m, d: b }; };
const flybys = (rdt, R) => {
  const p = G.p; flyT -= rdt; const pvx = was ? p.x - was.x : 0, pvy = was ? p.y - was.y : 0; was = { x: p.x, y: p.y };
  for (const e of G.jets) {
    const ox = e.sx0, oy = e.sy0; e.sx0 = e.x; e.sy0 = e.y; if (ox === undefined || e.dead || flyT > 0 || rdt <= 0) continue;
    const rx = e.x - p.x, ry = e.y - p.y, vx = (e.x - ox - pvx) / rdt, vy = (e.y - oy - pvy) / rdt, vv = vx * vx + vy * vy; if (vv < 100) continue;
    const t = -(rx * vx + ry * vy) / vv; if (t < 0.02 || t > 0.4) continue;
    const miss = Math.hypot(rx + vx * t, ry + vy * t) / R; if (miss > 0.3 || (e.fb && ctx.currentTime - e.fb < 5)) continue;
    e.fb = ctx.currentTime; flyT = e.type === 'drone' ? 0.5 : 1.5; const side = Math.sign(vx) || 1;
    if (e.type === 'drone') { shot('graze', { g: 0.4, r: 0.8, sweep: side * 0.8 }); continue; }
    const v = sets.fly; if (!v) continue; const i = (Math.random() * v.length) | 0, n = v[i], keep = sets.fly; sets.fly = [n]; shot('fly', { g: 0.62 * (1 - miss * 1.6), r: e.r > 3 ? 0.75 : 1.12, v: 0.06, off: Math.max(0, (peak[n] || 0) - 0.4), fi: 0.22, len: 2.4, sweep: side * 0.9 }); sets.fly = keep;
  }
};
// on: live play. frame: your aircraft. spd, turn, threat, heat: 0..1-ish. music: level wanted.
export const tick = (rdt, o) => {
  if (!ctx || ctx.state !== 'running') return;
  try {
    const p = G.p, title = G.mode === 'title', T = tier(), dead = G.mode === 'dead', slow = o.slow ? 0.72 : 1;
    if (man) music(title ? 'mus_title' : o.boss ? 'mus_boss' : 'mus_' + T);
    to(B.mus.gain, o.music, 0.3); to(B.musLP.frequency, dead ? 420 : o.on || title ? 20000 : 900, 0.12); to(B.world.frequency, o.slow ? 2600 : 20000, o.slow ? 0.05 : 0.2);
    if (musCur) to(musCur.s.playbackRate, dead ? 0.94 : 1, 0.5);
    if (!loops) return;
    const on = o.on ? 1 : 0, R = p.view, mix = ENG[o.frame], strain = o.turn, th = 0.84 + 0.2 * o.spd; to(B.eng.gain, on ? 0.88 : title ? 0.3 : 0, on ? 0.15 : 0.25);
    for (const k of LAYERS) lay(k, (mix[k] || 0) * (k === 'ab' && !mix.ab ? 0 : 1) * (k === 'rev' ? 0.3 + strain * 1.6 : k === 'ab' ? 0.8 + strain * 0.5 : 1), (th + strain * (o.frame ? 0.09 : 0.14)) * slow, -(p.av || 0) * 0.06);
    if (p.dash > 0 || G.fury > 0) lay('ab', 0.75, (G.fury > 0 ? 1.25 : 1.4) * slow);
    lay('wind', 0.1 + strain * 0.34 + o.frame * 0.03, (0.85 + strain * 0.4 + o.frame * 0.06) * slow); lay('rain', T === 1 ? 0.55 : 0);
    // the missile behind you: a real rocket motor, panned and bent by how fast it closes
    const c = on && chaser(); let near = 0, rate = 1, pan = 0;
    if (c) { near = U.clamp(1 - c.d / (R * 0.62), 0, 1); pan = (c.m.x - p.x) / R * 2.2; const close = c.m.sd0 !== undefined && rdt > 0 ? (c.m.sd0 - c.d) / rdt : 0; c.m.sd0 = c.d; rate = U.clamp(1.15 + close / 110, 0.75, 1.6); }
    lay('chase', near ** 1.5 * 0.85, rate * slow, pan);
    // cockpit lock tone: pulses, faster and higher, then solid
    const th1 = on ? o.threat : 0; gate -= rdt; if (gate <= 0) { gateOn = th1 > 0.04 && (!gateOn || th1 > 0.86); gate = gateOn ? 0.05 : U.lerp(0.5, 0.035, th1); } loops.tone.g.gain.setTargetAtTime(gateOn ? 0.05 + th1 * 0.1 : 0, ctx.currentTime, 0.006); if (th1) to(loops.tone.s.playbackRate, 0.62 + th1 * 0.24, 0.03);
    gunT -= rdt; lay('gat', on && gunT > 0 && p.weapons.gun > 3 ? 0.42 : 0, 1); lay('burn', on && p.burnOn ? 0.75 : 0, 0.72);
    let own = 0, hot = 0, warn = 0; if (on) for (const b of G.beams) b.own ? own = 1 : b.warn ? warn = 1 : hot = 1;
    lay('beam', own * 0.8, 0.85); lay('bossbeam', hot * 0.7, 0.62); lay('arc', warn * 0.5 + hot * 0.3, warn ? 1.3 : 0.9);
    const b = on && G.boss, bd = b ? U.clamp(1.25 - Math.hypot(b.x - p.x, b.y - p.y) / R, 0.15, 1) : 0, bp = b ? (b.x - p.x) / R : 0, wr = b && b.type === 'wraith';
    lay('bomber', b && !wr ? bd * 0.7 : 0, b && b.type === 'carrier' ? 0.72 : 0.95, bp); lay('bossjet', wr ? bd * 0.6 : 0, 1.3, bp);
    if (on) flybys(rdt, R); else was = null;
    // close to dying: your own heartbeat
    lowHp = on && p.hp > 0 && p.hp < p.maxHp * 0.3; if (lowHp && (hb -= rdt) <= 0) { hb = 0.5 + p.hp / p.maxHp * 1.4; shot('heart', { g: 0.95, v: 0.01, pr: 1 }); }
  } catch (e) { if (!tick.err) { tick.err = true; console.warn('Sound mix', e); } }
};
boot();
