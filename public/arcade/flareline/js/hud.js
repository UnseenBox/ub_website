// Flight instruments drawn on a 2D canvas over the 3D view: pictures and numbers, no sentences.
import { G, tier } from './sim.js';
import { U, TIERS } from './data.js';
import * as IC from './icons.js';
import { V, project } from './view.js';
import { planeById, CLASS_COL } from './planes.js';

const MINT = '#4dffb0', CY = '#dff3ff', AMB = '#ffb52e', GOLD = '#ffd23f', BLU = '#35e0ff', RED = '#ff2e5a', INK = 'rgba(13,16,52,.72)', FONT = '"Alex",system-ui,sans-serif';
let c, cv, u = 1, thumbs = {}, hpShow = 1, dim = 1, graze = 0, lvPop = 0, lastLv = 1, xpShow = 0, killPop = 0, lastK = 0;
const a = {}, b = {}; let SA = { t: 0, r: 0, b: 0, l: 0 }; // room for notches and rounded corners
export const init = (canvas, th) => { cv = canvas; c = cv.getContext('2d'); thumbs = th; resize(); };
export const resize = () => { dim = Math.min(devicePixelRatio || 1, 2); cv.width = innerWidth * dim; cv.height = innerHeight * dim; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px'; u = U.clamp(Math.min(innerWidth, innerHeight * 1.25) / 900, 0.66, 1.25); const s = getComputedStyle(document.getElementById('tr')); SA = { t: parseFloat(s.getPropertyValue('padding-top')) || 0, r: parseFloat(s.getPropertyValue('padding-right')) || 0, b: parseFloat(s.getPropertyValue('padding-bottom')) || 0, l: parseFloat(s.getPropertyValue('padding-left')) || 0 }; };
const txt = (s, x, y, size, col, al = 'left', w = 700, sh = true) => { size = Math.max(size * 0.82, 12.5); c.font = `${w} ${size}px ${FONT}`; c.textAlign = al; c.textBaseline = 'middle'; if (sh) { c.fillStyle = 'rgba(13,16,52,.6)'; c.fillText(s, x, y + Math.max(1.5, size * 0.07)); } c.fillStyle = col; c.fillText(s, x, y); };
const para = (x, y, w, h) => { c.beginPath(); c.roundRect(x, y, Math.max(0, w), h, Math.min(h / 2, 14 * u)); };
const glow = (col, n) => { c.shadowColor = col; c.shadowBlur = n * dim; };
const noGlow = () => { c.shadowBlur = 0; };
const tri = (x, y, ang, s) => { c.save(); c.translate(x, y); c.rotate(ang); c.beginPath(); c.moveTo(s, 0); c.lineTo(-s * 0.7, s * 0.72); c.lineTo(-s * 0.3, 0); c.lineTo(-s * 0.7, -s * 0.72); c.closePath(); c.fill(); c.restore(); };
const brackets = (x, y, r, l) => { c.beginPath(); for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { c.moveTo(x + sx * r, y + sy * (r - l)); c.lineTo(x + sx * r, y + sy * r); c.lineTo(x + sx * (r - l), y + sy * r); } c.stroke(); };
const fit = (im, x, y, w, al = 1) => { if (!im) return; const h = w * im.height / im.width; c.globalAlpha *= al; c.drawImage(im, x - w / 2, y - h / 2, w, h); c.globalAlpha /= al || 1; };

const threats = (t) => {
  const p = G.p, W = V.W, H = V.H, m = 34 * u; project(p.x, p.y, a);
  const px = a.x, py = a.y, R0 = 62 * u; let near = 0;
  for (const e of G.jets) {
    project(e.x, e.y, b); if (b.x > -10 && b.y > -10 && b.x < W + 10 && b.y < H + 10) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) > G.viewH * 1.7) continue;
    const g = Math.atan2(b.y - H / 2, b.x - W / 2), k = Math.min((W / 2 - m) / Math.abs(Math.cos(g) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(g) || 1e-6));
    const au = e.type === 'gold' || e.type === 'cargo'; if (au) glow(GOLD, 14); c.fillStyle = e.d.boss ? RED : au ? GOLD : 'rgba(255,90,130,.6)'; tri(W / 2 + Math.cos(g) * k, H / 2 + Math.sin(g) * k, g, (e.d.boss ? 20 : au ? 17 : 6) * u); if (au) { IC.draw(c, e.type === 'cargo' ? 'coin' : 'gift', W / 2 + Math.cos(g) * (k - 30 * u), H / 2 + Math.sin(g) * (k - 30 * u), 24 * u, GOLD); noGlow(); }
  }
  for (const e of G.missiles) {
    if (e.lure) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y), cl = U.clamp(1 - d / (30 * G.s), 0, 1), bl = 0.5 + 0.5 * Math.sin(t * (8 + cl * 34));
    if (cl > near) near = cl;
    project(e.x, e.y, b); const off = b.x < 8 || b.y < 8 || b.x > W - 8 || b.y > H - 8;
    if (off) {
      const g = Math.atan2(b.y - H / 2, b.x - W / 2), k = Math.min((W / 2 - m) / Math.abs(Math.cos(g) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(g) || 1e-6));
      c.globalAlpha = 0.45 + 0.55 * bl; glow(RED, 10); c.fillStyle = RED; tri(W / 2 + Math.cos(g) * k, H / 2 + Math.sin(g) * k, g, 15 * u); noGlow(); c.globalAlpha = 1;
    } else if (e.kind !== 'micro') {
      c.strokeStyle = RED; c.lineWidth = 1.6 * u; c.globalAlpha = 0.3 + cl * 0.7; const r = (15 + (1 - Math.min(1, e.age * 3)) * 30) * u; brackets(b.x, b.y, r, 6 * u); c.globalAlpha = 1;
    }
    // threat ring: an arc around you, pointing at each missile and tightening as it closes in
    if (cl > 0.15) { const g = Math.atan2(b.y - py, b.x - px), w = 0.1 + cl * 0.28; c.strokeStyle = RED; c.globalAlpha = cl * (0.45 + 0.55 * bl); c.lineWidth = (2 + cl * 4) * u; c.beginPath(); c.arc(px, py, R0, g - w, g + w); c.stroke(); c.globalAlpha = 1; }
  }
  // the next ring of a ring run
  if (G.rings.length) { const r = G.rings[0]; project(r.x, r.y, b); if (b.x < 0 || b.y < 0 || b.x > W || b.y > H) { const g = Math.atan2(b.y - H / 2, b.x - W / 2), k = Math.min((W / 2 - m) / Math.abs(Math.cos(g) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(g) || 1e-6)); glow(GOLD, 12); IC.draw(c, 'ring', W / 2 + Math.cos(g) * k, H / 2 + Math.sin(g) * k, 30 * u, GOLD); noGlow(); } else { const g = Math.atan2(b.y - py, b.x - px); if (Math.hypot(b.x - px, b.y - py) > 130 * u) { c.fillStyle = GOLD; tri(px + Math.cos(g) * 96 * u, py + Math.sin(g) * 96 * u, g, 13 * u); } } }
  V.threat = near;
  gauges(px, py, t);
  // the move that matters, shown until you have done it twice: the button to press, over the missiles you can steal
  V.teach = G.mode === 'play' && p.dashes < 2 && p.ch >= 1 && p.dash <= 0 && near > 0.56 && G.t < 60;
  if (V.teach) {
    const k = 0.5 + 0.5 * Math.sin(t * 11), y = py + 118 * u; c.globalAlpha = 1; c.strokeStyle = BLU; c.lineWidth = (3 + k * 3) * u; glow(BLU, 18); c.beginPath(); c.arc(px, py, (84 + k * 10) * u, 0, 7); c.stroke();
    if (matchMedia('(pointer:coarse)').matches) IC.draw(c, 'hand', px, y + k * 6 * u, 62 * u, '#fff');
    else { IC.draw(c, 'mouse', px - 62 * u, y, (46 + k * 8) * u, '#fff'); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(px - 20 * u, y - 17 * u + k * 3 * u, 108 * u, 34 * u, 7 * u); c.fill(); noGlow(); txt('SPACE', px + 34 * u, y + 1 * u + k * 3 * u, 25 * u, '#08131d', 'center', 800, false); }
    noGlow(); IC.draw(c, 'dash', px, py - 112 * u, (44 + k * 10) * u, BLU);
  }
  return [px, py];
};
// around your plane, where your eyes already are: dash charges on the right, the fury meter on the left
const gauges = (px, py, t) => {
  const p = G.p, r = 50 * u, n = p.chMax, span = 1.5, g = 0.1, seg = (span - g * (n - 1)) / n; c.lineCap = 'butt';
  for (let i = 0; i < n; i++) {
    const a0 = span / 2 - i * (seg + g), v = U.clamp(p.ch - i, 0, 1); c.lineWidth = 5 * u; c.strokeStyle = 'rgba(8,20,30,.5)'; c.beginPath(); c.arc(px, py, r, a0 - seg, a0); c.stroke();
    if (v > 0) { c.strokeStyle = v >= 1 ? BLU : 'rgba(95,208,255,.4)'; if (v >= 1) glow(BLU, 8); c.beginPath(); c.arc(px, py, r, a0 - seg * v, a0); c.stroke(); noGlow(); }
  }
  const f = G.fury > 0, k = f ? G.fury / (G.furyMax || 7) : G.rage; fshow = U.lerp(fshow, k, 0.18);
  c.lineWidth = (f ? 8 : 5) * u; c.strokeStyle = 'rgba(8,20,30,.5)'; c.beginPath(); c.arc(px, py, r, Math.PI - span / 2, Math.PI + span / 2); c.stroke();
  if (fshow > 0.01) { glow(GOLD, f ? 18 : fshow > 0.75 ? 12 : 0); c.strokeStyle = f ? '#fff0b8' : fshow > 0.75 && Math.sin(t * 16) > 0 ? '#fff0b8' : AMB; c.beginPath(); c.arc(px, py, r, Math.PI + span / 2 - span * Math.min(1, fshow), Math.PI + span / 2); c.stroke(); noGlow(); }
};
let fshow = 0;
const popup = (t) => {
  const q = G.popups[0]; if (!q || V.cine && q.kind !== 'frame') return;
  const W = V.W, H = V.H, k = q.t / q.dur, inn = U.clamp(q.t * 6, 0, 1), al = Math.min(inn, U.clamp((1 - k) * 5, 0, 1)), y = H * 0.24, slide = (1 - inn) ** 2 * W * 0.4;
  c.save(); c.globalAlpha = al;
  if (q.kind === 'boss' || q.kind === 'wave') {
    const big = q.kind === 'boss', h = (big ? 120 : 64) * u, g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(255,46,90,0)'); g.addColorStop(0.5, `rgba(226,24,78,${big ? 0.85 : 0.62})`); g.addColorStop(1, 'rgba(255,46,90,0)');
    c.fillStyle = g; c.fillRect(0, y - h / 2, W, h); c.fillStyle = RED; c.fillRect(W * (0.5 - inn * 0.36), y - h / 2 - 2, W * 0.72 * inn, 2); c.fillRect(W * (0.5 - inn * 0.36), y + h / 2, W * 0.72 * inn, 2);
    if (big) {
      c.save(); c.beginPath(); c.rect(0, y - h / 2, W, h); c.clip(); c.globalAlpha = al * 0.35; for (let i = -2; i < W / (56 * u) + 2; i++) { const x = i * 56 * u + (t * 60 * u) % (56 * u); c.fillStyle = '#3a0630'; para(x, y - h / 2, 22 * u, 8 * u, 10 * u); c.fill(); para(x, y + h / 2 - 8 * u, 22 * u, 8 * u, 10 * u); c.fill(); } c.restore();
      fit(thumbs[q.type], W / 2 + slide, y, 330 * u); if (Math.sin(t * 14) > -0.3) for (const s of [-1, 1]) IC.draw(c, 'warn', W / 2 + s * 220 * u, y, 52 * u, '#ffd23a');
    } else { const n = Math.min(q.n, 8); for (let i = 0; i < n; i++) fit(thumbs[q.type], W / 2 + (i - (n - 1) / 2) * 62 * u + slide, y, 84 * u); }
  } else if (q.kind === 'event') {
    const col = q.type === 'storm' ? BLU : GOLD, s = 92 * u * (1 + (1 - inn) * 0.9); glow(col, 26);
    if (q.type === 'cargo') { fit(thumbs.cargo, W / 2 - 50 * u + slide, y, 170 * u); IC.draw(c, 'coin', W / 2 + 74 * u + slide, y, s * 0.72, GOLD); }
    else if (q.type === 'storm') { for (let i = -2; i <= 2; i++) IC.draw(c, 'missile', W / 2 + i * 40 * u - 60 * u + slide, y + Math.abs(i) * 8 * u, s * 0.6, RED); IC.draw(c, 'dash', W / 2 + 112 * u + slide, y, s * (0.75 + 0.12 * Math.sin(t * 16)), BLU); }
    else for (let i = 0; i < 3; i++) IC.draw(c, 'ring', W / 2 + (i - 1) * 78 * u + slide * (1 + i * 0.3), y, s * (0.6 + i * 0.16), GOLD);
    noGlow();
  } else if (q.kind === 'evo') {
    const r = 70 * u * (1 + (1 - inn) * 1.5); c.translate(W / 2, y + 20 * u); const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2.4); g.addColorStop(0, 'rgba(255,180,50,.6)'); g.addColorStop(1, 'rgba(255,120,20,0)'); c.fillStyle = g; c.fillRect(-r * 3, -r * 3, r * 6, r * 6);
    c.save(); c.rotate(t * 0.6); c.fillStyle = 'rgba(255,200,90,.25)'; for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(-9 * u, -r * 2.1); c.lineTo(9 * u, -r * 2.1); c.fill(); } c.restore();
    glow('#ffb020', 24); IC.draw(c, q.id, 0, 0, r * 1.5, '#fff3cf'); noGlow();
  } else if (q.kind === 'multi' || q.kind === 'steal') {
    const st = q.kind === 'steal', s = (st ? 62 : 70 + Math.min(40, q.n * 2)) * u * (1 + (1 - inn) * 1.1), col = st ? BLU : q.n >= 12 ? '#ff6a3a' : GOLD; glow(col, 22); txt('×' + q.n, W / 2 + s * 0.12, y, s * 1.25, '#fff', 'left', 800); IC.draw(c, st ? 'aam' : 'skull', W / 2 - s * 0.42, y - s * 0.04, s * 0.95, col); noGlow();
  } else if (q.kind === 'gold' || q.kind === 'gift') {
    const s = 84 * u * (1 + (1 - inn) * 0.8); glow(GOLD, 24); if (q.kind === 'gold') { fit(thumbs.gold, W / 2 - 46 * u + slide, y, 130 * u); IC.draw(c, 'gift', W / 2 + 56 * u + slide, y, s * 0.6, GOLD); } else IC.draw(c, 'gift', W / 2, y, s * 1.3, GOLD); noGlow();
  } else if (q.kind === 'fury') {
    const r = 84 * u * (1 + (1 - inn) * 2); c.translate(W / 2, y + 10 * u); const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2.2); g.addColorStop(0, 'rgba(255,190,50,.75)'); g.addColorStop(1, 'rgba(255,110,10,0)'); c.fillStyle = g; c.fillRect(-r * 3, -r * 3, r * 6, r * 6);
    c.save(); c.rotate(t); c.fillStyle = 'rgba(255,220,120,.35)'; for (let i = 0; i < 14; i++) { c.rotate(Math.PI / 7); c.beginPath(); c.moveTo(0, 0); c.lineTo(-8 * u, -r * 2.2); c.lineTo(8 * u, -r * 2.2); c.fill(); } c.restore(); glow('#ff8a1a', 30); IC.draw(c, 'burn', 0, 0, r * 1.5, '#fff6d8'); noGlow();
  } else if (q.kind === 'win') { glow('#ffb020', 30); IC.draw(c, 'crown', W / 2, y, 150 * u * (2 - inn), GOLD); noGlow(); }
  c.restore();
};
// The new aircraft is shown in close-up: only its speed and a row of wings are printed over it
const reveal = () => {
  const q = V.cine, W = V.W, H = V.H, k = q.t / q.dur, al = U.clamp((k - 0.12) * 7, 0, 1) * U.clamp((0.8 - k) * 8, 0, 1), n = U.lerp(0, G.p.mach, U.clamp((k - 0.12) * 3, 0, 1) ** 0.6); if (al <= 0) return;
  c.save(); c.globalAlpha = al; const s = Math.min(190 * u, W * 0.24); glow('#ff8a2a', 22); txt(n.toFixed(1), W / 2 + s * 0.1, H * 0.79, s, '#fff', 'center', 800); noGlow(); txt('MACH', W / 2 + s * 0.1, H * 0.79 - s * 0.54, s * 0.19, AMB, 'center', 700);
  for (let i = 0; i < 4; i++) IC.draw(c, 'jet', W / 2 + (i - 1.5) * 34 * u, H * 0.23, 24 * u, i <= G.p.frame ? GOLD : 'rgba(255,255,255,.3)'); c.restore();
};

