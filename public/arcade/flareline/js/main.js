// Input, menus, the frame loop, resume after a page update, and a small debug API for automated playtests.
import { G, newRun, update, pickCard, reroll, recalc, pilot, spawnBoss, dash } from './sim.js';
import { U, WEAPONS, PASSIVES, TRADES, MAX_PASSIVE, FRAMES, TIERS, xpNeed } from './data.js';
import * as IC from './icons.js';
import * as SND from './audio.js';
import * as VW from './view.js';
import * as HUD from './hud.js';

const $ = (id) => document.getElementById(id), KEY = 'flareline:best', V = VW.V;
const show = (id, on) => $(id).classList.toggle('hide', !on);
const esc = (s) => String(s).replace(/[&<>"]/g, (q) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[q]));
let paused = false, cardsAt = 0, deadT = 0, thumbs = {}, auto = false;

// ---------------------------------------------------------------- input
const I = { keys: {}, mouse: null, touch: null }, aim = {};
const steer = () => {
  if (auto) return pilot();
  const x = (I.keys.ArrowRight || I.keys.KeyD ? 1 : 0) - (I.keys.ArrowLeft || I.keys.KeyA ? 1 : 0), y = (I.keys.ArrowDown || I.keys.KeyS ? 1 : 0) - (I.keys.ArrowUp || I.keys.KeyW ? 1 : 0);
  if (x || y) return { x, y };
  if (I.touch) { const dx = I.touch.x - I.touch.sx, dy = I.touch.y - I.touch.sy; return Math.hypot(dx, dy) > 9 ? { x: dx, y: dy } : null; }
  if (I.mouse) { VW.pick(I.mouse.x, I.mouse.y, aim); const dx = aim.x - G.p.x, dy = aim.y - G.p.y; return Math.hypot(dx, dy) > 2.2 ? { x: dx, y: dy } : null; }
  return null;
};
// dash: click, Space, Shift, a quick tap, a second finger, or the on-screen button
let tapT = 0, tapX = 0, tapY = 0;
const boost = () => { if (G.mode === 'play' && !paused && !V.cinematic) dash(); };
const initInput = () => {
  const st = $('stage');
  st.addEventListener('pointerdown', (e) => { SND.unlock(); if (e.pointerType === 'mouse') { I.mouse = { kind: 'mouse', x: e.clientX, y: e.clientY }; boost(); } else if (I.touch) boost(); else { tapT = performance.now(); tapX = e.clientX; tapY = e.clientY; I.mouse = null; I.touch = { kind: 'touch', id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY }; try { st.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } } });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { I.mouse = { kind: 'mouse', x: e.clientX, y: e.clientY }; return; }
    const t = I.touch; if (!t || e.pointerId !== t.id) return; t.x = e.clientX; t.y = e.clientY;
    const dx = t.x - t.sx, dy = t.y - t.sy, l = Math.hypot(dx, dy); if (l > 48) { t.sx += dx / l * (l - 48); t.sy += dy / l * (l - 48); }
  });
  const end = (e) => { if (!I.touch || e.pointerId !== I.touch.id) return; I.touch = null; if (e.type === 'pointerup' && performance.now() - tapT < 230 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 16) boost(); };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  $('dash').addEventListener('pointerdown', (e) => { e.stopPropagation(); SND.unlock(); boost(); });
  st.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('blur', () => { I.keys = {}; });
  addEventListener('keydown', (e) => { I.keys[e.code] = true; if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); if (!e.repeat) onKey(e); });
  addEventListener('keyup', (e) => { I.keys[e.code] = false; });
};

