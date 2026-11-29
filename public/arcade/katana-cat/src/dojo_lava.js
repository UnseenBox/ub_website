// Katana Cat - LAVA DOJO (dojo backdrop): a volcanic fortress at night. Classic script; registers with KC.Dojos.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const W = KC.W, GY = KC.GROUND_Y;
  const X = KC.hex;
  // volcano: peak around x 104, crater rim rows 46..50, foot at the floor
  const CRATER = [92, 118], RIM = 48;
  function slope(x) {          // top y of the volcano at column x (null = no volcano)
    if (x < -40 || x > 250) return null;
    if (x >= CRATER[0] && x <= CRATER[1]) return RIM + (x > 98 && x < 112 ? 2 : 0);
    const d = x < CRATER[0] ? CRATER[0] - x : x - CRATER[1];
    // concave flanks that flatten toward the foot
    return Math.round(RIM + d * 0.62 + d * d * 0.0016);
  }
  // lava stream: from the crater lip down the left flank to a pool at the left edge
  function streamX(y) { return Math.round(CRATER[0] + 2 - (y - RIM) * 0.55 - Math.sin((y - RIM) * 0.09) * 5); }

  KC.Dojos.add('lava', {
    paintStatic: function (fb, h) {
      h.gradient(fb, 0, GY, [[0, '#0c0610'], [0.35, '#24101a'], [0.7, '#4a1a18'], [1, '#6a2414']]);
      // smoke bands
      const sr = h.rng(9);
      for (let b = 0; b < 3; b++) {
        const y0 = 14 + b * 15;
        for (let x = 0; x < W; x++) {
          const th = 2 + Math.round(2 * Math.sin(x * 0.03 + b * 2) + sr());
          for (let k = 0; k < th; k++) KC.pblend(fb, x, y0 + k + Math.round(Math.sin(x * 0.02 + b) * 4), X('#1a0a12'), 0.55);
        }
      }
      // distant ridge
      h.ridge(fb, 31, 128, 18, 30, '#2a1016', GY);
      // the volcano
      for (let x = 0; x < W; x++) {
        const top = slope(x);
        if (top === null) continue;
        for (let y = Math.max(0, top); y < GY; y++) {
          const hsh = ((x * 73856093) ^ (y * 19349663)) >>> 0, rel = (y - top) / Math.max(1, GY - top);
          const shade = hsh % 17 === 0 ? '#2a1218' : (x > 105 && rel < 0.5 && hsh % 5 === 0 ? '#24101a' : '#1e0c12');
          fb.px[y * W + x] = X(shade);
        }
        fb.px[top * W + x] = X('#3a1a1a');            // rim light on the edge
        if (x > CRATER[1]) fb.px[(top + 1) * W + x] = X('#2e1418');
      }
      // rock strata lines on the flanks
      const lr = h.rng(5);
      for (let i = 0; i < 26; i++) {
        const x = 20 + ((lr() * 200) | 0), y = slope(x);
        if (y === null) continue;
        const yy = y + 6 + ((lr() * 60) | 0);
        if (yy < GY - 2) KC.line(fb, x, yy, x + 4 + ((lr() * 8) | 0), yy + 1, X('#2e141a'));
      }
      // crater glow
      for (let x = CRATER[0] + 2; x <= CRATER[1] - 2; x++) {
        fb.px[(RIM + 1) * W + x] = X('#ffd040'); fb.px[(RIM + 2) * W + x] = X('#ff7a1a'); fb.px[(RIM + 3) * W + x] = X('#c83a10');
      }
      for (let y = RIM - 10; y < RIM; y++) for (let x = CRATER[0] - 6; x <= CRATER[1] + 6; x++) {
        const d = Math.hypot((x - 105) / 20, (y - RIM) / 9);
        if (d < 1) KC.padd(fb, x, y, 90 * (1 - d), 30 * (1 - d), 0);
      }
      // the lava stream down the left flank (stays left of the calm play band)
      for (let y = RIM + 3; y < GY; y++) {
        const x = streamX(y);
        if (x < -2) break;
        const w = 2 + (y > 100 ? 1 : 0);
        for (let k = 0; k < w; k++) KC.pset(fb, x + k, y, X(k === 1 ? '#ffd040' : '#ff5a10'));
        KC.pblend(fb, x - 1, y, X('#ff5a10'), 0.35); KC.pblend(fb, x + w, y, X('#ff5a10'), 0.35);
      }
      // black cliffs at both edges with glowing cracks
      for (const side of [0, 1]) {
        const cr = h.rng(side ? 77 : 66);
        for (let y = 20; y < GY; y++) {
          const w = Math.round(10 + (y - 20) * 0.12 + Math.sin(y * 0.15) * 3 + cr() * 2);
          const x0 = side ? W - w : 0;
          KC.rect(fb, x0, y, w, 1, X('#120a0c'));
          KC.pset(fb, side ? x0 : x0 + w - 1, y, X('#24121a'));
        }
        let x = side ? W - 6 : 5, y = 40;
        for (let i = 0; i < 14; i++) {
          const nx = x + (cr() < 0.5 ? -1 : 1), ny = y + 3 + ((cr() * 4) | 0);
          KC.line(fb, x, y, nx, ny, X('#ff4a10'));
          x = nx; y = ny;
        }
      }
      // stone torii gate on the right with a red rim light
      const gx0 = 238, gx1 = 286;
      KC.rect(fb, gx0 + 4, 104, 5, 46, X('#2a1418')); KC.rect(fb, gx1 - 9, 104, 5, 46, X('#2a1418'));
      KC.rect(fb, gx0 + 4, 104, 1, 46, X('#8a2a14')); KC.rect(fb, gx1 - 9, 104, 1, 46, X('#8a2a14'));
      KC.rect(fb, gx0 - 2, 100, gx1 - gx0 + 4, 4, X('#2a1418'));
      KC.rect(fb, gx0 - 4, 96, gx1 - gx0 + 8, 4, X('#341820'));
      KC.rect(fb, gx0 - 4, 96, gx1 - gx0 + 8, 1, X('#8a2a14'));
      KC.rect(fb, gx0 - 6, 95, 3, 2, X('#341820')); KC.rect(fb, gx1 + 3, 95, 3, 2, X('#341820'));
      KC.rect(fb, gx0 + 2, 110, gx1 - gx0 - 4, 3, X('#2a1418'));
      KC.rect(fb, (gx0 + gx1) / 2 - 3, 103, 6, 7, X('#1a0c10'));
      // ground: basalt with glowing cracks, lava pools at the edges
      h.ground(fb, 13, '#3a2420', '#1a1014', '#2a1a1c');
      const gr = h.rng(19);
      for (let i = 0; i < 9; i++) {
        let x = (gr() * W) | 0, y = GY + 2 + ((gr() * 10) | 0);
        for (let k = 0; k < 5; k++) { const nx = x + 2 + ((gr() * 3) | 0), ny = y + ((gr() * 3) | 0) - 1; KC.line(fb, x, y, nx, ny, X(x > 60 && x < 260 ? '#5a1a10' : '#c83a10')); x = nx; y = ny; }
      }
      for (const [px, pw] of [[2, 40], [278, 40]]) {
        for (let y = GY + 3; y < GY + 12; y++) {
          const inset = Math.abs(y - (GY + 7)) * 2;
          KC.rect(fb, px + inset, y, pw - inset * 2, 1, X(y < GY + 5 ? '#ffd040' : '#ff6a1a'));
        }
      }
    },
    paintAnimated: function (fb, t) {
      // rising embers
      for (let i = 0; i < 40; i++) {
        const sp = 14 + (i % 7) * 4;
        const life = ((t * sp / 140) + i * 0.137) % 1;
        const baseX = i % 3 === 0 ? 105 + ((i * 37) % 26) - 13 : (i * 83) % W;
        const x = baseX + Math.sin(t * 1.3 + i) * 5 + life * (i % 2 ? 10 : -10);
        const y = (i % 3 === 0 ? RIM : GY + 4) - life * (i % 3 === 0 ? 50 : 120);
        const k = 1 - life;
        if (x > 70 && x < 250 && y > 95 && y < GY) continue;       // keep the play band calm
        KC.padd(fb, x, y, 200 * k, 90 * k, 10 * k);
      }
      // the lava stream and the pools pulse
      const p = 0.5 + Math.sin(t * 2.2) * 0.5;
      for (let y = RIM + 3 + ((t * 30) | 0) % 12; y < GY; y += 12) {
        const x = streamX(y);
        if (x < 0) break;
        KC.padd(fb, x + 1, y, 60, 50, 20);
      }
      for (const px of [10, 290]) KC.padd(fb, px + ((t * 7) | 0) % 20, GY + 5, 40 * p, 30 * p, 0);
      for (let x = CRATER[0] + 3; x < CRATER[1] - 2; x += 3) KC.padd(fb, x, RIM + 1, 40 * p, 20 * p, 0);
    },
  });
})();
