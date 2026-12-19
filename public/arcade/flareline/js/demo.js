// Live pictures of the weapons for the upgrade screen: each panel shows your own plane firing the thing you could pick.
// Everything is a function of time, so a panel needs no state. Space: 100 wide, "up" is ahead; H is how tall the panel is.
import * as IC from './icons.js';

export const COL = { gun: '#ff9a1f', aam: '#ff5a1f', flare: '#ffb020', wing: '#2fa8ff', laser: '#22d4ff', emp: '#9a6bff', mine: '#ff3a24', burn: '#ff6a12' };
const BEAM = ['#22d4ff', '#3f7dff', '#b44dff', '#ff2f7a', '#ffa51f'];
const fr = (v) => v - Math.floor(v), cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), rnd = (n) => fr(Math.sin(n * 127.1 + 11.7) * 43758.5453), sin = Math.sin, cos = Math.cos, PI = Math.PI;
const sprites = {};
const sprite = (col) => {
  if (sprites[col]) return sprites[col]; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, '#fff'); q.addColorStop(0.18, col); q.addColorStop(0.5, col + '55'); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return (sprites[col] = c);
};
let c = null;
const glow = (x, y, r, col, a = 1) => { if (a <= 0 || r <= 0) return; c.globalAlpha = Math.min(1, a); c.drawImage(sprite(col), x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; };
const path = (pts, w, col, a = 1) => { c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); c.globalAlpha = 1; };
const hot = (pts, w, col, a = 1) => { path(pts, w * 3.4, col, a * 0.22); path(pts, w * 1.7, col, a * 0.8); path(pts, w * 0.7, '#fff', a); };
// k 0..1: a burst with a shock ring and flying splinters
const boom = (x, y, r, k, col = '#ff7a1f') => {
  if (k <= 0 || k >= 1) return; const e = 1 - (1 - k) ** 3;
  glow(x, y, r * (0.6 + e * 1.3), col, (1 - k) * 1.2); glow(x, y, r * (0.5 + e * 0.5), '#ffe9b0', (1 - k * 1.8)); c.globalAlpha = (1 - k) * 0.9; c.strokeStyle = col; c.lineWidth = r * 0.16 * (1 - k); c.beginPath(); c.arc(x, y, r * (0.3 + e * 1.5), 0, 7); c.stroke(); c.globalAlpha = 1;
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + x, q = r * e * (1.1 + rnd(i + x) * 1.1), l = r * 0.4 * (1 - k); path([[x + cos(a) * q, y + sin(a) * q], [x + cos(a) * (q + l), y + sin(a) * (q + l)]], r * 0.07, '#ffd9a0', 1 - k); }
};
const bogey = (x, y, a = PI / 2, s = 11) => { c.save(); c.translate(x, y); c.rotate(a + PI / 2); c.globalCompositeOperation = 'source-over'; IC.draw(c, 'missile', 0, 0, s, '#ffccd6'); c.globalCompositeOperation = 'lighter'; glow(0, s * 0.62, s * 0.62, '#ff2f50', 1); c.restore(); };