// ---------------------------------------------------------------- cards: a big picture, a badge for the kind of pick, and level pips
const pips = (n, max, next) => '<span class="pips">' + Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : i === n && next ? 'nx' : ''}"></i>`).join('') + '</span>';
const cardHTML = (o, i) => {
  const p = G.p; let art = IC.svg(o.id), badge, cls = o.kind, pip = '', tip;
  if (o.kind === 'new') { badge = 'plus'; pip = pips(0, 4, true); tip = `${WEAPONS[o.id].name}: ${WEAPONS[o.id].tip}`; }
  else if (o.kind === 'up') { badge = 'up'; pip = pips(p.weapons[o.id] + 1, 4, true); tip = `${WEAPONS[o.id].name}: ${WEAPONS[o.id].tip}`; }
  else if (o.kind === 'evo') { badge = 'star'; pip = pips(4, 4); tip = `${WEAPONS[o.id].evo}: ${WEAPONS[o.id].tip}`; }
  else if (o.kind === 'pas') { const l = p.passives[o.id] || 0; badge = l ? 'up' : 'plus'; pip = pips(l, MAX_PASSIVE, true); tip = `${PASSIVES[o.id].name}: ${PASSIVES[o.id].tip}`; }
  else if (o.kind === 'trade') { const t = TRADES[o.id]; badge = 'swap'; tip = `${t.name}: ${t.tip}`; art = `<span class="tr"><span class="g">${IC.svg(t.gain)}${IC.svg('up', 'ic s')}</span><span class="b">${IC.svg(t.cost)}${IC.svg('down', 'ic s')}</span></span>`; }
  else { badge = 'plus'; tip = 'Repair 30%'; }
  return `<button class="card ${cls}" data-i="${i}" title="${esc(tip)}" aria-label="${esc(tip)}"><span class="badge">${IC.svg(badge)}</span><span class="art">${art}</span>${pip}<kbd>${i + 1}</kbd></button>`;
};
const renderCards = () => {
  $('cardsLv').textContent = G.p.level - G.queued; $('cardRow').innerHTML = G.offer.map(cardHTML).join('');
  $('reroll').innerHTML = IC.svg('reload') + '<span class="dots">' + '<i></i>'.repeat(G.rerolls) + '</span>'; show('reroll', G.rerolls > 0); cardsAt = performance.now();
};
const again = () => { if (reroll()) { renderCards(); SND.play('reroll'); } };
const choose = (i) => {
  if (G.mode !== 'cards' || performance.now() - cardsAt < 320) return; // guard against clicks carried over from flying
  if (pickCard(i)) { show('cards', false); shown = false; SND.play('pick'); }
};
let shown = false;

// ---------------------------------------------------------------- run flow
const time = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const best = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (_) { return null; } };
const bestHTML = (b) => (b ? `${IC.svg('crown')}<b>${time(b.t)}</b>${IC.svg('skull')}<b>${b.k}</b>` : '');
const begin = () => {
  SND.unlock(); newRun(); VW.reset(); V.showFrame = undefined; pendingCine = null; paused = false; shown = false; deadT = 0; taught = 0; V.teach = false; V.kick = 0;
  for (const id of ['title', 'cards', 'pause', 'death']) show(id, false); show('tr', true);
  VW.playCine('start', 1.9); V.flash = 0.8; SND.play('start');
};
const pause = (on) => {
  if (on && !paused && (G.mode === 'play')) {
    paused = true; const p = G.p;
    $('build').innerHTML = Object.keys(p.weapons).map((k) => `<li class="${p.weapons[k] > 3 ? 'evo' : ''}" title="${esc(p.weapons[k] > 3 ? WEAPONS[k].evo : WEAPONS[k].name)}">${IC.svg(k)}${pips(Math.min(4, p.weapons[k] + 1), 4)}</li>`).join('') + Object.keys(p.passives).map((k) => `<li class="m" title="${esc(PASSIVES[k].name)}">${IC.svg(k)}${pips(p.passives[k], MAX_PASSIVE)}</li>`).join('');
    show('pause', true); SND.play('click');
  } else if (!on && paused) { paused = false; show('pause', false); last = 0; SND.play('click'); }
};
const gameOver = () => {
  const p = G.p, prev = best(), nb = !prev || G.t > prev.t; $('deadJet').src = thumbs[FRAMES[p.frame].id].url; $('dTime').textContent = time(G.t);
  $('stats').innerHTML = [['skull', G.kills], ['dodge', G.grazes], ['aam', G.stolen], ['chevrons', p.level], ['star', G.bestChain], ['crown', G.bosses]].map(([i, v]) => `<div>${IC.svg(i)}<b>${v}</b></div>`).join('');
  if (nb) try { localStorage.setItem(KEY, JSON.stringify({ t: G.t, k: G.kills })); } catch (_) { /* storage unavailable */ }
  $('bestLine').innerHTML = nb ? (prev ? `<span class="newbest">${IC.svg('crown')}${IC.svg('up')}</span>` : '') : bestHTML(prev);
  show('tr', false); show('death', true); SND.play('over');
};
const mute = (m) => { SND.setMuted(m); $('mute').innerHTML = IC.svg(m ? 'mute' : 'sound'); $('mute').setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); };
function onKey(e) {
  if (G.mode === 'cards') { const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code]; if (n !== undefined) choose(n); if (e.code === 'KeyR') again(); return; }
  if (e.code === 'Space' || e.code.startsWith('Shift')) boost();
  if (e.code === 'KeyP' || e.code === 'Escape') pause(!paused);
  if (e.code === 'KeyM') mute(!SND.A.muted);
  if ((e.code === 'Enter' || e.code === 'Space') && (G.mode === 'title' || !$('death').classList.contains('hide'))) begin();
}

