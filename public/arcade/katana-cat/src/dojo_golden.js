// Katana Cat - CELESTIAL DOJO (dojo backdrop, reward for the full standard katana collection):
// a golden hall above a sea of clouds at dawn. Classic script; registers with KC.Dojos.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const W = KC.W, H = KC.H, GY = KC.GROUND_Y;
  const X = KC.hex;
  const SUN = [160, 52, 15];
  const smooth = (a, b, x) => { const t = KC.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // 1 at the edges, 0.5 in the middle of the play band: keeps the band behind the cat calm
  const calm = (x) => 1 - 0.5 * smooth(40, 110, x) * smooth(280, 210, x);

  // one layer of round cloud puffs; colours are darkened toward the middle of the screen
  function cloudLayer(fb, h, seed, base, rMin, rMax, body, lit, dark, rimA) {
    const r = h.rng(seed), cb = X(body), cl = X(lit), cd = X(dark);
    let x = -10;
    while (x < W + 10) {
      const rad = rMin + r() * (rMax - rMin), cy = base + r() * 5 - rad * 0.35;
      for (let y = Math.floor(cy - rad); y < GY; y++) {
        const dy = y - cy, half = dy < 0 ? Math.sqrt(Math.max(0, rad * rad - dy * dy)) : rad;
        for (let px = Math.floor(x - half); px <= x + half; px++) {
          if (px < 0 || px >= W || y < 0) continue;
          const k = calm(px);
          const edge = dy < -rad * 0.45 && Math.hypot(px - x, dy) > rad - 1.5 && px < x + rad * 0.3;
          let c = edge ? KC.mix(cb, cl, rimA) : cb;
          c = KC.mix(cd, c, k);
          const fade = KC.clamp((y - base) / (GY - base), 0, 1);        // darker toward the floor
          fb.px[y * W + px] = KC.mix(c, cd, Math.round(fade * 4) / 6);
        }
      }
      x += rad * (1.1 + r() * 0.6);
    }
  }

  // a tiered pagoda hall standing on the floor (x0 = left edge, w = width), mirrored for the right side
  function pagoda(fb, x0, w, flip) {
    const wood = X('#2a0e16'), wood2 = X('#3a1620'), gold = X('#d89a34'), goldHi = X('#ffe08a'), roof = X('#1a0810');
    const px = (x) => (flip ? W - 1 - x : x);
    const hline = (xa, xb, y, c) => { for (let x = xa; x <= xb; x++) KC.pset(fb, px(x), y, c); };
    // body
    for (let y = 104; y < GY; y++) hline(x0 + 6, x0 + w - 6, y, wood);
    for (let y = 104; y < GY; y += 1) { KC.pset(fb, px(x0 + 6), y, gold); KC.pset(fb, px(x0 + w - 6), y, wood2); }
    // lit lattice windows (warm, small) and pillars
    for (let i = 0; i < 3; i++) {
      const wx = x0 + 11 + i * ((w - 22) / 3) | 0;
      for (let y = 116; y < 128; y++) hline(wx, wx + 6, y, (y + wx) % 3 === 0 ? X('#8a4a1a') : X('#c8782a'));
      hline(wx - 1, wx + 7, 115, gold);
    }
    for (let y = 104; y < GY; y++) { KC.pset(fb, px(x0 + 9), y, wood2); KC.pset(fb, px(x0 + w - 9), y, wood2); }
    // three roof tiers with curling golden eaves
    const tiers = [[100, w + 6, 6], [74, w - 6, 5], [52, w - 18, 5]];
    tiers.forEach(([ty, tw, th], i) => {
      const cx = x0 + w / 2, l = Math.round(cx - tw / 2), rgt = Math.round(cx + tw / 2);
      for (let k = 0; k < th; k++) hline(l + (th - k), rgt - (th - k), ty - th + k, roof);
      hline(l, rgt, ty, gold);
      hline(l + 2, rgt - 2, ty - th, goldHi);
      KC.pset(fb, px(l - 1), ty - 1, gold); KC.pset(fb, px(l - 2), ty - 2, goldHi);     // eave tips curl up
      KC.pset(fb, px(rgt + 1), ty - 1, gold); KC.pset(fb, px(rgt + 2), ty - 2, goldHi);
      if (i < 2) {   // wall between tiers
        const nt = tiers[i + 1], wl = Math.round(cx - nt[1] / 2) + 4, wr = Math.round(cx + nt[1] / 2) - 4;
        for (let y = nt[0] + 1; y < ty - th; y++) hline(wl, wr, y, wood);
        for (let y = nt[0] + 3; y < ty - th - 1; y++) if (y % 4 === 0) hline(wl + 3, wr - 3, y, X('#6a3218'));
      }
    });
    // golden finial
    const fx = Math.round(x0 + w / 2);
    for (let y = 36; y < 47; y++) KC.pset(fb, px(fx), y, y % 3 ? gold : goldHi);
    KC.pset(fb, px(fx - 1), 40, gold); KC.pset(fb, px(fx + 1), 40, gold);
  }

  KC.Dojos.add('golden', {
    paintStatic: function (fb, h) {
      // dawn above the clouds: deep violet -> plum -> warm gold at the cloud line
      h.gradient(fb, 0, 112, [[0, '#100820'], [0.35, '#2e1238'], [0.62, '#6a2440'], [0.85, '#b4502e'], [1, '#e08a3a']]);
      h.stars(fb, 41, 26, 36, ['#6a5080', '#a890c0', '#e0c8f0']);
      // the sun: soft halo, gold disc, a pale core
      const [sx, sy, sr] = SUN;
      for (let y = sy - 40; y < sy + 40; y++) for (let x = sx - 52; x < sx + 52; x++) {
        const d = Math.hypot(x - sx, (y - sy) * 1.15) / 48;
        if (d < 1 && d * 48 > sr) KC.padd(fb, x, y, 70 * (1 - d) * (1 - d), 40 * (1 - d) * (1 - d), 8 * (1 - d));
      }
      KC.disc(fb, sx, sy, sr, X('#ffc04a'));
      KC.disc(fb, sx - 1, sy - 1, sr - 3, X('#ffd878'));
      KC.disc(fb, sx - 3, sy - 3, sr - 9, X('#fff0c0'));
      // faint sun rays
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2 + 0.1;
        for (let d = sr + 4; d < sr + 30 + (i % 3) * 10; d++) {
          const x = Math.round(sx + Math.cos(a) * d), y = Math.round(sy + Math.sin(a) * d * 0.9);
          if (y < 92) KC.pblend(fb, x, y, X('#ffd878'), 0.16 * (1 - (d - sr) / 50));
        }
      }
      // three cloud layers, far to near
      cloudLayer(fb, h, 5, 100, 5, 9, '#a04a44', '#f0a050', '#3a1a28', 1);
      cloudLayer(fb, h, 9, 114, 8, 13, '#6a2c3a', '#d07a44', '#2a1220', 0.6);
      cloudLayer(fb, h, 13, 132, 10, 16, '#3e1a2a', '#8a4436', '#1e0c18', 0.35);
      // golden pagodas at both edges
      pagoda(fb, 0, 56, false);
      pagoda(fb, 0, 56, true);
      // floor: dark lacquered wood, gold inlay, the sun reflected as a faint streak
      h.ground(fb, 77, '#e0a040', '#2a1014', '#3a1a1c');
      KC.rect(fb, 0, GY + 1, W, 1, X('#6a3018'));
      KC.rect(fb, 0, GY + 5, W, 1, X('#7a4a1c'));
      for (let x = 8; x < W; x += 26) KC.rect(fb, x, GY + 6, 1, H - GY - 6, X('#22090e'));
      for (let y = GY + 7; y < H; y++) {
        const k = (1 - (y - GY - 7) / (H - GY - 7)) * 0.22;
        for (let x = 150; x < 171; x++) KC.pblend(fb, x, y, X('#ffc04a'), k * (1 - Math.abs(x - 160) / 11));
      }
      // railing posts with gold caps at the edges of the floor
      for (const x of [62, 82, 238, 258]) {
        KC.rect(fb, x, GY - 12, 2, 12, X('#2a0e16'));
        KC.rect(fb, x - 1, GY - 13, 4, 1, X('#d89a34'));
      }
      KC.rect(fb, 60, GY - 8, 25, 1, X('#4a1c1a')); KC.rect(fb, 236, GY - 8, 25, 1, X('#4a1c1a'));
    },
    paintAnimated: function (fb, t) {
      // golden motes drifting up (kept out of the play band)
      for (let i = 0; i < 34; i++) {
        const life = ((t * (0.05 + (i % 5) * 0.012)) + i * 0.173) % 1;
        const x = ((i * 97) % W) + Math.sin(t * 0.9 + i) * 6;
        const y = GY - life * 140;
        if (x > 60 && x < 260 && y > 92) continue;
        const k = Math.sin(life * Math.PI);
        KC.padd(fb, x, y, 150 * k, 110 * k, 30 * k);
      }
      // the sun breathes, the hall windows flicker
      const p = 0.5 + Math.sin(t * 1.4) * 0.5;
      for (let a = 0; a < 24; a++) {
        const ang = a / 24 * Math.PI * 2 + t * 0.05;
        KC.padd(fb, SUN[0] + Math.cos(ang) * (SUN[2] + 2), SUN[1] + Math.sin(ang) * (SUN[2] + 2), 40 * p, 26 * p, 0);
      }
      for (const x of [12, 41, 307, 278]) if (Math.sin(t * 7 + x) > 0.6) KC.padd(fb, x, 121, 40, 20, 0);
    },
  });
})();
