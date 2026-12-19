// Input, hangar, menus, the frame loop, and a small debug API for automated playtests.
import { G, setup, newRun, update, pickCard, reroll, recalc, pilot, spawnBoss, skyEvent, dash } from './sim.js';
import { U, WEAPONS, PASSIVES, TRADES, MAX_PASSIVE, TIERS } from './data.js';
import * as DEMO from './demo.js';
import { PLANES, planeById, UPS, upCost, DAILY, DAILY_CARDS, CLASS_COL } from './planes.js';
import * as M from './meta.js';
import * as IC from './icons.js';
import * as SND from './audio.js';
import * as VW from './view.js';
import * as HUD from './hud.js';
import * as SITE from './cg.js';

const $ = (id) => document.getElementById(id), V = VW.V, S = M.S;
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
// while flying with a mouse the pointer is held inside the game, so a wild swing never clicks outside it. Esc or P lets it go
const locked = () => !!document.pointerLockElement; let letGo = false, flying = false, escT = 0;
const hold = () => { const st = $('stage'); if (V.touch || auto || locked() || !st.requestPointerLock) return; try { const r = st.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (_) { /* steering works without it */ } };
const release = () => { if (locked()) { letGo = true; document.exitPointerLock(); } };
const initInput = () => {
  const st = $('stage');
  document.addEventListener('pointerlockchange', () => { if (locked()) { I.mouse = I.mouse || { kind: 'mouse', x: innerWidth / 2, y: innerHeight / 2 }; if (G.mode !== 'play' || paused) release(); return; } if (!letGo && G.mode === 'play') { escT = performance.now(); pause(true); } letGo = false; });
  st.addEventListener('pointerdown', (e) => {
    SND.unlock();
    if (locked()) { const b = I.mouse && document.elementFromPoint(I.mouse.x, I.mouse.y)?.closest('button'); if (b) b.click(); else boost(); return; } // the held pointer can still press the corner buttons
    if (e.pointerType === 'mouse') { I.mouse = { kind: 'mouse', x: e.clientX, y: e.clientY }; if (G.mode === 'play' && !paused) hold(); boost(); } else if (I.touch) boost(); else { tapT = performance.now(); tapX = e.clientX; tapY = e.clientY; I.mouse = null; I.touch = { kind: 'touch', id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY }; try { st.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } } });
  addEventListener('pointermove', (e) => {
    if (locked()) { const m = I.mouse; if (m) { m.x = U.clamp(m.x + e.movementX, 0, innerWidth); m.y = U.clamp(m.y + e.movementY, 0, innerHeight); } return; }
    if (e.pointerType === 'mouse') { I.mouse = { kind: 'mouse', x: e.clientX, y: e.clientY }; return; }
    const t = I.touch; if (!t || e.pointerId !== t.id) return; t.x = e.clientX; t.y = e.clientY;
    const dx = t.x - t.sx, dy = t.y - t.sy, l = Math.hypot(dx, dy); if (l > 48) { t.sx += dx / l * (l - 48); t.sy += dy / l * (l - 48); }
  });
  const end = (e) => { if (!I.touch || e.pointerId !== I.touch.id) return; I.touch = null; if (e.type === 'pointerup' && performance.now() - tapT < 230 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 16) boost(); };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  $('dash').addEventListener('pointerdown', (e) => { e.stopPropagation(); SND.unlock(); boost(); });
  addEventListener('contextmenu', (e) => e.preventDefault());
  // the page around the game must not scroll; inside the game the wheel moves the plane strip and the panels
  addEventListener('wheel', (e) => { const s = e.target.closest?.('#strip'); if (s) s.scrollLeft += e.deltaY + e.deltaX; if (s || !e.target.closest?.('.sheet')) e.preventDefault(); }, { passive: false });
  for (const k of ['touchend', 'click']) document.addEventListener(k, SND.unlock);
  addEventListener('blur', () => { I.keys = {}; });
  addEventListener('keydown', (e) => { I.keys[e.code] = true; if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); if (!e.repeat) onKey(e); });
  addEventListener('keyup', (e) => { I.keys[e.code] = false; });
};

