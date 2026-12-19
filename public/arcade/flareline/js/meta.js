// Everything that stays between flights: money, hangar, workshop, missions, daily gift. Saved in the browser.
import { PLANES, planeById, UPS, upCost, MISSIONS, DAILY } from './planes.js';

const KEY = 'flareline:save', KINDS = Object.keys(MISSIONS);
export const S = { coins: 0, own: ['cub'], plane: 'cub', ups: {}, mis: {}, act: ['kills', 'stolen', 'rings'], day: '', streak: 0, best: null, muted: false, runs: 0 };
export const load = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') for (const k in S) if (s[k] !== undefined && s[k] !== null) S[k] = s[k];
    if (!S.best) S.best = JSON.parse(localStorage.getItem('flareline:best'));
  } catch (_) { /* a damaged or blocked save starts fresh */ }
  S.coins = Math.max(0, +S.coins || 0); S.own = Array.isArray(S.own) ? S.own.filter((id) => PLANES.some((p) => p.id === id)) : []; if (!S.own.includes('cub')) S.own.unshift('cub'); if (!S.own.includes(S.plane)) S.plane = 'cub';
  S.act = (Array.isArray(S.act) ? S.act : []).filter((k) => MISSIONS[k] && !missionDone(k)); fill();
};
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { /* storage unavailable */ } };

// ---- hangar and workshop
export const owns = (id) => S.own.includes(id);
export const buy = (id) => { const p = planeById(id); if (owns(id) || S.coins < p.price) return false; S.coins -= p.price; S.own.push(id); S.plane = id; save(); return true; };
export const select = (id) => { if (owns(id)) { S.plane = id; save(); } };
export const upLevel = (k) => S.ups[k] || 0;
export const buyUp = (k) => { const l = upLevel(k), c = upCost(k, l); if (l >= UPS[k].max || S.coins < c) return false; S.coins -= c; S.ups[k] = l + 1; save(); return true; };
export const canUp = () => Object.keys(UPS).some((k) => upLevel(k) < UPS[k].max && S.coins >= upCost(k, upLevel(k)));
export const nextPlane = () => PLANES.find((p) => !owns(p.id));

// ---- missions: three at a time; finishing one pays at once and brings the next kind
const st = (k) => S.mis[k] || (S.mis[k] = { l: 0, n: 0 });
const missionDone = (k) => st(k).l >= MISSIONS[k].goal.length;
function fill() { for (const k of KINDS) if (S.act.length < 3 && !S.act.includes(k) && !missionDone(k)) S.act.push(k); }
const runVal = (G, k) => ({ kills: G.kills, stolen: G.stolen, time: Math.floor(G.t), grazes: G.grazes, bosses: G.bosses, chain: G.bestChain, furies: G.furies, gold: G.golds, rings: G.ringsHit }[k] || 0);
let base = {};
export const startRun = () => { base = {}; };
const value = (k, G) => { const m = MISSIONS[k], s = st(k), v = G ? runVal(G, k) : 0; return m.best ? v : s.n + v - (base[k] || 0); };
export const missions = (G) => S.act.map((k) => { const m = MISSIONS[k], s = st(k), goal = m.goal[s.l], v = Math.min(goal, Math.max(0, value(k, G))); return { k, icon: m.icon, text: m.text, goal, v, pay: m.pay[s.l] }; });
// returns the missions finished since the last call
export const check = (G) => {
  const out = [];
  for (const q of missions(G)) if (q.v >= q.goal) {
    const s = st(q.k); S.coins += q.pay; s.l++; s.n = 0; base[q.k] = runVal(G, q.k); S.act.splice(S.act.indexOf(q.k), 1);
    const from = KINDS.indexOf(q.k); for (let i = 1; i <= KINDS.length; i++) { const k = KINDS[(from + i) % KINDS.length]; if (!S.act.includes(k) && !missionDone(k)) { S.act.push(k); base[k] = MISSIONS[k].best ? 0 : runVal(G, k); break; } }
    out.push(q); save();
  }
  return out;
};
// money and counters of a flight, paid exactly once. Returns what was earned.
export const bank = (G) => {
  if (G.banked || G.t < 1) return null; G.banked = true;
  const flight = Math.round(G.t / 4 * (1 + G.plane.cls * 0.9)), got = Math.floor(G.coins) + flight; S.coins += got; S.runs++;
  for (const k of S.act) if (!MISSIONS[k].best) { st(k).n += runVal(G, k) - (base[k] || 0); base[k] = runVal(G, k); }
  const prev = S.best, nb = !prev || G.t > prev.t; if (nb) S.best = { t: G.t, k: G.kills };
  save(); return { got, nb, prev };
};

// ---- daily gift: a longer streak pays more, missing a day starts over
const dayNo = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5);
export const gift = () => { const t = dayNo(), last = +S.day || 0, ready = t !== last, streak = t - last === 1 || t === last ? S.streak : 0; return { ready, day: ready ? streak % DAILY.length : (S.streak - 1 + DAILY.length) % DAILY.length, pay: DAILY[streak % DAILY.length] }; };
export const claim = () => { const g = gift(); if (!g.ready) return 0; const t = dayNo(); S.streak = t - (+S.day || 0) === 1 ? S.streak + 1 : 1; S.day = t; S.coins += g.pay; save(); return g.pay; };
