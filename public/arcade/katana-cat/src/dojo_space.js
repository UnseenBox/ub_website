// Katana Cat - SPACE DOJO ("Celestial Peak"): a stone dojo floating above the clouds at the edge of space. Classic script; registers with KC.Dojos.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const hex = KC.hex;

  const STAR_DIM = hex('#4a4468');
  const STAR_MID = hex('#7a72a8');
  const STAR_HI = hex('#b8aee0');
  const RING = hex('#b0a0e0');
  const RING_FAR = hex('#6a5a98');
  const RIM = hex('#8a7ad0');
  const LIT = hex('#4a3a90');

  const CLOUD_FAR = hex('#242244');
  const CLOUD_FAR_LIT = hex('#4a4678');
  const CLOUD_MID = hex('#302c54');
  const CLOUD_MID_LIT = hex('#615a96');
  const CLOUD_NEAR = hex('#1c1a32');
  const CLOUD_NEAR_LIT = hex('#45407a');

  const SPIRES = [
    { cx: 18, topY: 74, seed: 21, side: 0 },
    { cx: 304, topY: 82, seed: 47, side: 1 }
  ];

  // works with either edge order, so smoothstep(280, 220, x) falls off to the right
  function smoothstep(e0, e1, x) {
    const t = KC.clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // a few 1 px cross glints on the brightest stars
  function glints(fb) {
    const spots = [[28, 14], [46, 58], [104, 22], [132, 44], [176, 18],
                   [214, 62], [246, 34], [292, 52], [76, 78], [188, 70]];
    for (const s of spots) {
      const x = s[0], y = s[1];
      KC.pset(fb, x, y, STAR_HI);
      KC.pset(fb, x - 1, y, STAR_DIM);
      KC.pset(fb, x + 1, y, STAR_DIM);
      KC.pset(fb, x, y - 1, STAR_DIM);
      KC.pset(fb, x, y + 1, STAR_DIM);
    }
  }

  // wide faint diagonal nebula: dithered magenta / teal patches, alpha 0.2 - 0.36
  function nebula(fb, h) {
    const mag = hex('#5a2060'), teal = hex('#1a4a5a');
    for (let y = 6; y < 96; y++) {
      for (let x = 0; x < h.W; x++) {
        const centre = 86 - x * 0.27 + Math.sin(x * 0.021) * 5;
        const dist = Math.abs(y - centre);
        if (dist > 24) continue;
        const fall = 1 - dist / 24;
        const dens = fall * (0.55 + 0.45 * Math.sin(x * 0.05 + y * 0.03));
        if (KC.dither(x, y) > dens * 0.55) continue;
        const c = ((x + y * 2) % 9 < 5) ? mag : teal;
        KC.pblend(fb, x, y, c, 0.2 + fall * 0.16);
      }
    }
  }

  // big ringed planet, upper left: dark body, bright right crescent, tilted thin ring
  function planet(fb, h) {
    const cx = 62, cy = 40, r = 22;
    const body = hex('#1a1438'), band = hex('#241c4a');
    const tilt = -0.42, rx = 36, ry = 10;
    const ring = [];
    for (let a = 0; a < Math.PI * 2; a += 0.018) {
      const ca = Math.cos(a), sa = Math.sin(a);
      const ux = rx * ca, uy = ry * sa;
      const x = Math.round(cx + ux * Math.cos(tilt) - uy * Math.sin(tilt));
      const y = Math.round(cy + ux * Math.sin(tilt) + uy * Math.cos(tilt));
      ring.push([x, y]);
    }
    // upper (back) half of the ring: painted first, the body hides its middle section
    for (const p of ring) if (p[1] < cy) KC.pset(fb, p[0], p[1], RING_FAR);
    // planet body with faint bands and a clear crescent on the right limb
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > r * r) continue;
        const bandRow = ((y + Math.floor(dx * 0.3)) % 7 === 0);
        let c = bandRow ? band : body;
        // sphere shading, light from the upper right (manager: makes the crescent read at 1x)
        const nx = dx / r, ny = dy / r, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const k = nx * 0.78 - ny * 0.3 + nz * 0.2;
        if (k > 0.3) {
          const t = Math.round(KC.clamp((k - 0.3) / 0.5, 0, 1) * 4) / 4;    // banded steps, pixel-art style
          c = KC.mix(c, t < 0.75 ? LIT : KC.mix(LIT, RIM, (t - 0.5) * 2), Math.min(1, t * 1.6));
          if (bandRow) c = KC.mix(c, band, 0.2);
        }
        fb.px[y * h.W + x] = c;
      }
    }
    // lower (front) half of the ring: painted over the body, with a thin cast shadow
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i];
      if (p[1] < cy) continue;
      const dx = p[0] - cx, dy = p[1] - cy;
      if (dx * dx + dy * dy <= r * r) KC.pset(fb, p[0], p[1] - 1, hex('#100c28'));
      KC.pset(fb, p[0], p[1], RING);
      if (i % 3 === 0) KC.pset(fb, p[0], p[1] + 1, RING_FAR);
    }
    // small pale moon, upper right
    h.disc(fb, 274, 26, 5, '#6a6490');
    h.disc(fb, 274, 26, 3, '#9a92c0');
    KC.pset(fb, 272, 24, STAR_HI);
  }

  // one round puff: filled disc with a 1-2 px lighter upper-left rim (planet side)
  function puff(fb, h, cx, cy, r, body, lit) {
    const r2 = r * r;
    for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx;
      if (x < 0 || x >= h.W) continue;
      const half = Math.sqrt(Math.max(0, r2 - dx * dx));
      const yTop = Math.round(cy - half);
      const yBot = Math.round(cy + half);
      for (let y = Math.max(0, yTop); y <= Math.min(h.GY - 1, yBot); y++) {
        const onTop = (y - yTop) < 2 && dx <= 2;
        fb.px[y * h.W + x] = onTop ? lit : body;
      }
    }
  }

  function puffLayer(fb, h, count, yBase, yJitter, rMin, rMax, body, lit, seed) {
    const r = h.rng(seed);
    for (let i = 0; i < count; i++) {
      const cx = Math.round((i + 0.5) * h.W / count + (r() - 0.5) * 12);
      const cy = yBase + Math.round((r() - 0.5) * yJitter);
      const rad = rMin + Math.round(r() * (rMax - rMin));
      puff(fb, h, cx, cy, rad, body, lit);
    }
  }

  // three overlapping banks of round puffs; the play band is darkened by a smooth column factor
  function clouds(fb, h) {
    puffLayer(fb, h, 17, 120, 6, 6, 10, CLOUD_FAR, CLOUD_FAR_LIT, 311);
    puffLayer(fb, h, 15, 132, 6, 10, 13, CLOUD_MID, CLOUD_MID_LIT, 577);
    puffLayer(fb, h, 16, 144, 4, 13, 16, CLOUD_NEAR, CLOUD_NEAR_LIT, 853);
    const k = new Float32Array(h.W);
    for (let x = 0; x < h.W; x++) {
      k[x] = 1 - 0.45 * smoothstep(40, 100, x) * smoothstep(280, 220, x);
    }
    for (let y = 95; y < h.GY; y++) {
      const row = y * h.W;
      for (let x = 0; x < h.W; x++) fb.px[row + x] = KC.shade(fb.px[row + x], k[x]);
    }
  }

  // jagged rock profile: narrow at the top, three shelves that jut out and step back in
  function spireProfile(t, total, seed, maxW) {
    const f = t / total;
    let w = 5 + f * (maxW - 5) + Math.sin(f * 21 + seed) * 1.3 + Math.sin(f * 47 + seed * 2) * 0.7;
    let ledge = false;
    for (const p of [0.18, 0.44, 0.70]) {
      const d = f - p;
      if (d >= -0.04 && d <= 0.02) { w += 7; ledge = true; }
      else if (d > 0.02 && d <= 0.075) w -= 3;
    }
    return { w: KC.clamp(w, 4, maxW), ledge: ledge };
  }

  // curved shrine roof: it sags in the middle and the eaves curl up at both ends
  function roofTier(fb, cx, baseY, halfSpan, curl, c, top, tip) {
    for (let dx = -halfSpan; dx <= halfSpan; dx++) {
      const norm = Math.abs(dx) / halfSpan;
      const y = baseY - Math.round(curl * norm * norm);
      const x = cx + dx;
      KC.pset(fb, x, y, top);
      KC.pset(fb, x, y + 1, c);
      if (Math.abs(dx) === halfSpan) KC.pset(fb, x, y - 1, tip);
    }
  }

  function spire(fb, h, sp) {
    const r = h.rng(sp.seed);
    const cx = sp.cx, topY = sp.topY, side = sp.side;
    const maxW = side ? 30 : 36;
    const total = h.GY - topY;
    const rock = hex('#1a1428'), facet = hex('#241c38'), rim = hex('#6a5aa0');
    const shelf = hex('#3a3058');
    for (let t = 0, y = topY; y < h.GY; t++, y++) {
      const pr = spireProfile(t, total, sp.seed, maxW);
      const hw = Math.round(pr.w);
      let left = cx - hw, right = cx + hw;
      if (side) right = Math.min(h.W - 1, right); else left = Math.max(0, left);
      KC.rect(fb, left, y, right - left + 1, 1, rock);
      for (let k = 0; k < 3; k++) KC.pset(fb, left + ((r() * (right - left)) | 0), y, facet);
      if (pr.ledge) KC.rect(fb, left, y, right - left + 1, 1, shelf);
      const edgeX = side ? left : right;
      KC.pset(fb, edgeX, y, rim);
      if (t % 9 === 0) KC.pset(fb, edgeX + (side ? 1 : -1), y, shelf);
    }
    // stone platform and a two-tier shrine with upturned eaves
    KC.rect(fb, cx - 10, topY - 2, 20, 2, hex('#2a2240'));
    KC.rect(fb, cx - 11, topY - 3, 22, 1, rim);
    KC.rect(fb, cx - 4, topY - 7, 8, 4, hex('#221a34'));
    roofTier(fb, cx, topY - 8, 10, 3, hex('#241c38'), hex('#4a4068'), rim);
    KC.rect(fb, cx - 3, topY - 10, 6, 2, hex('#221a34'));
    roofTier(fb, cx, topY - 11, 7, 2, hex('#241c38'), hex('#4a4068'), rim);
    KC.pset(fb, cx, topY - 13, hex('#3a3058'));
    KC.pset(fb, cx, topY - 14, rim);
    // one small violet lantern; its soft halo pulses in paintAnimated
    KC.rect(fb, cx - 1, topY - 6, 2, 2, hex('#c8a0ff'));
  }

  KC.Dojos.add('space', {
    paintStatic: function (fb, h) {
      // deep space fading to indigo, with a thin violet glow just above the cloud line
      h.gradient(fb, 0, h.GY, [
        [0, '#05040e'], [0.5, '#0e0a24'], [0.72, '#1a1040'],
        [0.78, '#3a2060'], [1, '#1a1040']
      ]);
      nebula(fb, h);
      // many stars in three brightnesses
      h.stars(fb, 11, 110, 116, ['#3a3458', '#4a4468']);
      h.stars(fb, 23, 70, 108, ['#6a6298']);
      h.stars(fb, 37, 34, 96, ['#9a90c8', '#b8aee0']);
      glints(fb);
      planet(fb, h);

      // three cloud banks and the two framing spires
      clouds(fb, h);
      for (const sp of SPIRES) spire(fb, h, sp);

      // polished dark stone floor: faint star reflections, low-contrast engraved rune
      h.ground(fb, 13, '#4a4470', '#18142a', '#24203a');
      const rr = h.rng(91);
      for (let i = 0; i < 22; i++) {
        const x = (rr() * h.W) | 0, y = h.GY + 2 + ((rr() * 10) | 0);
        KC.pset(fb, x, y, i % 3 === 0 ? STAR_DIM : hex('#302a50'));
      }
      const ink = hex('#2a2448');
      for (let a = 0; a < Math.PI * 2; a += 0.05) {
        KC.pset(fb, Math.round(160 + Math.cos(a) * 13), h.GY + 13 + Math.round(Math.sin(a) * 9), ink);
      }
      KC.line(fb, 148, h.GY + 13, 172, h.GY + 13, ink);
      KC.line(fb, 160, h.GY + 4, 160, h.GY + 22, ink);
      KC.line(fb, 152, h.GY + 8, 168, h.GY + 18, ink);
      KC.line(fb, 168, h.GY + 8, 152, h.GY + 18, ink);
    },

    paintAnimated: function (fb, t, heat, h) {
      // twinkling stars, all in the upper sky
      for (let i = 0; i < 34; i++) {
        const x = 6 + ((i * 79 + 13) % 308);
        const y = 5 + ((i * 43 + 7) % 84);
        const on = Math.sin(t * (1.6 + (i % 5) * 0.4) + i * 1.7);
        if (on > 0.35) {
          KC.pset(fb, x, y, i % 4 === 0 ? STAR_HI : STAR_MID);
          if (on > 0.8 && i % 6 === 0) {
            KC.pset(fb, x - 1, y, STAR_DIM);
            KC.pset(fb, x + 1, y, STAR_DIM);
          }
        }
      }
      // an occasional shooting star, every ~6 s, crossing the upper sky
      const phase = t % 6;
      if (phase < 0.75) {
        const k = phase / 0.75;
        const fade = Math.sin(k * Math.PI);
        const sx = 250 - k * 180, sy = 14 + k * 46;
        for (let i = 0; i < 9; i++) {
          const a = fade * (1 - i / 9);
          KC.padd(fb, Math.round(sx - i * 2.4), Math.round(sy - i * 0.6), 90 * a, 80 * a, 130 * a);
        }
        KC.pset(fb, Math.round(sx), Math.round(sy), STAR_HI);
      }
      // very slow cloud drift: a few lit cloud-top pixels slide sideways at the edges
      for (let i = 0; i < 10; i++) {
        const bx = i < 5 ? 8 + i * 9 : 266 + (i - 5) * 9;
        const by = 122 + (i % 3) * 2;
        KC.pblend(fb, bx + Math.round(Math.sin(t * 0.16 + i) * 2), by, CLOUD_FAR_LIT, 0.22);
      }
      // one soft halo per shrine lantern, pulsing slowly
      for (const sp of SPIRES) {
        const lx = sp.cx - 1, ly = sp.topY - 6;
        const pulse = 0.55 + 0.45 * Math.sin(t * 0.9 + sp.seed);
        for (let dy = -4; dy <= 4; dy++) {
          for (let dx = -4; dx <= 4; dx++) {
            const d2 = dx * dx + dy * dy;
            if (d2 > 16) continue;
            const f = (1 - Math.sqrt(d2) / 4) * pulse;
            if (f > 0) KC.padd(fb, lx + dx, ly + dy, 30 * f, 20 * f, 60 * f);
          }
        }
      }
    },
  });
})();