const D = {
  gun(t, l, x, y) {
    const n = [2, 2, 3, 4, 6][l], rate = 9 + l;
    for (let k = 0; k < 3; k++) { const q = fr(t * 0.8 + k / 3), bx = [24, 74, 50][k] + sin(k * 9 + (t * 0.8 + k / 3 | 0)) * 12, by = -14 + q * (y - 22); if (q < 0.62) bogey(bx, by); else boom(bx, -14 + 0.62 * (y - 22), 12 + l * 2, (q - 0.62) / 0.38); }
    for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 5.2, f = (i - (n - 1) / 2) * (l > 1 ? 2.6 : 0.4); for (let j = 0; j < rate; j++) { const q = fr(t * 2.4 + j / rate + (i % 2) * 0.5 / rate), yy = y - 14 - q * (y + 10), xx = x + o + f * q * 5; hot([[xx, yy], [xx - f * 0.35, yy + 9]], 1 + l * 0.12, l > 3 ? '#ff4a2a' : '#ff9a1f'); } glow(x + o, y - 14, 6 + 5 * fr(t * 11 + i * 0.5), '#ffb347', 1); }
  },
  aam(t, l, x, y) {
    const n = [4, 6, 8, 11, 18][l], T = fr(t / 1.9) * 1.9;
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1, k = T - i * 0.045, tx = 10 + (i * 37 % 80), ty = 6 + rnd(i + 3) * (y * 0.42), q = cl(k / 0.75), B = (u) => { const v = 1 - u, ax = x + s * (30 + (i % 4) * 9), ay = y + 8 - (i % 3) * 6; return [v * v * x + 2 * v * u * ax + u * u * tx, v * v * y + 2 * v * u * ay + u * u * ty]; };
      if (k < 0.78) { bogey(tx, ty - 12 + q * 12, PI / 2, 9); if (k > 0) { const pts = []; for (let j = 0; j <= 9; j++) pts.push(B(Math.max(0, q - 0.34 * (1 - j / 9)))); hot(pts, 1.5, '#ff5a1f'); glow(...B(q), 7, '#ffb060'); } } else boom(tx, ty, 13 + l, (k - 0.78) / 0.6);
    }
  },
  flare(t, l, x, y) {
    const n = [10, 14, 18, 24, 34][l], T = fr(t / 1.5) * 1.5, e = 1 - Math.exp(-T * 3), a = cl((1.5 - T) * 2.4);
    for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, k = (i >> 1) / ((n >> 1) - 1), g = -PI / 2 + s * (0.5 + k * 2.1), R = (20 + k * 34) * e, px = x + cos(g) * R, py = y + sin(g) * R + T * 7; hot([[x + cos(g) * R * 0.45, y + sin(g) * R * 0.45 + T * 5], [px, py]], 1.1, '#ff7a12', a * 0.8); glow(px, py, 6 + l * 0.7 + 2 * sin(t * 40 + i), '#ffa528', a); }
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, k = (T - 0.45 - i * 0.08) / 0.5; if (k < 0) bogey(x + s * (66 - T * 60 + (i >> 1) * 10), y + 12 - (i >> 1) * 26, s > 0 ? PI : 0, 10); else boom(x + s * (38 - (i >> 1) * 4), y + 10 - (i >> 1) * 26, 14, k); }
    glow(x, y, 22 * (1 - cl(T * 3)), '#ffd27a');
  },
  wing(t, l, x, y, pic) {
    const n = [2, 2, 3, 4, 6][l];
    for (let k = 0; k < 3; k++) { const q = fr(t * 0.9 + k / 3), bx = [18, 82, 50][k], by = -10 + q * 44; if (q < 0.6) bogey(bx + sin(t * 3 + k) * 4, by); else boom(bx, 17, 14, (q - 0.6) / 0.4, '#3fa0ff'); }
    for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, r = 1 + (i >> 1), wx = x + s * 17 * r + sin(t * 2.4 + i) * 2, wy = y + 9 * r + cos(t * 2 + i) * 2, tx = [18, 82, 50][i % 3]; for (let j = 0; j < 7; j++) { const q = fr(t * 2.6 + j / 7 + i * 0.07), ax = wx + (tx - wx) * q, ay = wy - 8 + (16 - wy) * q; hot([[ax, ay], [ax - (tx - wx) * 0.07, ay - (16 - wy) * 0.07]], 0.95, '#2fa8ff'); } glow(wx, wy + 8, 8, '#2fa8ff', 0.9); ship(pic, wx, wy, 17); }
  },
  laser(t, l, x, y) {
    const col = BEAM[l], T = fr(t / 2.2), n = l > 3 ? 3 : 1, on = l > 3 ? 1 : cl(T * 12) * cl((0.86 - T) * 14), w = (6.5 + l * 1.5) * on * (1 + 0.12 * sin(t * 70)), sw = l > 3 ? t * 2 : sin(t * 2.86) * 0.62;
    for (let k = 0; k < 5; k++) { const bx = 8 + k * 21, by = 12 + rnd(k) * 26, g = Math.atan2(by - y, bx - x) + PI / 2, q = cl((sw + 0.7) * 2 - (g + 0.6) * 1.8); if (l < 4 && (T > 0.86 || sin(t * 2.86 + 0.3) < sin(g / 0.62) || on < 0.2)) bogey(bx, by + sin(t * 4 + k) * 2, PI / 2, 10); else boom(bx, by, 15, fr(t * 1.7 + k * 0.23), col); }
    for (let b = 0; b < n; b++) {
      const a = -PI / 2 + sw + b * 2 * PI / n, L = 190, ex = x + cos(a) * L, ey = y + sin(a) * L; if (w < 0.2) break;
      path([[x, y], [ex, ey]], w * 3.6, col, 0.16); path([[x, y], [ex, ey]], w * 2, col, 0.4); path([[x, y], [ex, ey]], w * 1.2, col, 0.95); path([[x, y], [ex, ey]], w * 0.5, '#fff', 1);
      for (let j = 0; j < 12; j++) { const q = fr(t * 2.3 + j / 12) * 130, o = (rnd(j + (t * 14 | 0)) - 0.5) * w * 3.4; glow(x + cos(a) * q - sin(a) * o, y + sin(a) * q + cos(a) * o, 3, col); }
    }
    glow(x, y - 4, 24 * on + 8 * (1 - on) * cl(T > 0.86 ? (T - 0.86) * 8 : 0), col);
  },
  emp(t, l, x, y) {
    const n = [4, 5, 6, 8, 11][l], T = fr(t / 1.05), fl = t * 26 | 0, tg = Array.from({ length: n }, (_, i) => { const a = -PI / 2 + (i % 2 ? 1 : -1) * (0.25 + i * 0.33), r = 34 + (i % 3) * 8; return [cl(x + cos(a) * r, 8, 92), y + sin(a) * r * 1.05]; });
    tg.forEach(([a, b], i) => { if (T < 0.12 + i * 0.015) bogey(a, b, Math.atan2(y - b, x - a), 10); else boom(a, b, 12, (T - 0.12 - i * 0.015) / 0.6, '#8f6bff'); });
    const al = cl((0.5 - T) * 6) * (T > 0.06 ? 1 : 0); if (al > 0) { let [px, py] = [x, y]; for (const q of [...tg].sort((a, b) => a[0] - b[0])) { const pts = [[px, py]], L = Math.hypot(q[0] - px, q[1] - py); for (let j = 1; j < 6; j++) { const k = j / 6, o = (rnd(j * 3 + fl + q[0]) - 0.5) * L * 0.42; pts.push([px + (q[0] - px) * k - (q[1] - py) / L * o, py + (q[1] - py) * k + (q[0] - px) / L * o]); } pts.push(q); hot(pts, 1.5, '#7a5bff', al); [px, py] = q; } }
    const k = fr(t / 1.05); c.globalAlpha = (1 - k) * 0.9; c.strokeStyle = '#7fa0ff'; c.lineWidth = 5 * (1 - k); c.beginPath(); c.arc(x, y, 8 + k * 78, 0, 7); c.stroke(); c.globalAlpha = 1; glow(x, y, 30 * (1 - k), '#8f7bff');
  },
  mine(t, l, x, y, pic, H) {
    const T = fr(t / 1.7), n = [1, 2, 2, 3, 4][l], k = T / 0.36;
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2), bx = x + o * 26 * cl(k), by = y + 12 + (H * 0.42 + (i % 2) * 6) * cl(k);
      if (T < 0.36) { glow(bx, by, 6 + 3 * sin(t * 40), '#ff3a24'); c.globalCompositeOperation = 'source-over'; IC.draw(c, 'mine', bx, by, 11, '#ffd9d0'); c.globalCompositeOperation = 'lighter'; }
      else { boom(bx, by, 30 + l * 3, (T - 0.36) / 0.55, '#ff5a1a'); for (let j = 0; j < 4 + l; j++) { const a = j * 1.5 + i, r = 24 + l * 2; boom(bx + cos(a) * r, by + sin(a) * r * 0.8, 15, (T - 0.42 - j * 0.035) / 0.4, '#ff8a1f'); } }
    }
    if (T < 0.36) for (let i = 0; i < 4; i++) bogey(x + (i - 1.5) * 16, y + H * 0.62 + (i % 2) * 8 - T * 24, -PI / 2, 10);
  },
  burn(t, l, x, y, pic, H) {
    const L = H * (0.46 + l * 0.04), w = 0.34 + l * 0.05, a1 = l > 3 ? '#5a7bff' : '#ff5a0a', a2 = l > 3 ? '#b0c4ff' : '#ffc04a';
    for (let i = 0; i < 3; i++) { const q = fr(t * 0.8 + i / 3), bx = x + (i - 1) * 20, by = y + H * 0.66 - q * H * 0.3; if (q < 0.55) bogey(bx, by, -PI / 2, 10); else boom(bx, y + H * 0.66 - 0.55 * H * 0.3, 15, (q - 0.55) / 0.45, a1); }
    for (let i = 0; i < 46; i++) { const q = fr(t * 1.5 + rnd(i)), a = PI / 2 + (rnd(i + 50) - 0.5) * 2 * w + sin(t * 9 + i) * 0.04, d = 10 + q * L; glow(x + cos(a) * d, y + sin(a) * d, 5 + q * 15, q < 0.35 ? a2 : a1, (1 - q) * 0.75); }
    hot([[x, y + 9], [x, y + 9 + L * 0.5]], 2.6 + sin(t * 50) * 0.5, a1);
  },
};
const ship = (pic, x, y, s, roll = 0) => { if (!pic) return; c.save(); c.globalCompositeOperation = 'source-over'; c.translate(x, y); c.rotate(roll); c.drawImage(pic, -s / 2, -s / 2, s, s); c.restore(); c.globalCompositeOperation = 'lighter'; };