// ---------------------------------------------------------------- cards: a big picture, a badge for the kind of pick, and level pips
const pips = (n, max, next) => '<span class="pips">' + Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : i === n && next ? 'nx' : ''}"></i>`).join('') + '</span>';
// each panel is a live demonstration: your plane firing that weapon at that level
const KCOL = { pas: '#19d98f', trade: '#b36bff', fix: '#ff4a6e' }, demos = [], top = {};
const cardHTML = (o, i) => {
  const p = G.p, W = WEAPONS[o.id], l = p.passives[o.id] || 0; let name, tip, pip = '', sub = '', col = DEMO.COL[o.id] || KCOL[o.kind], d = { id: o.id, col };
  if (W && o.kind !== 'pas') { const n = o.kind === 'new' ? 0 : o.kind === 'evo' ? 4 : (p.weapons[o.id] || 0) + 1; name = o.kind === 'evo' ? W.evo : W.name; tip = W.tip; d.l = n; pip = n > 3 ? pips(4, 4) : pips(n, 4, true); }
  else if (o.kind === 'pas') { name = PASSIVES[o.id].name; sub = tip = PASSIVES[o.id].tip; pip = pips(l, MAX_PASSIVE, true); }
  else if (o.kind === 'trade') { const t = TRADES[o.id]; name = t.name; sub = tip = t.tip; d.pair = [t.gain, t.cost]; }
  else { name = 'Repair'; sub = tip = '+30% health'; d.id = 'heart'; }
  demos[i] = d;
  return `<button class="card ${o.kind === 'up' ? 'lift' : o.kind}" data-i="${i}" style="--k:${o.kind === 'evo' ? '#ffc21f' : col}" title="${esc(tip)}" aria-label="${esc(`${name}: ${tip}`)}"><span class="cut"><canvas></canvas></span><span class="cap"><b>${esc(name)}</b>${sub ? `<em>${esc(sub)}</em>` : ''}${pip}</span><kbd>${i + 1}</kbd></button>`;
};
const renderCards = () => {
  $('cardsLv').textContent = G.p.level - G.queued; $('cardRow').innerHTML = G.offer.map(cardHTML).join(''); picked = -1; $('cards').classList.remove('done');
  $('reroll').innerHTML = IC.svg('reload') + '<span class="dots">' + '<i></i>'.repeat(G.rerolls) + '</span>'; show('reroll', G.rerolls > 0); cardsAt = performance.now();
  const big = G.offer.some((o) => o.kind === 'evo'); for (let i = 0; i < 3; i++) setTimeout(() => { if (G.mode === 'cards') SND.play('slam', { i, big: big && i === 2 }); }, 90 + i * 90);
};
let demoN = 0;
const drawDemos = (now) => {
  const id = G.plane.id, pic = top[id] || (top[id] = VW.thumb(id, 160, 160, true)), r = Math.min(1.25, devicePixelRatio || 1); demoN++;
  [...$('cardRow').children].forEach((e, i) => { const cv = e.querySelector('canvas'), w = Math.round(cv.clientWidth * r), h = Math.round(cv.clientHeight * r); if (!w || !h || !demos[i] || (V.fps < 50 && demoN % 2 && i !== demoN % 3)) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } DEMO.draw(cv.getContext('2d'), w, h, demos[i], now / 1000 + i * 0.37, pic); });
};
const again = () => { if (picked < 0 && reroll()) { renderCards(); SND.play('reroll'); } };
let picked = -1;
const choose = (i) => {
  if (G.mode !== 'cards' || picked >= 0 || !G.offer[i] || performance.now() - cardsAt < 420) return; // guard against clicks carried over from flying
  picked = i; $('cards').classList.add('done'); $('cardRow').children[i].classList.add('hit'); SND.play('pick', { big: G.offer[i].kind !== 'pas' && G.offer[i].kind !== 'fix', evo: G.offer[i].kind === 'evo' });
  setTimeout(() => { if (G.mode !== 'cards') return; pickCard(i); show('cards', false); shown = false; }, 300);
};
let shown = false;