// ---------------------------------------------------------------- title: a strike jet with three missiles on its tail
const titleScene = () => {
  newRun(); G.mode = 'title'; G.p.weapons = {}; V.showFrame = 2; VW.reset();
  G.missiles = [0, 1, 2].map((i) => ({ id: 9e6 + i, kind: 'sam', x: 0, y: 0, ang: 0, av: 0, life: 99, age: 9, lure: null }));
};
let tt = 0;
const titleStep = (dt) => {
  const p = G.p; tt += dt; const prev = p.ang; p.ang = -Math.PI / 2 + Math.sin(tt * 0.7) * 0.4 + Math.sin(tt * 1.7) * 0.1; p.av = U.lerp(p.av, (p.ang - prev) / Math.max(dt, 1e-3) * 2.2, 0.15); p.spd = 27;
  p.vx = Math.cos(p.ang) * 27; p.vy = Math.sin(p.ang) * 27; p.x += p.vx * dt; p.y += p.vy * dt; p.inv = 0;
  G.missiles.forEach((m, i) => { const back = 9 + i * 4.6 + Math.sin(tt * 1.3 + i) * 1.5, side = (i - 1) * 4.4 + Math.sin(tt * 1.9 + i * 2) * 1.6, c = Math.cos(p.ang), s = Math.sin(p.ang), x = p.x - c * back - s * side, y = p.y - s * back + c * side; m.ang = Math.atan2(p.y + p.vy * 0.4 - y, p.x + p.vx * 0.4 - x); m.x = x; m.y = y; });
};