// ctx is sized w×h in pixels. o: {id, l, kind}. Wide panels are drawn lying down, flying to the right.
export const draw = (ctx, w, h, o, t, pic) => {
  c = ctx; const lie = w > h * 1.15, a = lie ? h : w, b = lie ? w : h, s = a / 100, H = b / s, f = D[o.id], col = COL[o.id] || o.col;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = '#07070d'; c.fillRect(0, 0, w, h);
  if (lie) c.transform(0, 1, -1, 0, w, 0); c.scale(s, s); c.lineCap = c.lineJoin = 'round'; c.globalCompositeOperation = 'lighter';
  c.globalAlpha = 0.5; glow(50, H * 0.52, 78, col, 0.2);
  for (let i = 0; i < 16; i++) { const q = fr(t * (1.1 + rnd(i) * 1.4) + rnd(i + 9)), x = rnd(i + 30) * 100; path([[x, q * H * 1.2 - 20], [x, q * H * 1.2 - 4]], 0.5, col, 0.35); }
  if (f) {
    const top = o.id === 'mine' || o.id === 'burn', mid = o.id === 'flare' || o.id === 'emp' || (o.id === 'laser' && o.l > 3), x = 50 + sin(t * 1.9) * 2, y = H * ((top ? 0.2 : mid ? 0.47 : 0.66) - (lie ? (top ? 0.06 : 0.1) : 0)); // lying down: leave the left side to the name
    c.save(); const k = Math.max(0, sin(t * 31)) * 0.5; c.translate(k, -k); if (o.id === 'burn' || o.id === 'mine') { f(t, o.l, x, y, pic, H); ship(pic, x, y, 30, sin(t * 1.9) * 0.1); } else { f(t, o.l, x, y, pic, H); glow(x, y + 13, 9, '#ff9a4a', 0.8); ship(pic, x, y, 30, sin(t * 1.9) * 0.1); } c.restore();
  } else { // a part for the plane: its sign, burning
    const y = H * (lie ? 0.25 : 0.45), k = 1 + 0.05 * sin(t * 7); c.save(); c.translate(50, y); if (lie) c.rotate(-PI / 2);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI + t * 0.7, r = 30 + 4 * sin(t * 5 + i); path([[cos(a) * r, sin(a) * r], [cos(a) * (r + 14), sin(a) * (r + 14)]], 1.2, col, 0.7); }
    glow(0, 0, 46 * k, col, 0.65); c.globalCompositeOperation = 'source-over'; if (o.pair) { IC.draw(c, o.pair[0], -16, -7, 34 * k, '#7dffc4'); IC.draw(c, o.pair[1], 19, 13, 26, '#ff5f7a'); } else IC.draw(c, o.id, 0, 0, 40 * k, '#fff'); c.restore();
  }
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
};