// ---------------------------------------------------------------- run flow
const time = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const num = (n) => Math.floor(n).toLocaleString('en-US');
const bestHTML = (b) => (b ? `${IC.svg('crown')}<b>${time(b.t)}</b>${IC.svg('skull')}<b>${b.k}</b>` : '');
const begin = () => {
  if (G.mode !== 'title') M.bank(G);
  SND.unlock(); setup.plane = S.plane; setup.ups = S.ups; setup.card = M.rollCard; newRun(); M.startRun(); VW.reset(); V.locked = false; misT = 0; pendingCine = null; paused = false; shown = false; deadT = 0; taught = 0; V.teach = false; V.kick = 0;
  for (const id of ['title', 'cards', 'pause', 'death', 'shop', 'daily']) show(id, false); show('pauseBtn', true);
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
  const p = G.p, r = M.bank(G) || { got: 0, nb: false, prev: S.best }; $('deadJet').src = thumb(G.plane.id); $('dTime').textContent = time(G.t);
  $('stats').innerHTML = [['skull', G.kills], ['dodge', G.grazes], ['aam', G.stolen], ['chevrons', p.level], ['star', G.bestChain], ['crown', G.bosses]].map(([i, v]) => `<div>${IC.svg(i)}<b>${v}</b></div>`).join('');
  $('bestLine').innerHTML = r.nb ? (r.prev ? `<span class="newbest">${IC.svg('crown')}${IC.svg('up')}</span>` : '') : bestHTML(r.prev);
  const won = {}; for (const id of G.got) won[id] = (won[id] || 0) + 1;
  $('won').innerHTML = Object.entries(won).sort((a, b) => planeById(b[0]).price - planeById(a[0]).price).slice(0, 6).map(([id, n], i) => { const q = planeById(id); return `<li class="${M.unlocked(id) ? 'full' : ''}" style="--k:${CLASS_COL[q.cls]};animation-delay:${0.3 + i * 0.12}s" title="${esc(q.name)}"><img src="${thumb(id)}" alt="${esc(q.name)}"><b>+${n}</b><span><i style="width:${M.has(id) / q.cards * 100}%"></i></span></li>`; }).join('');
  countUp(r.got); show('pauseBtn', false); show('death', true); SND.play('gameover');
};
// the money counts up, then fills the bar of the next plane you could own
let countId = 0;
const countUp = (got) => {
  const id = ++countId, t0 = performance.now(), next = M.goal(), from = S.coins - got, box = $('nextPlane'); box.classList.toggle('hide', !next); if (next) { $('nextImg').src = thumb(next.id); $('nextPrice').innerHTML = need(next) + money(next.price); }
  const open = next && M.unlocked(next.id);
  const step = () => {
    if (id !== countId) return; const k = Math.min(1, (performance.now() - t0 - 350) / 1300), v = got * (1 - (1 - Math.max(0, k)) ** 3); $('earned').innerHTML = '+' + money(v);
    if (next) { const f = Math.min(1, (from + v) / next.price); $('nextBar').style.width = f * 100 + '%'; box.classList.toggle('ready', f >= 1 && open); }
    if (k > 0 && k < 1) SND.play('tick'); if (k < 1) requestAnimationFrame(step); else if (open && S.coins >= next.price) SND.play('mission');
  }; step();
};

