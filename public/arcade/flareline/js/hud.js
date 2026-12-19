// Flight instruments drawn on a 2D canvas over the 3D view: pictures and numbers, no sentences.
import { G, tier } from './sim.js';
import { U, TIERS, WEAPONS } from './data.js';
import * as IC from './icons.js';
import { V, project } from './view.js';

const MINT = '#6dffb8', CY = '#9fe6ff', AMB = '#ffb13d', RED = '#ff3b2a', FONT = '"Saira Extra Condensed","Arial Narrow",sans-serif';
let c, cv, u = 1, thumbs = {}, hpShow = 1, dim = 1, graze = 0, lvPop = 0, lastLv = 1, xpShow = 0, killPop = 0, lastK = 0;
const a = {}, b = {};
export const init = (canvas, th) => { cv = canvas; c = cv.getContext('2d'); thumbs = th; resize(); };
export const resize = () => { dim = Math.min(devicePixelRatio || 1, 2); cv.width = innerWidth * dim; cv.height = innerHeight * dim; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px'; u = U.clamp(Math.min(innerWidth, innerHeight * 1.25) / 900, 0.62, 1.25); };
const txt = (s, x, y, size, col, al = 'left', w = 700, sh = true) => { c.font = `${w} ${size}px ${FONT}`; c.textAlign = al; c.textBaseline = 'middle'; if (sh) { c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText(s, x + 1.5, y + 1.5); } c.fillStyle = col; c.fillText(s, x, y); };
const para = (x, y, w, h, k) => { c.beginPath(); c.moveTo(x + k, y); c.lineTo(x + w + k, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath(); };
const glow = (col, n) => { c.shadowColor = col; c.shadowBlur = n * dim; };
const noGlow = () => { c.shadowBlur = 0; };
const tri = (x, y, ang, s) => { c.save(); c.translate(x, y); c.rotate(ang); c.beginPath(); c.moveTo(s, 0); c.lineTo(-s * 0.7, s * 0.72); c.lineTo(-s * 0.3, 0); c.lineTo(-s * 0.7, -s * 0.72); c.closePath(); c.fill(); c.restore(); };
const brackets = (x, y, r, l) => { c.beginPath(); for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { c.moveTo(x + sx * r, y + sy * (r - l)); c.lineTo(x + sx * r, y + sy * r); c.lineTo(x + sx * (r - l), y + sy * r); } c.stroke(); };
const fit = (im, x, y, w, al = 1) => { if (!im) return; const h = w * im.height / im.width; c.globalAlpha *= al; c.drawImage(im, x - w / 2, y - h / 2, w, h); c.globalAlpha /= al || 1; };

const threats = (t) => {
  const p = G.p, W = V.W, H = V.H, m = 34 * u; project(p.x, p.y, a);
  const px = a.x, py = a.y, R0 = 62 * u; let near = 0, nm = null;
  for (const e of G.jets) {
    project(e.x, e.y, b); if (b.x > -10 && b.y > -10 && b.x < W + 10 && b.y < H + 10) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) > G.viewH * 1.7) continue;
    const g = Math.atan2(b.y - H / 2, b.x - W / 2), k = Math.min((W / 2 - m) / Math.abs(Math.cos(g) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(g) || 1e-6));
    c.fillStyle = e.d.boss ? RED : 'rgba(255,120,90,.55)'; tri(W / 2 + Math.cos(g) * k, H / 2 + Math.sin(g) * k, g, (e.d.boss ? 20 : 8) * u);
  }
  for (const e of G.missiles) {
    if (e.lure) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y), cl = U.clamp(1 - d / (30 * G.s), 0, 1), bl = 0.5 + 0.5 * Math.sin(t * (8 + cl * 34));
    if (cl > near) { near = cl; nm = e; }
    project(e.x, e.y, b); const off = b.x < 8 || b.y < 8 || b.x > W - 8 || b.y > H - 8;
    if (off) {
      const g = Math.atan2(b.y - H / 2, b.x - W / 2), k = Math.min((W / 2 - m) / Math.abs(Math.cos(g) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(g) || 1e-6));
      c.globalAlpha = 0.45 + 0.55 * bl; glow(RED, 10); c.fillStyle = RED; tri(W / 2 + Math.cos(g) * k, H / 2 + Math.sin(g) * k, g, 15 * u); noGlow(); c.globalAlpha = 1;
    } else if (e.kind !== 'micro') {
      c.strokeStyle = RED; c.lineWidth = 1.6 * u; c.globalAlpha = 0.3 + cl * 0.7; const r = (19 + (1 - Math.min(1, e.age * 3)) * 30) * u; brackets(b.x, b.y, r, 6 * u); c.globalAlpha = 1;
    }
    // threat ring: an arc around you, pointing at each missile and tightening as it closes in
    if (cl > 0.15) { const g = Math.atan2(b.y - py, b.x - px), w = 0.1 + cl * 0.28; c.strokeStyle = RED; c.globalAlpha = cl * (0.45 + 0.55 * bl); c.lineWidth = (2 + cl * 4) * u; c.beginPath(); c.arc(px, py, R0, g - w, g + w); c.stroke(); c.globalAlpha = 1; }
  }
  V.threat = near;
  // first lesson, drawn instead of written: a curved arrow shows which way to break
  if (nm && G.dodged < 3 && G.t < 24 && near > 0.35) {
    const s = U.turn(nm.ang, p.ang) >= 0 ? 1 : -1, g = p.ang, r = 96 * u, k = 0.5 + 0.5 * Math.sin(t * 10); c.save(); c.translate(px, py); c.rotate(g); c.scale(1, s);
    c.strokeStyle = MINT; c.fillStyle = MINT; c.globalAlpha = 0.4 + k * 0.6; c.lineWidth = 7 * u; glow(MINT, 14); c.beginPath(); c.arc(20 * u, r, r, -Math.PI / 2 + 0.1, -0.35); c.stroke(); tri(20 * u + Math.cos(-0.25) * r, r + Math.sin(-0.25) * r, Math.PI / 2 - 0.2, 20 * u); noGlow(); c.restore(); c.globalAlpha = 1;
  }
  return [px, py];
};
const popup = (t) => {
  const q = G.popups[0]; if (!q || V.cine && q.kind !== 'frame') return;
  const W = V.W, H = V.H, k = q.t / q.dur, inn = U.clamp(q.t * 6, 0, 1), al = Math.min(inn, U.clamp((1 - k) * 5, 0, 1)), y = H * 0.24, slide = (1 - inn) ** 2 * W * 0.4;
  c.save(); c.globalAlpha = al;
  if (q.kind === 'boss' || q.kind === 'wave') {
    const big = q.kind === 'boss', h = (big ? 120 : 64) * u, g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(120,8,4,0)'); g.addColorStop(0.5, `rgba(150,12,6,${big ? 0.78 : 0.55})`); g.addColorStop(1, 'rgba(120,8,4,0)');
    c.fillStyle = g; c.fillRect(0, y - h / 2, W, h); c.fillStyle = RED; c.fillRect(W * (0.5 - inn * 0.36), y - h / 2 - 2, W * 0.72 * inn, 2); c.fillRect(W * (0.5 - inn * 0.36), y + h / 2, W * 0.72 * inn, 2);
    if (big) {
      c.save(); c.beginPath(); c.rect(0, y - h / 2, W, h); c.clip(); c.globalAlpha = al * 0.35; for (let i = -2; i < W / (56 * u) + 2; i++) { const x = i * 56 * u + (t * 60 * u) % (56 * u); c.fillStyle = '#200'; para(x, y - h / 2, 22 * u, 8 * u, 10 * u); c.fill(); para(x, y + h / 2 - 8 * u, 22 * u, 8 * u, 10 * u); c.fill(); } c.restore();
      fit(thumbs[q.type], W / 2 + slide, y, 330 * u); if (Math.sin(t * 14) > -0.3) for (const s of [-1, 1]) IC.draw(c, 'warn', W / 2 + s * 220 * u, y, 52 * u, '#ffd23a');
    } else { const n = Math.min(q.n, 8); for (let i = 0; i < n; i++) fit(thumbs[q.type], W / 2 + (i - (n - 1) / 2) * 62 * u + slide, y, 84 * u); }
  } else if (q.kind === 'evo') {
    const r = 70 * u * (1 + (1 - inn) * 1.5); c.translate(W / 2, y + 20 * u); const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2.4); g.addColorStop(0, 'rgba(255,180,50,.6)'); g.addColorStop(1, 'rgba(255,120,20,0)'); c.fillStyle = g; c.fillRect(-r * 3, -r * 3, r * 6, r * 6);
    c.save(); c.rotate(t * 0.6); c.fillStyle = 'rgba(255,200,90,.25)'; for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(-9 * u, -r * 2.1); c.lineTo(9 * u, -r * 2.1); c.fill(); } c.restore();
    glow('#ffb020', 24); IC.draw(c, q.id, 0, 0, r * 1.5, '#fff3cf'); noGlow();
  } else if (q.kind === 'win') { glow('#ffb020', 30); IC.draw(c, 'crown', W / 2, y, 150 * u * (2 - inn), '#ffd25a'); noGlow(); }
  c.restore();
};
// The new aircraft is shown in close-up: only its speed and a row of wings are printed over it
const reveal = () => {
  const q = V.cine, W = V.W, H = V.H, k = q.t / q.dur, al = U.clamp((k - 0.12) * 7, 0, 1) * U.clamp((0.8 - k) * 8, 0, 1), n = U.lerp(0, G.p.mach, U.clamp((k - 0.12) * 3, 0, 1) ** 0.6); if (al <= 0) return;
  c.save(); c.globalAlpha = al; const s = Math.min(190 * u, W * 0.24); glow('#ff8a2a', 22); txt(n.toFixed(1), W / 2 + s * 0.1, H * 0.79, s, '#fff', 'center', 800); noGlow(); txt('MACH', W / 2 + s * 0.1, H * 0.79 - s * 0.54, s * 0.19, AMB, 'center', 700);
  for (let i = 0; i < 4; i++) IC.draw(c, 'jet', W / 2 + (i - 1.5) * 34 * u, H * 0.23, 24 * u, i <= G.p.frame ? AMB : 'rgba(255,255,255,.2)'); c.restore();
};