// ---------------------------------------------------------------- loop
let last = 0, pendingCine = null, taught = 0, chSeen = -1;
const stepGame = (dt, st) => { const n = Math.max(1, Math.ceil(dt / 0.0185)); for (let i = 0; i < n && G.mode === 'play'; i++) update(dt / n, st); };
const drain = () => {
  for (const e of G.ev) {
    if (e.k === 'tier') {
      if (e.frame > 1 && G.popups[0] && G.popups[0].kind === 'frame') { pendingCine = { e, t: 1.5 }; V.showFrame = e.frame - 1; } // let the boss finish exploding first
      else if (G.popups[0] && G.popups[0].kind === 'frame') { VW.onEvent(e); SND.play('tier'); } else SND.play('evo');
      continue;
    }
    VW.onEvent(e); SND.play(e.k, e);
  }
  G.ev.length = 0;
};
const frame = (now) => {
  const raw = Math.max(0, (now - (last || now)) / 1000); last = now; V.steady = raw < 0.2; tick(Math.min(0.1, raw)); requestAnimationFrame(frame);
};
const tick = (rdt) => {
  let dt = Math.min(0.05, rdt);
  if (paused) dt = 0;
  if (G.mode === 'title') titleStep(dt);
  else if (G.mode === 'play' && !paused) {
    if (pendingCine && (pendingCine.t -= rdt) <= 0) { const q = pendingCine; pendingCine = null; V.showFrame = undefined; VW.onEvent(q.e); SND.play('tier'); }
    const cine = V.cine && V.cine.kind === 'frame';
    dt *= cine ? 0.1 + 0.9 * Math.max(0, 1 - (V.mix ?? 1)) ** 3 : G.slowmo > 0 ? 0.32 : 1; if (cine) G.slowmo = 0;
    // the first time missiles are on you, time slows so you can see the way out
    if (V.teach && taught < 3.2) { taught += rdt; dt *= 0.28; }
    stepGame(dt, V.cinematic ? null : steer());
  } else if (G.mode === 'cards') dt = 0;
  else if (G.mode === 'dead' && !paused) { dt *= 0.45; G.shake = Math.max(0, G.shake - rdt); if ((deadT += rdt) > 1.7 && deadT < 90) { deadT = 99; gameOver(); } for (const m of G.missiles) { m.x += Math.cos(m.ang) * 20 * dt; m.y += Math.sin(m.ang) * 20 * dt; } for (const e of G.jets) { e.x += Math.cos(e.ang) * 18 * dt; e.y += Math.sin(e.ang) * 18 * dt; } }
  drain();
  if (G.mode === 'cards' && !shown) { shown = true; renderCards(); show('cards', true); }
  const struck = VW.draw(dt, rdt); if (struck) SND.play('thunder');
  const live = G.mode === 'play' && !paused; HUD.draw(rdt, live ? I.touch || I.mouse : null);
  document.body.classList.toggle('fly', live && !!I.mouse);
  if (V.touch) { const ch = Math.floor(G.p.ch * 20); if (ch !== chSeen) { chSeen = ch; $('dash').style.setProperty('--c', Math.min(1, G.p.ch % 1 || (G.p.ch >= 1 ? 1 : 0))); $('dash').classList.toggle('off', G.p.ch < 1); } show('dash', live); }
  const p = G.p, heat = U.clamp(0.1 + G.t / 420 + (G.boss ? 0.45 : 0) + G.missiles.length * 0.02, 0, 1);
  SND.tick(rdt, { on: live, frame: p.frame, spd: p.spd / p.base, turn: U.clamp(Math.abs(p.av) / p.turn, 0, 1), threat: live ? V.threat || 0 : 0, heat, boss: !!G.boss, slow: live && (G.slowmo > 0 || !!(V.cine && V.cine.kind === 'frame' && V.cinematic)), music: G.mode === 'title' ? 0.8 : live ? 0.6 + heat * 0.22 : G.mode === 'cards' || paused ? 0.4 : 0.3 });
};

// ---------------------------------------------------------------- resume a run after the page is updated
const snapshot = () => { const s = { muted: SND.A.muted }; if (G.mode === 'play' || G.mode === 'cards') { const p = G.p; s.run = { t: G.t, kills: G.kills, dodged: G.dodged, grazes: G.grazes, bosses: G.bosses, won: G.won, rerolls: G.rerolls, queued: G.queued + (G.mode === 'cards' ? 1 : 0), p: { frame: p.frame, level: p.level, xp: p.xp, hp: p.hp / p.maxHp, weapons: p.weapons, passives: p.passives, trade: p.trade } }; } return s; };
const restore = (r) => {
  try {
    newRun(); const { p: q, ...g } = r; Object.assign(G, g); const p = G.p; Object.assign(p, { frame: q.frame, level: q.level, xp: q.xp, xpNext: xpNeed(q.level), weapons: q.weapons, passives: q.passives, trade: q.trade, moved: true }); recalc(); p.hp = p.maxHp * U.clamp(q.hp, 0.1, 1);
    VW.reset(); show('title', false); show('tr', true); pause(true); return true;
  } catch (e) { console.warn('Could not resume the run', e); return false; }
};