// ---------------------------------------------------------------- hangar
const need = (p) => (M.unlocked(p.id) ? '' : `<span class="need">${IC.svg('card')}<b>${M.has(p.id)}/${p.cards}</b></span>`);
const money = (n) => `${IC.svg('coin')}<b>${num(n)}</b>`, CLS = ['Classic', 'Jet', 'Elite', 'Legend'];
const thumb = (id) => { if (!thumbs[id]) thumbs[id] = VW.thumb(id, 220, 138); return thumbs[id].url; };
let seen = 0, hopT = 0;
const STAT = [['engine', 'Speed', (p) => (p.spd - 0.85) / 0.62], ['agility', 'Turning', (p) => (p.turn - 2.1) / 1.65], ['armor', 'Health', (p) => p.hp / 430], ['warhead', 'Damage', (p) => p.dm / 3.5]];
const wallet = () => { for (const e of document.querySelectorAll('.wallet')) e.innerHTML = money(S.coins); };
const browse = (i, quiet) => {
  seen = (i + PLANES.length) % PLANES.length; const p = PLANES[seen], own = M.owns(p.id), open = M.unlocked(p.id), can = open && S.coins >= p.price, b = $('play'); if (own) M.select(p.id); else if (!quiet) M.wish(p.id);
  V.showPlane = p.id; V.locked = !own; hopT = 1; $('pName').textContent = p.name; $('pCls').textContent = CLS[p.cls]; $('title').dataset.cls = p.cls; $('title').classList.toggle('locked', !own);
  $('pStats').innerHTML = STAT.map(([ic, n, f]) => `<div title="${n}" aria-label="${n}">${IC.svg(ic)}<span><i style="width:${U.clamp(f(p), 0.06, 1) * 100}%"></i></span></div>`).join('');
  $('pPerks').innerHTML = p.tell.map(([ic, t]) => `<li title="${esc(t)}">${IC.svg(ic)}<span>${esc(t)}</span></li>`).join('');
  // cards first, then money: without all the cards the big button sends you out to hunt for them
  const bar = $('pCards'); bar.classList.toggle('hide', own || !p.cards); bar.classList.toggle('full', open); bar.style.setProperty('--k', CLASS_COL[p.cls]); bar.innerHTML = `${IC.svg(open ? 'check' : 'card')}<span><i style="width:${p.cards ? M.has(p.id) / p.cards * 100 : 0}%"></i></span><b>${M.has(p.id)}/${p.cards}</b>${open ? '' : `<em>${money(p.price)}</em>`}`;
  b.className = 'go' + (own ? '' : !open ? ' hunt' : can ? ' buy' : ' poor'); b.innerHTML = own ? IC.svg('play') : !open ? `${IC.svg('play')}${IC.svg('card')}` : `${IC.svg(can ? 'coin' : 'lock')}<b>${num(p.price)}</b>`; b.setAttribute('aria-label', own ? 'Fly' : !open ? `Fly to find cards for ${p.name}: ${M.has(p.id)} of ${p.cards}` : `Buy ${p.name} for ${num(p.price)}`);
  [...$('strip').children].forEach((e, j) => { const q = PLANES[j], o = M.owns(q.id); e.className = 'sl' + (o ? '' : ' no') + (j === seen ? ' on' : '') + (!o && M.unlocked(q.id) && S.coins >= q.price ? ' can' : '') + (M.unlocked(q.id) ? ' open' : ''); e.style.setProperty('--k', CLASS_COL[q.cls]); e.style.setProperty('--n', q.cards ? M.has(q.id) / q.cards * 100 + '%' : '0%'); });
  const el = $('strip').children[seen], st = $('strip'); if (el) st.scrollTo({ left: el.offsetLeft - st.clientWidth / 2 + el.clientWidth / 2, behavior: quiet ? 'auto' : 'smooth' }); if (!quiet) SND.play('hover');
};
const missionHTML = (q) => `<li title="${esc(q.text)}" aria-label="${esc(`${q.text}: ${num(q.v)} of ${num(q.goal)}, pays ${num(q.pay)}`)}">${IC.svg(q.icon)}<span class="mb"><em>${num(q.v)}/${num(q.goal)}</em><span><i style="width:${q.v / q.goal * 100}%"></i></span></span><span class="pay">${money(q.pay)}</span></li>`;
const refresh = () => { wallet(); $('missions').innerHTML = M.missions(null).map(missionHTML).join(''); const g = M.gift(); $('giftBtn').classList.toggle('dot', g.ready); $('shopBtn').classList.toggle('dot', M.canUp()); browse(seen, true); };
const hangar = () => {
  if (G.mode !== 'title') M.bank(G); countId++; paused = false; shown = false; pendingCine = null; deadT = 0; for (const id of ['cards', 'pause', 'death', 'shop', 'daily']) show(id, false); show('pauseBtn', false); show('title', true);
  titleScene(); seen = Math.max(0, PLANES.findIndex((p) => p.id === S.plane)); $('titleBest').innerHTML = bestHTML(S.best); refresh();
};
const go = () => {
  const p = PLANES[seen]; if (M.owns(p.id)) { M.select(p.id); begin(); return; } if (!M.unlocked(p.id)) { M.wish(p.id); begin(); return; }
  if (M.buy(p.id)) { SND.unlock(); SND.play('buy'); V.flash = 0.9; party(); refresh(); $('title').classList.remove('new'); void $('title').offsetWidth; $('title').classList.add('new'); } else { SND.play('deny'); const b = $('play'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
};
const party = () => { for (let i = 0; i < 3; i++) VW.onEvent({ k: 'gift', x: G.p.x + U.rand(-3, 3), y: G.p.y + U.rand(-3, 3) }); };
const shopHTML = () => Object.entries(UPS).map(([k, u]) => { const l = M.upLevel(k), full = l >= u.max, c = upCost(k, l); return `<button class="up${full ? ' full' : S.coins >= c ? ' can' : ''}" data-k="${k}" aria-label="${esc(`${u.name} level ${l}${full ? '' : `, next costs ${num(c)}`}`)}"><span class="ui">${IC.svg(u.icon)}</span><span class="un">${u.name}<em>+${Math.round(l * u.per * 100)}%</em></span><span class="lv">${Array.from({ length: u.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span><span class="pr">${full ? IC.svg('check') : money(c)}</span></button>`; }).join('');
const openShop = () => { $('ups').innerHTML = shopHTML(); wallet(); show('shop', true); SND.play('click'); };
const cardPic = (q, i) => { const p = planeById(q.id); return `<li class="${q.n >= q.need ? 'full' : ''}" style="--k:${CLASS_COL[p.cls]};animation-delay:${i * 0.14}s" title="${esc(p.name)}"><img src="${thumb(q.id)}" alt="${esc(p.name)}"><b>${q.n}/${q.need}</b><span><i style="width:${q.n / q.need * 100}%"></i></span></li>`; };
const openGift = () => { $('giftCards').innerHTML = ''; const g = M.gift(); $('days').innerHTML = DAILY.map((v, i) => `<li class="${i < g.day || (!g.ready && i === g.day) ? 'had' : i === g.day ? 'now' : ''}">${i < g.day || (!g.ready && i === g.day) ? IC.svg('check') : IC.svg('gift')}${money(v)}<span class="dc">${IC.svg('card')}${DAILY_CARDS[i]}</span></li>`).join(''); show('claim', g.ready); show('daily', true); SND.play('click'); };
const mute = (w) => { if (S.muted !== w) { S.muted = w; M.save(); } const m = w || SITE.CG.muted; SND.setMuted(m); $('mute').innerHTML = IC.svg(m ? 'mute' : 'sound'); $('mute').setAttribute('aria-label', m ? 'Sound off' : 'Sound on'); };
function onKey(e) {
  if (G.mode === 'cards') { const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code]; if (n !== undefined) choose(n); if (e.code === 'KeyR') again(); return; }
  if (e.code === 'Space' || e.code.startsWith('Shift')) boost();
  if (e.code === 'KeyP' || (e.code === 'Escape' && performance.now() - escT > 400)) pause(!paused);
  if (e.code === 'KeyM') mute(!S.muted);
  const open = (id) => !$(id).classList.contains('hide'), hit = e.code === 'Enter' || e.code === 'Space';
  if (e.target.closest?.('button') && hit) return; // the focused button handles it
  if (open('shop') || open('daily')) { if (e.code === 'Escape' || hit) { show('shop', false); show('daily', false); } return; }
  if (hit && open('death')) begin(); else if (hit && G.mode === 'title') go();
  if (G.mode === 'title') { if (e.code === 'ArrowRight' || e.code === 'KeyD') browse(seen + 1); if (e.code === 'ArrowLeft' || e.code === 'KeyA') browse(seen - 1); }
}

// ---------------------------------------------------------------- title: your plane with three missiles on its tail
const titleScene = () => {
  setup.plane = S.plane; newRun(); G.mode = 'title'; G.banked = true; G.p.weapons = {}; VW.reset();
  G.missiles = [0, 1, 2].map((i) => ({ id: 9e6 + i, kind: 'sam', x: 0, y: 0, ang: 0, av: 0, life: 99, age: 9, lure: null }));
};
let tt = 0;
const titleStep = (dt) => {
  const p = G.p; tt += dt; const prev = p.ang; p.ang = -Math.PI / 2 + Math.sin(tt * 0.7) * 0.4 + Math.sin(tt * 1.7) * 0.1; p.av = U.lerp(p.av, (p.ang - prev) / Math.max(dt, 1e-3) * 2.2, 0.15); p.spd = 40;
  p.vx = Math.cos(p.ang) * 27; p.vy = Math.sin(p.ang) * 27; p.x += p.vx * dt; p.y += p.vy * dt; p.inv = 0;
  G.missiles.forEach((m, i) => { const back = 9 + i * 4.6 + Math.sin(tt * 1.3 + i) * 1.5, side = (i - 1) * 4.4 + Math.sin(tt * 1.9 + i * 2) * 1.6, c = Math.cos(p.ang), s = Math.sin(p.ang), x = p.x - c * back - s * side, y = p.y - s * back + c * side; m.ang = Math.atan2(p.y + p.vy * 0.4 - y, p.x + p.vx * 0.4 - x); m.x = x; m.y = y; });
};

// ---------------------------------------------------------------- loop
let misT = 0, last = 0, pendingCine = null, taught = 0, chSeen = -1;
const stepGame = (dt, st) => { const n = Math.max(1, Math.ceil(dt / 0.0185)); for (let i = 0; i < n && G.mode === 'play'; i++) update(dt / n, st); };
const drain = () => {
  for (const e of G.ev) {
    if (e.k === 'tier') { pendingCine = { e, t: 1.5 }; continue; } // let the boss finish exploding first
    if (e.k === 'boom' && e.boss) SITE.cheer();
    if (e.k === 'item' && e.kind === 'card') { const r = M.addCard(e.id); HUD.prize(r); SND.play('prize', r); } // saved at once
    VW.onEvent(e); SND.play(e.k, e);
  }
  G.ev.length = 0;
};
const frame = (now) => {
  const raw = Math.max(0, (now - (last || now)) / 1000); last = now; V.steady = raw < 0.2; requestAnimationFrame(frame); tick(Math.min(0.1, raw)); // next frame is booked first, so one bad frame can never stop the game
};
const tick = (rdt) => {
  let dt = Math.min(0.05, rdt);
  if (paused) dt = 0;
  if (G.mode === 'title') titleStep(dt);
  else if (G.mode === 'play' && !paused) {
    if (pendingCine && (pendingCine.t -= rdt) <= 0) { const q = pendingCine; pendingCine = null; VW.onEvent(q.e); SND.play('tier'); }
    const cine = V.cine && V.cine.kind === 'frame';
    dt *= cine ? 0.1 + 0.9 * Math.max(0, 1 - (V.mix ?? 1)) ** 3 : G.slowmo > 0 ? 0.32 : 1; if (cine) G.slowmo = 0;
    // the first time missiles are on you, time slows so you can see the way out
    if (V.teach && taught < 3.2) { taught += rdt; dt *= 0.28; }
    stepGame(dt, V.cinematic ? null : steer());
  } else if (G.mode === 'cards') dt = 0;
  else if (G.mode === 'dead' && !paused) { dt *= 0.45; G.shake = Math.max(0, G.shake - rdt); if ((deadT += rdt) > 1.7 && deadT < 90) { deadT = 99; gameOver(); } for (const m of G.missiles) { m.x += Math.cos(m.ang) * 20 * dt; m.y += Math.sin(m.ang) * 20 * dt; } for (const e of G.jets) { e.x += Math.cos(e.ang) * 18 * dt; e.y += Math.sin(e.ang) * 18 * dt; } }
  if (G.mode === 'play' && (misT += rdt) > 0.4) { misT = 0; for (const q of M.check(G)) { HUD.toast(q); SND.play('mission'); const id = M.rollCard(); if (id) { G.got.push(id); HUD.prize(M.addCard(id)); } } }
  drain();
  if (G.mode === 'cards' && !shown) { shown = true; show('cards', true); renderCards(); } if (G.mode === 'cards' && shown) drawDemos(performance.now());
  // the battlefield is frozen behind the upgrade screen: leave its last picture up and spend the time on the panels
  const live = G.mode === 'play' && !paused, still = G.mode === 'cards' && shown && performance.now() - cardsAt > 250;
  if (!still) { if (VW.draw(dt, rdt)) SND.play('thunder'); HUD.draw(rdt, live ? I.touch || I.mouse : null); }
  document.body.classList.toggle('fly', live && !!I.mouse); if (live !== flying) { flying = live; SITE.play(live); if (live) hold(); else release(); }
  if (V.touch) { const ch = Math.floor(G.p.ch * 20); if (ch !== chSeen) { chSeen = ch; $('dash').style.setProperty('--c', Math.min(1, G.p.ch % 1 || (G.p.ch >= 1 ? 1 : 0))); $('dash').classList.toggle('off', G.p.ch < 1); } show('dash', live); }
  const p = G.p, heat = U.clamp(0.1 + G.t / 420 + (G.boss ? 0.45 : 0) + G.missiles.length * 0.02, 0, 1);
  SND.tick(rdt, { on: live, frame: (G.mode === 'title' ? planeById(V.showPlane || 'cub') : G.plane).eng, spd: p.spd / p.speed, turn: U.clamp(Math.abs(p.av) / p.turn, 0, 1), threat: live ? V.threat || 0 : 0, heat, boss: !!G.boss, slow: live && (G.slowmo > 0 || !!(V.cine && V.cine.kind === 'frame' && V.cinematic)), music: G.mode === 'title' ? 0.8 : live ? 0.6 + heat * 0.22 : G.mode === 'cards' || paused ? 0.4 : 0.3 });
};

// ---------------------------------------------------------------- boot
const start = async () => {
  const site = SITE.init(); newRun(); G.mode = 'title';
  try { VW.init($('game')); } catch (e) { console.error(e); show('nogl', true); show('title', false); return; }
  for (const t of ['fighter', 'striker', 'drone', 'interceptor', 'gold', 'cargo', 'fortress', 'carrier', 'wraith']) thumbs[t] = VW.thumb(t);
  await site; M.load(); // the saved game arrives with the site's SDK; the 3D work is done meanwhile
  V.touch = SITE.CG.device ? SITE.CG.device !== 'desktop' : matchMedia('(pointer:coarse)').matches; document.body.classList.toggle('touch', V.touch); HUD.init($('hud'), thumbs); HUD.setPics((id) => { thumb(id); return thumbs[id]; }); initInput();
  for (const el of document.querySelectorAll('[data-ic]')) el.insertAdjacentHTML('afterbegin', IC.svg(el.dataset.ic));
  $('strip').innerHTML = PLANES.map((p, i) => `<button class="sl" data-i="${i}" aria-label="${esc(p.name)}"><img alt=""><span></span></button>`).join('');
  for (const [id, f] of [['play', go], ['prev', () => browse(seen - 1)], ['next', () => browse(seen + 1)], ['again', begin], ['restart', begin], ['home', hangar], ['home2', hangar], ['resume', () => pause(false)], ['pauseBtn', () => pause(!paused)], ['mute', () => { SND.unlock(); mute(!S.muted); }], ['reroll', again],
    ['nextPlane', () => { const n = M.goal(); hangar(); if (n) browse(PLANES.indexOf(n)); }], ['shopBtn', openShop], ['giftBtn', openGift], ['shopX', () => { show('shop', false); refresh(); }], ['dailyX', () => show('daily', false)], ['claim', () => { const got = M.claim(); if (got) { SND.play('up'); party(); openGift(); refresh(); if (got.length) SND.play('prize', got[0]); $('giftCards').innerHTML = got.map((q, i) => cardPic(q, i)).join(''); } }]]) $(id).addEventListener('click', f);
  $('strip').addEventListener('click', (e) => { const b = e.target.closest('.sl'); if (b) browse(+b.dataset.i); });
  $('ups').addEventListener('click', (e) => { const b = e.target.closest('.up'); if (!b) return; if (M.buyUp(b.dataset.k)) { SND.play('up'); $('ups').innerHTML = shopHTML(); wallet(); $('ups').querySelector(`[data-k=${b.dataset.k}]`).classList.add('pop'); } else SND.play('deny'); });
  $('cardRow').addEventListener('click', (e) => { const b = e.target.closest('.card'); if (b) choose(+b.dataset.i); });
  // swipe the plane in the hangar
  let sx = null; $('stage').addEventListener('pointerdown', (e) => { sx = G.mode === 'title' ? e.clientX : null; }); addEventListener('pointerup', (e) => { if (sx !== null && G.mode === 'title' && Math.abs(e.clientX - sx) > 40) browse(seen + (e.clientX < sx ? 1 : -1)); sx = null; });
  addEventListener('pointerover', (e) => { const b = e.target.closest?.('button'); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget)) SND.play('hover'); });
  addEventListener('pointerdown', SND.unlock); addEventListener('keydown', SND.unlock); // browsers only allow sound after the first click or key
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); SND.suspend(document.hidden); });
  addEventListener('pagehide', () => { if (G.mode === 'play' || G.mode === 'cards') M.bank(G); });
  addEventListener('resize', () => { VW.resize(); if (G.p) recalc(); HUD.resize(); });
  mute(!!S.muted); SITE.muteChanged(() => mute(!!S.muted)); hangar(); $('load').remove(); SITE.loaded(); requestAnimationFrame(frame);
  $('game').addEventListener('webglcontextlost', () => pause(true));
  // small pictures of the planes are drawn one by one so the page opens at once
  let i = 0; const paint = () => { if (i >= PLANES.length) return; const k = (seen + i) % PLANES.length; $('strip').children[k].firstChild.src = thumb(PLANES[k].id); i++; setTimeout(paint, 30); }; setTimeout(paint, 60);
};
if (typeof __CG__ === 'undefined') window.FL = { // left out of the packed game
  G, V, VW, SND, PLANES, begin, pause, auto: (on) => { auto = on; },
  // run the rules quickly without drawing, then refresh the picture
  skip: (sec) => { const end = G.t + sec; let n = 0, st = null, guard = 0; while (G.t < end && G.mode !== 'dead' && guard++ < 2e5) { if (G.mode === 'cards') { const b = G.offer.findIndex((o) => o.kind === 'evo'); pickCard(b >= 0 ? b : Math.floor(Math.random() * 3)); continue; } if (n++ % 8 === 0) st = pilot(); update(1 / 60, st); G.ev.length = 0; } VW.reset(); V.cine = null; shown = false; show('cards', false); return FL.state(); },
  tick: (n = 1, dt = 1 / 60) => { V.steady = false; for (let i = 0; i < n; i++) tick(dt); return FL.state(); },
  // freeze a moment for a screenshot: plays n drawn frames, then holds without the pause menu
  hold: (n = 60) => { paused = false; auto = true; FL.tick(n); paused = G.mode === 'play'; return FL.state(); },
  M, hangar, browse, event: skyEvent, dash, fury: () => { G.rage = 0.999; },
  boss: () => spawnBoss(TIERS[Math.min(2, G.bosses)].boss).type,
  state: () => ({ mode: G.mode, paused, t: +G.t.toFixed(1), lv: G.p.level, plane: G.plane.id, coins: Math.floor(G.coins), frame: G.p.frame, hp: Math.round(G.p.hp), max: G.p.maxHp, kills: G.kills, dodged: G.dodged, missiles: G.missiles.length, jets: G.jets.length, boss: G.boss && G.boss.type, bosses: G.bosses, weapons: { ...G.p.weapons }, fps: Math.round(V.fps), q: V.q }),
};
start();