// a plane card: dark glass, the plane on it, an edge in the colour of its class. It turns on its axis.
let picOf = () => null; export const setPics = (f) => { picOf = f; };
const face = (id, x, y, w, turn = 0, al = 1) => {
  const h = w * 1.34, k = Math.cos(turn), col = CLASS_COL[planeById(id).cls]; c.save(); c.globalAlpha *= al; c.translate(x, y); c.scale(Math.max(0.06, Math.abs(k)), 1); glow(col, 20); c.fillStyle = col; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, w * 0.1); c.fill(); noGlow();
  const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#2b2f7a'); g.addColorStop(1, '#0a0a1e'); c.fillStyle = g; c.beginPath(); c.roundRect(-w / 2 + w * 0.05, -h / 2 + w * 0.05, w * 0.9, h - w * 0.1, w * 0.07); c.fill();
  if (k > 0) { const im = picOf(id); if (im) { const iw = w * 1.04; c.drawImage(im, -iw / 2, -iw * im.height / im.width / 2 - h * 0.05, iw, iw * im.height / im.width); } for (let i = 0; i <= planeById(id).cls; i++) IC.draw(c, 'star', (i - planeById(id).cls / 2) * w * 0.19, h * 0.36, w * 0.17, col); } else IC.draw(c, 'jet', 0, 0, w * 0.6, col);
  c.restore();
};
// a card just collected: it flips in large, its counter ticks up, then it flies off to the corner
const prizes = []; export const prize = (q) => { prizes.push({ ...q, t: 0 }); if (prizes.length > 6) prizes.splice(1, 1); };
const showPrize = (rdt, W, H) => {
  const q = prizes[0]; if (!q) return; q.t += rdt; const D = q.full ? 2.6 : 1.7, i = Math.min(1, q.t * 3.6), e = 1 - (1 - i) ** 3, out = U.clamp((q.t - D + 0.35) / 0.35, 0, 1) ** 2; if (q.t > D) { prizes.shift(); return; }
  const pl = planeById(q.id), col = CLASS_COL[pl.cls], w = (q.full ? 168 : 128) * u * (0.4 + 0.6 * e) * (1 - out * 0.8), x = U.lerp(W / 2, 40 * u, out), y = U.lerp(H * 0.73, 130 * u, out), n = U.clamp((q.t - 0.45) * 4, 0, 1), v = q.n - 1 + n;
  c.save(); c.globalAlpha = (1 - out * 0.6); if (q.full) { c.save(); c.translate(x, y); c.rotate(q.t * 0.7); c.fillStyle = col; c.globalAlpha = 0.22 * (1 - out); for (let j = 0; j < 12; j++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(-13 * u, -210 * u); c.lineTo(13 * u, -210 * u); c.fill(); } c.restore(); }
  face(q.id, x, y, w, (1 - e) * 9.42); if (e > 0.9 && !out) { const bw = 150 * u, by = y + w * 0.67 + 20 * u; c.fillStyle = INK; para(x - bw / 2, by, bw, 13 * u); c.fill(); c.fillStyle = q.full ? MINT : col; para(x - bw / 2, by, Math.max(13 * u, bw * v / q.need), 13 * u); c.fill(); txt(q.n + '/' + q.need, x + bw / 2 + 12 * u, by + 7 * u, 27 * u, '#fff', 'left', 800); if (q.full) { glow(MINT, 18); IC.draw(c, 'check', x - bw / 2 - 24 * u, by + 6 * u, 32 * u, MINT); noGlow(); } }
  c.restore();
};
// finished missions slide in from the side
const tq = []; let coinShow = 0, coinPop = 0;
export const toast = (q) => { tq.push({ ...q, t: 0 }); };
const toasts = (rdt, W, H) => {
  const q = tq[0]; if (!q) return; q.t += rdt; const w = 210 * u, h = 56 * u, k = Math.min(1, q.t * 5, (2.8 - q.t) * 5), x = W - SA.r - (w + 16 * u) * (1 - (1 - Math.max(0, k)) ** 3), y = H * (W < H ? 0.31 : 0.2); if (q.t > 2.8) { tq.shift(); return; }
  c.fillStyle = INK; c.beginPath(); c.roundRect(x, y, w, h, 16 * u); c.fill(); c.fillStyle = MINT; c.beginPath(); c.arc(x + 28 * u, y + h / 2, 18 * u, 0, 7); c.fill(); IC.draw(c, 'check', x + 28 * u, y + h / 2, 22 * u, '#12163f'); IC.draw(c, q.icon, x + 70 * u, y + h / 2, 28 * u, '#fff'); IC.draw(c, 'coin', x + 112 * u, y + h / 2, 25 * u, GOLD); txt('+' + q.pay, x + 130 * u, y + h / 2 + 1 * u, 30 * u, GOLD, 'left', 800);
};
export const draw = (rdt, ptr) => {
  c.setTransform(dim, 0, 0, dim, 0, 0); c.clearRect(0, 0, V.W, V.H);
  if (G.mode === 'title') { prizes.length = 0; return; }
  const t = performance.now() / 1000, p = G.p, W = V.W, H = V.H;
  if (V.cine && V.cine.kind === 'frame' && V.cinematic) { V.threat = 0; reveal(); return; }
  const fade = 1 - U.clamp(((V.mix || 0) - 0.05) * 2, 0, 1); if (fade <= 0 || G.mode === 'dead') { V.threat = 0; return; }
  c.globalAlpha = 1;
  const [px, py] = threats(t);
  // pickups floating in the world
  for (const it of G.items) { if (it.t < 0) continue; project(it.x, it.y, b); if (it.kind === 'card') { const m = 60 * u; face(it.id, U.clamp(b.x, m, W - m), U.clamp(b.y, m, H - m), 62 * u, t * 4); continue; } const col = { heart: '#ff6a6a', magnet: MINT, emp: '#8ab8ff' }[it.kind]; if (b.x > 0 && b.y > 0 && b.x < W && b.y < H) { glow(col, 12); IC.draw(c, it.kind, b.x, b.y, 26 * u, '#fff'); noGlow(); } else { const g = Math.atan2(b.y - H / 2, b.x - W / 2), m = 52 * u, k = Math.min((W / 2 - m) / Math.abs(Math.cos(g) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(g) || 1e-6)); IC.draw(c, it.kind, W / 2 + Math.cos(g) * k, H / 2 + Math.sin(g) * k, 20 * u, col); } }
  // where you are steering
  if (ptr && ptr.kind === 'mouse' && G.mode === 'play') { c.strokeStyle = 'rgba(190,240,255,.75)'; c.lineWidth = 1.6 * u; c.beginPath(); c.arc(ptr.x, ptr.y, 9 * u, 0, 7); c.moveTo(ptr.x + 14 * u, ptr.y); c.lineTo(ptr.x + 6 * u, ptr.y); c.moveTo(ptr.x - 14 * u, ptr.y); c.lineTo(ptr.x - 6 * u, ptr.y); c.moveTo(ptr.x, ptr.y + 14 * u); c.lineTo(ptr.x, ptr.y + 6 * u); c.moveTo(ptr.x, ptr.y - 14 * u); c.lineTo(ptr.x, ptr.y - 6 * u); c.stroke(); const d = Math.hypot(ptr.x - px, ptr.y - py), n = Math.floor((d - 90 * u) / (16 * u)); c.fillStyle = 'rgba(190,240,255,.28)'; for (let i = 0; i < n; i++) { const k = (76 * u + i * 16 * u) / d; c.beginPath(); c.arc(px + (ptr.x - px) * k, py + (ptr.y - py) * k, 1.5 * u, 0, 7); c.fill(); } }
  if (ptr && ptr.kind === 'touch') { c.strokeStyle = 'rgba(190,240,255,.35)'; c.lineWidth = 2; c.beginPath(); c.arc(ptr.sx, ptr.sy, 48, 0, 7); c.stroke(); c.fillStyle = 'rgba(190,240,255,.5)'; c.beginPath(); c.arc(ptr.x, ptr.y, 20, 0, 7); c.fill(); }
  if (G.chain > 1) { graze = G.chainT / 3.2; const cc = G.chain >= 60 ? '#ff5a3a' : G.chain >= 30 ? GOLD : G.chain >= 12 ? AMB : MINT; c.globalAlpha = Math.min(1, graze * 2); glow(cc, 12); txt('×' + G.chain, px + 62 * u, py - 52 * u, (26 + Math.min(34, G.chain * 0.8) + killPop * 8) * u, cc, 'left', 800); c.fillStyle = cc; c.fillRect(px + 62 * u, py - 28 * u, 46 * u * graze, 3 * u); noGlow(); c.globalAlpha = 1; }

  // ---- instruments
  const small = W < 620, x0 = 18 * u + SA.l, y0 = 20 * u + SA.t;
  xpShow = p.xp / p.xpNext < xpShow - 0.02 ? 0 : U.lerp(xpShow, p.xp / p.xpNext, 1 - Math.exp(-10 * rdt));
  c.fillStyle = INK; c.fillRect(0, 0, W, 7 * u); c.fillStyle = MINT; c.beginPath(); c.roundRect(-9, 0, 9 + W * Math.min(1, xpShow), 7 * u, 4 * u); c.fill();
  if (p.level !== lastLv) { lvPop = 1; lastLv = p.level; } lvPop = Math.max(0, lvPop - rdt * 2);
  // level badge
  const bx = x0 + 28 * u, by = y0 + 32 * u, br = (27 + lvPop * 9) * u; c.fillStyle = INK; c.beginPath(); c.arc(bx, by, br, 0, 7); c.fill(); c.strokeStyle = MINT; c.lineWidth = 3.5 * u; c.beginPath(); c.arc(bx, by, br - 2 * u, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, xpShow)); c.stroke(); txt(String(p.level), bx, by + 1.5 * u, 32 * u, '#fff', 'center', 800, false);
  // health
  hpShow = U.lerp(hpShow, p.hp / p.maxHp, 1 - Math.exp(-5 * rdt)); const hk = p.hp / p.maxHp, hw = (small ? 178 : 220) * u, hx = bx + 36 * u, hy = y0 + 18 * u, hh = 15 * u, hc = hk < 0.3 ? RED : hk < 0.55 ? AMB : MINT;
  c.fillStyle = INK; para(hx, hy, hw, hh); c.fill(); c.save(); para(hx, hy, hw, hh, 8 * u); c.clip(); c.fillStyle = 'rgba(255,46,90,.9)'; c.fillRect(hx, hy, (hw + 0 * u) * Math.max(hk, hpShow), hh); if (p.hurtT > 0) c.fillStyle = '#fff'; else c.fillStyle = hc; c.fillRect(hx, hy, hw * hk, hh); c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(hx, hy + 2 * u, hw * hk, hh * 0.28); c.restore();
  c.fillStyle = 'rgba(13,16,52,.42)'; c.beginPath(); c.roundRect(hx - 4 * u, hy + hh + 4 * u, hw + 8 * u, 24 * u, 12 * u); c.fill();
  IC.draw(c, 'heart', hx + 8 * u, hy + hh + 15 * u, 15 * u, hc); txt(String(Math.ceil(p.hp)), hx + 20 * u, hy + hh + 16 * u, 20 * u, hc, 'left', 700);
  // kills and time
  if (G.kills !== lastK) { killPop = 1; lastK = G.kills; } killPop = Math.max(0, killPop - rdt * 5);
  const tx = hx + 76 * u, ty = hy + hh + 16 * u; IC.draw(c, 'skull', tx, ty - 1 * u, (16 + killPop * 5) * u, 'rgba(255,255,255,.75)'); txt(String(G.kills), tx + 13 * u, ty, 20 * u, '#fff', 'left', 700);
  txt(`${Math.floor(G.t / 60)}:${String(Math.floor(G.t % 60)).padStart(2, '0')}`, hx + hw + 4 * u, ty, 20 * u, 'rgba(255,255,255,.6)', 'right', 600);
  // money this flight
  if (G.coins > coinShow + 0.5) coinPop = 1; coinPop = Math.max(0, coinPop - rdt * 5); coinShow = G.coins < coinShow ? G.coins : U.lerp(coinShow, G.coins, 1 - Math.exp(-12 * rdt)); const cyy = hy + hh + 50 * u; IC.draw(c, 'coin', hx + 10 * u, cyy, (24 + coinPop * 6) * u, GOLD); txt(String(Math.round(coinShow)), hx + 28 * u, cyy + 1 * u, (29 + coinPop * 4) * u, GOLD, 'left', 800);
  toasts(rdt, W, H); showPrize(rdt, W, H);
  // weapons
  const ids = Object.keys(p.weapons), sz = 46 * u; ids.forEach((id, i) => {
    const l = p.weapons[id], evo = l >= 4, x = small ? x0 + i * (sz + 7 * u) : x0 + i * (sz + 9 * u), y = H - SA.b - 24 * u - sz, col = evo ? '#1a1446' : CY; c.fillStyle = evo ? '#ffd23f' : INK; para(x, y, sz, sz, 7 * u); c.fill(); 
    const cd = p.cd[id]; IC.draw(c, id, x + sz / 2, y + sz * 0.43, 25 * u, col); for (let k = 0; k < 4; k++) { c.fillStyle = k <= l ? (evo ? col : MINT) : 'rgba(255,255,255,.2)'; c.beginPath(); c.arc(x + sz / 2 + (k - 1.5) * 8 * u, y + sz - 8 * u, 2.3 * u, 0, 7); c.fill(); }
    if (cd > 0.4) { c.fillStyle = 'rgba(160,225,255,.14)'; c.save(); para(x, y, sz, sz, 7 * u); c.clip(); c.fillRect(x, y, sz * 1.2, sz * U.clamp(cd / 6, 0, 1)); c.restore(); }
  });
  // speed, with a wing for every stage reached
  const mx = W - SA.r - 22 * u - (V.touch && !small ? 128 : 0), my = H - SA.b - (small && ids.length > 3 ? 112 : 46) * u - (V.touch ? (small ? 122 : 0) : 0), mv = p.mach * (0.9 + 0.1 * p.spd / p.speed); txt(mv.toFixed(2), mx, my, 56 * u, '#fff', 'right', 800); c.font = `800 ${46 * u}px ${FONT}`; const mw = c.measureText(mv.toFixed(2)).width; txt('MACH', mx - mw - 8 * u, my + 14 * u, 19 * u, AMB, 'right', 700);
  for (let i = 0; i < 4; i++) IC.draw(c, 'jet', mx - 11 * u - (3 - i) * 27 * u, my - 46 * u, (i === p.frame ? 23 : 17) * u, i <= p.frame ? GOLD : 'rgba(13,16,52,.45)');
  // boss, or how close the next one is
  const g = TIERS[G.bosses], cw = Math.min(small ? W - 40 * u : 460 * u, W * 0.5), cx = small ? W / 2 - cw / 2 : W / 2 - cw / 2, cy = (small ? 128 : 30) * u + SA.t;
  if (G.boss) { const e = G.boss, k = Math.max(0, e.hp / e.max); IC.draw(c, 'skull', cx - 14 * u, cy, 24 * u, RED); c.fillStyle = INK; para(cx, cy - 7 * u, cw, 14 * u, 8 * u); c.fill(); c.save(); para(cx, cy - 7 * u, cw, 14 * u, 8 * u); c.clip(); glow(RED, 12); c.fillStyle = RED; c.fillRect(cx, cy - 7 * u, (cw + 8 * u) * k, 14 * u); c.restore(); noGlow(); }
  else if (g && !small) { const n = g.last - g.first + 1, w = 12 * u, k = p.level - g.first; for (let i = 0; i < n; i++) { c.fillStyle = i <= k ? AMB : 'rgba(255,255,255,.2)'; para(W / 2 - n * w * 0.75 + i * w * 1.5 - 14 * u, cy - 4 * u, w, 7 * u, 4 * u); c.fill(); } IC.draw(c, 'skull', W / 2 + n * w * 0.75 + 2 * u, cy, 19 * u, k >= n - 2 ? RED : 'rgba(255,255,255,.5)'); }
  // how to steer, until you do
  if (!p.moved && !V.teach && G.mode === 'play') { const k = Math.sin(t * 2.6); c.globalAlpha = 0.9 * fade; glow(MINT, 12); IC.draw(c, V.touch ? 'hand' : 'mouse', W / 2 + k * 70 * u, H * 0.72, 46 * u, '#fff'); noGlow(); c.fillStyle = MINT; tri(W / 2 - 118 * u, H * 0.72, Math.PI, 13 * u); tri(W / 2 + 118 * u, H * 0.72, 0, 13 * u); c.globalAlpha = 1; }
  popup(t);
  if (fade < 1) { c.globalCompositeOperation = 'destination-in'; c.fillStyle = `rgba(0,0,0,${fade})`; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; }
};