export const draw = (rdt, ptr) => {
  c.setTransform(dim, 0, 0, dim, 0, 0); c.clearRect(0, 0, V.W, V.H);
  if (G.mode === 'title') return;
  const t = performance.now() / 1000, p = G.p, W = V.W, H = V.H;
  if (V.cine && V.cine.kind === 'frame' && V.cinematic) { V.threat = 0; reveal(); return; }
  const fade = 1 - U.clamp(((V.mix || 0) - 0.05) * 2, 0, 1); if (fade <= 0 || G.mode === 'dead') { V.threat = 0; return; }
  c.globalAlpha = 1;
  const [px, py] = threats(t);
  // pickups floating in the world
  for (const it of G.items) { project(it.x, it.y, b); const col = { heart: '#ff6a6a', magnet: MINT, emp: '#8ab8ff' }[it.kind]; if (b.x > 0 && b.y > 0 && b.x < W && b.y < H) { glow(col, 12); IC.draw(c, it.kind, b.x, b.y, 26 * u, '#fff'); noGlow(); } else { const g = Math.atan2(b.y - H / 2, b.x - W / 2), m = 52 * u, k = Math.min((W / 2 - m) / Math.abs(Math.cos(g) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(g) || 1e-6)); IC.draw(c, it.kind, W / 2 + Math.cos(g) * k, H / 2 + Math.sin(g) * k, 20 * u, col); } }
  // where you are steering
  if (ptr && ptr.kind === 'mouse' && G.mode === 'play') { c.strokeStyle = 'rgba(190,240,255,.75)'; c.lineWidth = 1.6 * u; c.beginPath(); c.arc(ptr.x, ptr.y, 9 * u, 0, 7); c.moveTo(ptr.x + 14 * u, ptr.y); c.lineTo(ptr.x + 6 * u, ptr.y); c.moveTo(ptr.x - 14 * u, ptr.y); c.lineTo(ptr.x - 6 * u, ptr.y); c.moveTo(ptr.x, ptr.y + 14 * u); c.lineTo(ptr.x, ptr.y + 6 * u); c.moveTo(ptr.x, ptr.y - 14 * u); c.lineTo(ptr.x, ptr.y - 6 * u); c.stroke(); const d = Math.hypot(ptr.x - px, ptr.y - py), n = Math.floor((d - 90 * u) / (16 * u)); c.fillStyle = 'rgba(190,240,255,.28)'; for (let i = 0; i < n; i++) { const k = (76 * u + i * 16 * u) / d; c.beginPath(); c.arc(px + (ptr.x - px) * k, py + (ptr.y - py) * k, 1.5 * u, 0, 7); c.fill(); } }
  if (ptr && ptr.kind === 'touch') { c.strokeStyle = 'rgba(190,240,255,.35)'; c.lineWidth = 2; c.beginPath(); c.arc(ptr.sx, ptr.sy, 48, 0, 7); c.stroke(); c.fillStyle = 'rgba(190,240,255,.5)'; c.beginPath(); c.arc(ptr.x, ptr.y, 20, 0, 7); c.fill(); }
  if (G.chain > 1) { graze = G.chainT / 2.5; c.globalAlpha = Math.min(1, graze * 2); glow(MINT, 12); txt('×' + G.chain, px + 74 * u, py - 46 * u, (26 + Math.min(16, G.chain * 2)) * u, MINT, 'left', 800); noGlow(); c.globalAlpha = 1; }

  // ---- instruments
  const small = W < 620, x0 = 18 * u, y0 = 20 * u;
  xpShow = p.xp / p.xpNext < xpShow - 0.02 ? 0 : U.lerp(xpShow, p.xp / p.xpNext, 1 - Math.exp(-10 * rdt));
  c.fillStyle = 'rgba(4,10,16,.6)'; c.fillRect(0, 0, W, 6 * u); glow(MINT, 10); c.fillStyle = MINT; c.fillRect(0, 0, W * Math.min(1, xpShow), 6 * u); noGlow();
  if (p.level !== lastLv) { lvPop = 1; lastLv = p.level; } lvPop = Math.max(0, lvPop - rdt * 2);
  // level badge
  const bx = x0 + 28 * u, by = y0 + 32 * u, br = (27 + lvPop * 9) * u; c.beginPath(); for (let i = 0; i < 6; i++) { const g = i * Math.PI / 3 + Math.PI / 6; c.lineTo(bx + Math.cos(g) * br, by + Math.sin(g) * br); } c.closePath(); c.fillStyle = 'rgba(6,14,22,.78)'; c.fill(); c.strokeStyle = MINT; c.lineWidth = 2 * u; c.stroke(); txt(String(p.level), bx, by + 1.5 * u, 32 * u, '#fff', 'center', 800);
  // health
  hpShow = U.lerp(hpShow, p.hp / p.maxHp, 1 - Math.exp(-5 * rdt)); const hk = p.hp / p.maxHp, hw = (small ? 178 : 220) * u, hx = bx + 36 * u, hy = y0 + 18 * u, hh = 15 * u, hc = hk < 0.3 ? RED : hk < 0.55 ? AMB : '#e9f6ff';
  c.fillStyle = 'rgba(6,14,22,.72)'; para(hx, hy, hw, hh, 8 * u); c.fill(); c.save(); para(hx, hy, hw, hh, 8 * u); c.clip(); c.fillStyle = 'rgba(255,80,50,.85)'; c.fillRect(hx, hy, (hw + 8 * u) * Math.max(hk, hpShow), hh); if (p.hurtT > 0) c.fillStyle = '#fff'; else c.fillStyle = hc; c.fillRect(hx, hy, (hw + 8 * u) * hk, hh); c.fillStyle = 'rgba(4,10,16,.55)'; for (let i = 1; i < 10; i++) c.fillRect(hx + (hw + 8 * u) * i / 10, hy, 1.6 * u, hh); c.restore();
  IC.draw(c, 'heart', hx + 8 * u, hy + hh + 15 * u, 15 * u, hc); txt(String(Math.ceil(p.hp)), hx + 20 * u, hy + hh + 16 * u, 20 * u, hc, 'left', 700);
  // kills and time
  if (G.kills !== lastK) { killPop = 1; lastK = G.kills; } killPop = Math.max(0, killPop - rdt * 5);
  const tx = hx + 76 * u, ty = hy + hh + 16 * u; IC.draw(c, 'skull', tx, ty - 1 * u, (16 + killPop * 5) * u, 'rgba(255,255,255,.75)'); txt(String(G.kills), tx + 13 * u, ty, 20 * u, '#fff', 'left', 700);
  txt(`${Math.floor(G.t / 60)}:${String(Math.floor(G.t % 60)).padStart(2, '0')}`, hx + hw + 4 * u, ty, 20 * u, 'rgba(255,255,255,.6)', 'right', 600);
  // weapons
  const ids = Object.keys(p.weapons), sz = 46 * u; ids.forEach((id, i) => {
    const l = p.weapons[id], evo = l >= 4, x = small ? x0 + i * (sz + 7 * u) : x0 + i * (sz + 9 * u), y = H - 24 * u - sz, col = evo ? '#ffd25a' : CY; c.fillStyle = evo ? 'rgba(60,36,6,.75)' : 'rgba(6,14,22,.66)'; para(x, y, sz, sz, 7 * u); c.fill(); c.strokeStyle = evo ? '#ffc34a' : 'rgba(160,225,255,.3)'; c.lineWidth = 1.4 * u; c.stroke();
    const cd = p.cd[id]; if (evo) glow('#ffb020', 10); IC.draw(c, id, x + sz / 2 + 3.5 * u, y + sz * 0.43, 25 * u, col); noGlow(); for (let k = 0; k < 4; k++) { c.fillStyle = k <= l ? col : 'rgba(255,255,255,.18)'; c.fillRect(x + (8 + k * 8) * u, y + sz - 8 * u, 6 * u, 3 * u); }
    if (cd > 0.4) { c.fillStyle = 'rgba(160,225,255,.14)'; c.save(); para(x, y, sz, sz, 7 * u); c.clip(); c.fillRect(x, y, sz * 1.2, sz * U.clamp(cd / 6, 0, 1)); c.restore(); }
  });
  // speed, with the four aircraft you can become
  const mx = W - 22 * u, my = H - (small && ids.length > 3 ? 112 : 46) * u, mv = p.mach * (0.9 + 0.1 * p.spd / p.speed); txt(mv.toFixed(2), mx, my, 66 * u, '#fff', 'right', 800); c.font = `800 ${66 * u}px ${FONT}`; const mw = c.measureText(mv.toFixed(2)).width; txt('MACH', mx - mw - 8 * u, my + 14 * u, 19 * u, AMB, 'right', 700);
  for (let i = 0; i < 4; i++) IC.draw(c, 'jet', mx - 11 * u - (3 - i) * 27 * u, my - 46 * u, (i === p.frame ? 23 : 17) * u, i < p.frame ? 'rgba(255,177,61,.55)' : i === p.frame ? AMB : 'rgba(255,255,255,.22)');
  // boss, or how close the next one is
  const g = TIERS[G.bosses], cw = Math.min(small ? W - 40 * u : 460 * u, W * 0.5), cx = small ? W / 2 - cw / 2 : W / 2 - cw / 2, cy = (small ? 92 : 30) * u;
  if (G.boss) { const e = G.boss, k = Math.max(0, e.hp / e.max); IC.draw(c, 'skull', cx - 14 * u, cy, 24 * u, RED); c.fillStyle = 'rgba(30,4,2,.75)'; para(cx, cy - 7 * u, cw, 14 * u, 8 * u); c.fill(); c.save(); para(cx, cy - 7 * u, cw, 14 * u, 8 * u); c.clip(); glow(RED, 12); c.fillStyle = RED; c.fillRect(cx, cy - 7 * u, (cw + 8 * u) * k, 14 * u); c.restore(); noGlow(); }
  else if (g && !small) { const n = g.last - g.first + 1, w = 12 * u, k = p.level - g.first; for (let i = 0; i < n; i++) { c.fillStyle = i <= k ? AMB : 'rgba(255,255,255,.2)'; para(W / 2 - n * w * 0.75 + i * w * 1.5 - 14 * u, cy - 4 * u, w, 7 * u, 4 * u); c.fill(); } IC.draw(c, 'skull', W / 2 + n * w * 0.75 + 2 * u, cy, 19 * u, k >= n - 2 ? RED : 'rgba(255,255,255,.5)'); }
  // how to steer, until you do
  if (!p.moved && G.mode === 'play') { const k = Math.sin(t * 2.6); c.globalAlpha = 0.9 * fade; glow(MINT, 12); IC.draw(c, matchMedia('(pointer:coarse)').matches ? 'hand' : 'mouse', W / 2 + k * 70 * u, H * 0.72, 46 * u, '#fff'); noGlow(); c.fillStyle = MINT; tri(W / 2 - 118 * u, H * 0.72, Math.PI, 13 * u); tri(W / 2 + 118 * u, H * 0.72, 0, 13 * u); c.globalAlpha = 1; }
  popup(t);
  if (fade < 1) { c.globalCompositeOperation = 'destination-in'; c.fillStyle = `rgba(0,0,0,${fade})`; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; }
};
