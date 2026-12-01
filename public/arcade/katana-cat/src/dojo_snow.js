// Katana Cat - SNOW DOJO (dojo backdrop). Classic script; registers with KC.Dojos.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const hex = KC.hex;

  const FLAKE_WHITE = hex('#ffffff');
  const FLAKE_BLUE = hex('#c8d4f0');
  const GLOW = hex('#ffe0a8');
  const WINDOW = hex('#ffc070');

  // Jagged ridge top: straight slopes between [x,y] anchor points plus +-1 px jitter (no smooth curve).
  function jaggedTop(h, seed, pts) {
    const top = new Array(h.W);
    const r = h.rng(seed);
    for (let x = 0; x < h.W; x++) {
      let i = 0;
      while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
      const a = pts[i], b = pts[i + 1];
      const t = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]);
      top[x] = Math.round(a[1] + (b[1] - a[1]) * t + (r() - 0.5) * 2);
    }
    return top;
  }

  // Fill a mountain silhouette from its top edge down to `bottom`.
  function fillRidge(fb, h, top, color, bottom) {
    const c = hex(color), b = bottom || h.GY;
    for (let x = 0; x < h.W; x++) {
      for (let y = Math.max(0, top[x]); y < b; y++) fb.px[y * h.W + x] = c;
    }
  }

  // Snow cap on one sharp peak: from the apex down `depth` px along both slopes,
  // lit on the left, shaded on the right, with a ragged 1-3 px lower edge.
  function peakCap(fb, h, px, py, depth, top, litColor, shadeColor) {
    const r = h.rng(px * 131 + 17);
    const lit = hex(litColor), shade = hex(shadeColor || litColor);
    const limit = py + depth;
    for (let x = px; x >= 0; x--) {
      if (top[x] > limit + 3) break;
      const bot = limit + ((r() * 4) | 0) - 1;
      for (let y = top[x]; y <= bot; y++) KC.pset(fb, x, y, lit);
    }
    for (let x = px + 1; x < h.W; x++) {
      if (top[x] > limit + 3) break;
      const bot = limit + ((r() * 4) | 0) - 1;
      for (let y = top[x]; y <= bot; y++) KC.pset(fb, x, y, shade);
    }
  }

  // Snow-laden pine: 4-6 stacked triangle tiers (each wider than the one above),
  // dark green with a lighter left edge, 1 px of snow per tier, 2 px trunk.
  function pine(fb, h, cx, base, height, tiers, seed) {
    const r = h.rng(seed);
    const dark = hex('#14281e'), edge = hex('#1e3a2a');
    const snow = hex('#dfe8ff'), trunk = hex('#2a1e18');
    const trunkH = Math.round(height * 0.2);
    KC.rect(fb, cx, base - trunkH, 2, trunkH, trunk);
    const step = height / tiers;
    for (let i = 0; i < tiers; i++) {
      const tTop = Math.round(base - height + i * step);
      const tH = Math.max(3, Math.round(step) + 2);
      const half = Math.max(2, Math.round(2 + (i + 1) * (height * (0.30 + r() * 0.08)) / tiers));
      for (let dy = 0; dy < tH; dy++) {
        const w = Math.max(1, Math.round(half * (dy + 1) / tH));
        KC.rect(fb, cx - w, tTop + dy, 2 * w + 1, 1, dark);
        KC.pset(fb, cx - w, tTop + dy, edge);
      }
      const apex = Math.max(1, Math.round(half * 0.45));
      for (let dx = -apex; dx <= apex; dx++) KC.pset(fb, cx + dx, tTop, snow);
      KC.pset(fb, cx - apex, tTop + 1, snow);
      KC.pset(fb, cx + apex, tTop + 1, snow);
    }
  }

  // Stone toro with a heavy snow cap.
  function lantern(fb, cx, base) {
    KC.rect(fb, cx - 3, base - 3, 7, 3, hex('#3a4050'));
    KC.rect(fb, cx - 2, base - 8, 5, 5, hex('#4a5060'));
    KC.rect(fb, cx - 4, base - 16, 9, 8, hex('#3a4050'));
    KC.rect(fb, cx - 3, base - 15, 7, 6, hex('#5a6070'));
    KC.rect(fb, cx - 2, base - 14, 5, 4, hex('#8a94b8'));
    KC.rect(fb, cx - 6, base - 18, 13, 2, hex('#2a3040'));
    KC.rect(fb, cx - 5, base - 20, 11, 2, hex('#e0e8ff'));
    KC.pset(fb, cx + 2, base - 17, hex('#c8d4f0'));
  }

  // Low soft snow mounds (2-4 px high) along the floor line.
  function drifts(fb, h, seed, x0, x1) {
    const r = h.rng(seed), c = hex('#9aa4c8');
    let x = x0;
    while (x < x1) {
      const w = 4 + ((r() * 5) | 0);
      const mh = 2 + ((r() * 3) | 0);
      for (let dx = 0; dx < w && x + dx < x1; dx++) {
        const hh = Math.max(0, Math.round(mh - Math.abs(dx - (w - 1) / 2) * 0.8));
        if (hh > 0) KC.rect(fb, x + dx, h.GY - hh, 1, hh, c);
      }
      x += w + 1 + ((r() * 3) | 0);
    }
  }

  // Lit paper window with a dark frame and a central mullion.
  function windowAt(fb, wx, wy, ww, wh) {
    KC.rect(fb, wx - 1, wy - 1, ww + 2, wh + 2, hex('#1a1420'));
    KC.rect(fb, wx, wy, ww, wh, WINDOW);
    KC.rect(fb, wx + (ww >> 1), wy, 1, wh, hex('#2a2030'));
    KC.rect(fb, wx, wy + (wh >> 1), ww, 1, hex('#2a2030'));
    KC.pblend(fb, wx + 1, wy + 1, GLOW, 0.4);
  }

  KC.Dojos.add('snow', {
    paintStatic: function (fb, h) {
      const GY = h.GY;

      // deep blue-violet winter night with sparse stars
      h.gradient(fb, 0, GY, [[0, '#0c1028'], [0.55, '#162044'], [1, '#2a3a6a']]);
      h.stars(fb, 31, 28, 76, ['#6a78a0', '#9fb0d8', '#c8d4f0']);

      // cold moon, upper right, with a faint blue halo
      h.disc(fb, 258, 34, 17, '#26345c');
      h.disc(fb, 258, 34, 14, '#37467a');
      h.disc(fb, 258, 34, 11, '#7d90c0');
      h.disc(fb, 258, 34, 9, '#dfe8ff');
      KC.pblend(fb, 255, 31, hex('#a8b8dc'), 0.5);
      KC.pblend(fb, 261, 37, hex('#a8b8dc'), 0.45);
      KC.pblend(fb, 254, 39, hex('#b8c6e8'), 0.35);
      KC.pset(fb, 236, 22, hex('#c8d4f0'));
      KC.pset(fb, 277, 47, hex('#9fb0d8'));

      // back range: 5 sharp triangular peaks (tops rows 55..90, valleys ~row 110)
      const backPts = [
        [0, 110], [26, 74], [58, 110], [96, 58], [132, 110],
        [166, 64], [204, 110], [238, 80], [272, 110], [306, 66], [320, 110]
      ];
      const backTop = jaggedTop(h, 41, backPts);
      fillRidge(fb, h, backTop, '#2a3458');
      const backPeaks = [[26, 74], [96, 58], [166, 64], [238, 80], [306, 66]];
      for (const p of backPeaks) peakCap(fb, h, p[0], p[1], 8, backTop, '#c8d4f0', '#9aa8d0');

      // front range: 4 lower sharp peaks (tops rows 85..105), drawn over the back range
      const frontPts = [
        [0, 118], [36, 100], [78, 118], [126, 86], [172, 118],
        [220, 98], [266, 118], [310, 104], [320, 118]
      ];
      const frontTop = jaggedTop(h, 17, frontPts);
      fillRidge(fb, h, frontTop, '#1a2040');
      const frontPeaks = [[36, 100], [126, 86], [220, 98], [310, 104]];
      for (const p of frontPeaks) peakCap(fb, h, p[0], p[1], 7, frontTop, '#a8b4d8', '#a8b4d8');

      // two pines at the far left, behind the dojo
      pine(fb, h, 4, GY, 30, 5, 7);
      pine(fb, h, 10, GY, 24, 4, 9);

      // left: dojo ~30% bigger, roof ridge at row 92, two lit windows, wooden porch
      KC.rect(fb, 8, 102, 62, GY - 102, hex('#2a2030'));
      for (let x = 12; x < 70; x += 12) KC.rect(fb, x, 102, 2, GY - 102, hex('#1a1420'));
      KC.rect(fb, 8, 102, 62, 2, hex('#3a2c38'));
      for (let x = 2; x <= 76; x++) {
        const d = Math.min(1, Math.abs(x - 39) / 37);
        const ry = Math.round(92 + d * 12);
        const snow = x % 7 === 0 ? 3 : 2;
        KC.rect(fb, x, ry, 1, 5, hex('#241c2c'));
        KC.rect(fb, x, ry - snow, 1, snow + 2, hex('#e0e8ff'));
        if (x % 5 === 0) KC.pset(fb, x, ry - snow - 1, hex('#f0f4ff'));
        if (x % 9 === 4) {
          KC.rect(fb, x, ry + 3, 1, 1 + x % 3, hex('#c8d4f0'));
          KC.pset(fb, x, ry + 3 + 1 + x % 3, hex('#b8c8e8'));
        }
      }
      windowAt(fb, 18, 114, 10, 8);
      windowAt(fb, 50, 120, 6, 6);
      KC.rect(fb, 34, 130, 14, GY - 130, hex('#1a1420'));
      KC.rect(fb, 35, 131, 12, GY - 131, hex('#3a2c38'));
      KC.rect(fb, 40, 131, 1, GY - 131, hex('#1a1420'));
      // wooden porch and steps in front of the door
      KC.rect(fb, 28, GY - 8, 26, 3, hex('#3a2a30'));
      KC.rect(fb, 26, GY - 5, 30, 2, hex('#4a3638'));
      KC.rect(fb, 24, GY - 3, 34, 2, hex('#3a2a30'));
      for (let x = 2; x < 76; x++) KC.rect(fb, x, GY - (2 + x % 3), 1, 2 + x % 3, hex('#d8e2ff'));

      // right: six snowy pines and a stone toro
      const rightPines = [[226, 22, 4], [244, 28, 4], [262, 34, 5], [298, 40, 6], [310, 32, 5], [318, 24, 4]];
      for (const p of rightPines) pine(fb, h, p[0], GY, p[1], p[2], p[0] * 3);
      lantern(fb, 280, GY);

      // snow ground, soft edge drifts, blue shadows, frozen pond at the left
      h.ground(fb, 9, '#b8c4e0', '#7a84b0', '#6a74a0');
      drifts(fb, h, 5, 0, 58);
      drifts(fb, h, 6, 252, 320);
      KC.rect(fb, 20, GY + 3, 70, 7, hex('#9ab0d8'));
      KC.rect(fb, 20, GY + 3, 70, 1, hex('#c8d4f0'));
      KC.rect(fb, 24, GY + 5, 28, 1, hex('#e0e8ff'));
      KC.rect(fb, 58, GY + 8, 20, 1, hex('#c8d4f0'));
      KC.line(fb, 34, GY + 6, 46, GY + 9, hex('#6a74a0'));
      KC.line(fb, 70, GY + 4, 78, GY + 7, hex('#6a74a0'));
    },

    paintAnimated: function (fb, t, heat, h) {
      const W = h.W, GY = h.GY, span = GY + 16;
      for (let i = 0; i < 60; i++) {
        let y = (i * 29.3 + t * (7 + (i % 7) * 2)) % span;
        if (y < 0) y += span;
        let x = (i * 53.7 + 11 + Math.sin(t * 0.9 + i * 1.7) * 10 + t * (0.4 + (i % 3) * 0.25)) % W;
        if (x < 0) x += W;
        KC.pset(fb, x, y, i % 4 === 0 ? FLAKE_WHITE : FLAKE_BLUE);
      }
      const g = 0.5 + Math.sin(t * 5.3) * 0.22 + Math.sin(t * 11.7 + 1.3) * 0.12;
      for (const w of [[18, 114], [50, 120]]) {
        KC.pblend(fb, w[0] + 1, w[1] + 1, GLOW, 0.18 + 0.22 * g);
        KC.pblend(fb, w[0] + 4, w[1] + 3, WINDOW, 0.18 + 0.2 * g);
      }
    },
  });
})();