// ---------------------------------------------------------------- boot
const start = (data) => {
  newRun(); G.mode = 'title';
  try { VW.init($('game')); } catch (e) { console.error(e); show('nogl', true); show('title', false); return; }
  for (const t of ['prop', 'jet', 'strike', 'hyper', 'fighter', 'striker', 'drone', 'interceptor', 'gold', 'fortress', 'carrier', 'wraith']) thumbs[t] = VW.thumb(t);
  V.touch = matchMedia('(pointer:coarse)').matches; HUD.init($('hud'), thumbs); initInput();
  for (const el of document.querySelectorAll('[data-ic]')) el.insertAdjacentHTML('afterbegin', IC.svg(el.dataset.ic));
  $('evo').innerHTML = FRAMES.map((f, i) => `<img alt="" src="${thumbs[f.id].url}">${i < 3 ? IC.svg('play', 'ic ar') : ''}`).join('');
  for (const [id, f] of [['play', begin], ['again', begin], ['restart', begin], ['resume', () => pause(false)], ['pauseBtn', () => pause(!paused)], ['mute', () => { SND.unlock(); mute(!SND.A.muted); }], ['reroll', again]]) $(id).addEventListener('click', f);
  $('cardRow').addEventListener('click', (e) => { const b = e.target.closest('.card'); if (b) choose(+b.dataset.i); });
  addEventListener('pointerover', (e) => { const b = e.target.closest?.('button'); if (b && !b.contains(e.relatedTarget)) SND.play('hover'); });
  addEventListener('pointerdown', SND.unlock); addEventListener('keydown', SND.unlock); // browsers only allow sound after the first click or key
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); SND.suspend(document.hidden); });
  addEventListener('resize', () => { VW.resize(); if (G.p) recalc(); HUD.resize(); });
  $('titleBest').innerHTML = bestHTML(best()); mute(!!(data && data.muted));
  if (!(data && data.run && restore(data.run))) titleScene();
  window.claude?.hot?.snapshot?.(snapshot); $('load').remove(); requestAnimationFrame(frame);
};
window.FL = {
  G, V, VW, SND, begin, pause, auto: (on) => { auto = on; },
  // run the rules quickly without drawing, then refresh the picture
  skip: (sec) => { const end = G.t + sec; let n = 0, st = null, guard = 0; while (G.t < end && G.mode !== 'dead' && guard++ < 2e5) { if (G.mode === 'cards') { const b = G.offer.findIndex((o) => o.kind === 'evo'); pickCard(b >= 0 ? b : Math.floor(Math.random() * 3)); continue; } if (n++ % 8 === 0) st = pilot(); update(1 / 60, st); G.ev.length = 0; } VW.reset(); V.cine = null; V.showFrame = undefined; shown = false; show('cards', false); return FL.state(); },
  tick: (n = 1, dt = 1 / 60) => { V.steady = false; for (let i = 0; i < n; i++) tick(dt); return FL.state(); },
  // freeze a moment for a screenshot: plays n drawn frames, then holds without the pause menu
  hold: (n = 60) => { paused = false; auto = true; FL.tick(n); paused = G.mode === 'play'; return FL.state(); },
  dash, fury: () => { G.rage = 0.999; },
  boss: () => spawnBoss(TIERS[Math.min(2, G.bosses)].boss).type,
  state: () => ({ mode: G.mode, paused, t: +G.t.toFixed(1), lv: G.p.level, frame: G.p.frame, hp: Math.round(G.p.hp), max: G.p.maxHp, kills: G.kills, dodged: G.dodged, missiles: G.missiles.length, jets: G.jets.length, boss: G.boss && G.boss.type, bosses: G.bosses, weapons: { ...G.p.weapons }, fps: Math.round(V.fps), q: V.q }),
};
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
