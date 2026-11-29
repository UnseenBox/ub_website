// Katana Cat - DOJO environments: the backdrop of the home screen and of classic mode (cosmetic only).
// Each dojo = { paintStatic(fb, h), paintAnimated(fb, t, heat, h) } painted into the 320x180 framebuffer.
// The ground is always the row KC.GROUND_Y (150) and below: gameplay debris settles there.
// `h` is the shared helper kit below (seeded RNG, dithered gradients, silhouettes, ground).
// The 'temple' dojo is the original courtyard of src/background.js.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const W = KC.W, H = KC.H, GY = KC.GROUND_Y;
  const hex = KC.hex;

  // ---- helper kit ------------------------------------------------------------------------------------------------
  const h = {
    W: W, H: H, GY: GY, hex: hex,
    // deterministic RNG: const r = h.rng(42); r() -> 0..1
    rng: function (seed) { let s = seed >>> 0 || 1; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; },
    // vertical gradient through colour stops [[t, '#hex'], ...] with ordered dithering, rows y0..y1-1
    gradient: function (fb, y0, y1, stops) {
      const cs = stops.map(([t, c]) => [t, hex(c)]);
      for (let y = y0; y < y1; y++) {
        for (let x = 0; x < W; x++) {
          let t = (y - y0) / Math.max(1, y1 - y0 - 1) + (KC.dither(x, y) - 0.5) * 0.06;
          t = KC.clamp(t, 0, 1);
          let i = 0; while (i < cs.length - 2 && t > cs[i + 1][0]) i++;
          const a = cs[i], b = cs[i + 1];
          const k = KC.clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1);
          fb.px[y * W + x] = KC.mix(a[1], b[1], Math.round(k * 6) / 6);
        }
      }
    },
    // a silhouette ridge: top edge y(x) = base - amp * smooth noise; filled down to `bottom`
    ridge: function (fb, seed, base, amp, scale, color, bottom, rough) {
      const r = h.rng(seed), n = Math.ceil(W / scale) + 3, pts = [];
      for (let i = 0; i < n; i++) pts.push(r());
      const c = hex(color);
      for (let x = 0; x < W; x++) {
        const u = x / scale, i = Math.floor(u), f = u - i, s = f * f * (3 - 2 * f);
        let v = pts[i] * (1 - s) + pts[i + 1] * s;
        if (rough) v += (h.rng(seed + x * 7)() - 0.5) * rough;
        const top = Math.round(base - amp * v);
        for (let y = Math.max(0, top); y < (bottom || GY); y++) fb.px[y * W + x] = c;
      }
    },
    stars: function (fb, seed, n, yMax, colors) {
      const r = h.rng(seed);
      for (let i = 0; i < n; i++) {
        const x = (r() * W) | 0, y = (r() * yMax) | 0;
        fb.px[y * W + x] = hex(colors[(r() * colors.length) | 0]);
      }
    },
    disc: function (fb, cx, cy, rad, color) { KC.disc(fb, cx, cy, rad, hex(color)); },
    rect: function (fb, x, y, w, hh, color) { KC.rect(fb, x, y, w, hh, hex(color)); },
    // ground band from GY down: top line, body colour, a few texture specks
    ground: function (fb, seed, top, body, speck) {
      KC.rect(fb, 0, GY, W, 1, hex(top));
      KC.rect(fb, 0, GY + 1, W, H - GY - 1, hex(body));
      const r = h.rng(seed);
      for (let i = 0; i < 90; i++) KC.pset(fb, (r() * W) | 0, GY + 2 + ((r() * (H - GY - 3)) | 0), hex(speck));
    },
  };

  // ---- ABANDONED YARD (starter): a dusky back alley behind a ruined dojo -------------------------------------------
  const yard = {
    paintStatic: function (fb) {
      h.gradient(fb, 0, GY, [[0, '#0e0c1c'], [0.45, '#2a1f3e'], [0.8, '#4a2e44'], [1, '#5a3a46']]);
      h.stars(fb, 7, 30, 60, ['#8a80aa', '#cfc4ff', '#6a6088']);
      // pale moon behind haze
      h.disc(fb, 248, 30, 9, '#c8b8a8'); h.disc(fb, 251, 28, 7, '#e0d0c0');
      KC.pblend(fb, 244, 32, hex('#a89888'), 0.6);
      // distant rooftops of the town
      h.ridge(fb, 11, 112, 10, 22, '#1e1830', GY);
      const r = h.rng(3);
      for (let x = 0; x < W; x += 18 + ((r() * 14) | 0)) {   // blocky houses with a lit window here and there
        const hw = 12 + ((r() * 10) | 0), top = 98 + ((r() * 12) | 0);
        KC.rect(fb, x, top, hw, GY - top, hex('#181428'));
        KC.rect(fb, x - 2, top, hw + 4, 2, hex('#22183a'));
        if (r() < 0.5) KC.rect(fb, x + 3, top + 6, 2, 3, hex(r() < 0.5 ? '#d89a40' : '#6a5a80'));
      }
      // ruined dojo shed on the left: sagging roof, torn paper door
      KC.rect(fb, 10, 96, 78, 54, hex('#2a1e1a'));
      for (let i = 0; i < 6; i++) KC.rect(fb, 14 + i * 13, 100, 1, 50, hex('#1a1210'));
      for (let x = 4; x < 96; x++) {              // roof, sagging in the middle, a missing tile gap
        const sag = Math.round(Math.sin((x - 4) / 92 * Math.PI) * 3);
        if (x > 52 && x < 58) continue;
        KC.rect(fb, x, 88 + sag, 1, 8, hex(x % 4 === 0 ? '#3a2a34' : '#2e2230'));
        KC.pset(fb, x, 87 + sag, hex('#4a3a48'));
      }
      KC.rect(fb, 30, 112, 26, 38, hex('#c8b898'));   // shoji door
      for (let y = 112; y < 150; y += 6) KC.rect(fb, 30, y, 26, 1, hex('#5a4a3a'));
      for (let x = 30; x < 57; x += 6) KC.rect(fb, x, 112, 1, 38, hex('#5a4a3a'));
      for (const [x, y, w2, h2] of [[36, 118, 6, 7], [44, 131, 7, 5], [33, 140, 5, 6]]) KC.rect(fb, x, y, w2, h2, hex('#1a1210'));   // tears
      KC.rect(fb, 62, 104, 16, 10, hex('#3a2a20')); KC.rect(fb, 64, 106, 12, 6, hex('#140c10')); // broken window
      KC.line(fb, 64, 106, 75, 111, hex('#3a2a20'));
      // broken fence on the right
      for (let x = 212; x < 320; x += 7) {
        const hh = 26 + ((x * 13) % 9) - (x % 3 === 0 ? 8 : 0);
        if ((x / 7 | 0) % 5 === 3) continue;          // missing plank
        KC.rect(fb, x, GY - hh, 5, hh, hex('#3a2a24'));
        KC.rect(fb, x, GY - hh, 5, 1, hex('#4e3a30'));
        KC.pset(fb, x + 2, GY - hh - 1, hex('#3a2a24'));
      }
      KC.rect(fb, 208, GY - 20, 112, 2, hex('#2e2018'));
      // makiwara practice post wrapped in straw
      KC.rect(fb, 262, 112, 4, 38, hex('#6a4a2a'));
      KC.rect(fb, 260, 116, 8, 10, hex('#c8a860'));
      for (let y = 117; y < 126; y += 2) KC.rect(fb, 260, y, 8, 1, hex('#9a7a3a'));
      // crates and a barrel
      KC.rect(fb, 100, 136, 14, 14, hex('#5a3e24')); KC.rect(fb, 100, 136, 14, 1, hex('#7a5a34'));
      KC.line(fb, 100, 136, 113, 149, hex('#3a2814')); KC.line(fb, 113, 136, 100, 149, hex('#3a2814'));
      KC.rect(fb, 114, 142, 9, 8, hex('#4a3420'));
      KC.rect(fb, 192, 134, 12, 16, hex('#3a3040')); for (const y of [137, 146]) KC.rect(fb, 192, y, 12, 1, hex('#5a5068'));
      // weeds along the wall
      const wr = h.rng(21);
      for (let i = 0; i < 40; i++) {
        const x = (wr() * W) | 0, hh = 2 + ((wr() * 5) | 0);
        for (let k = 0; k < hh; k++) KC.pset(fb, x + (k > 2 ? 1 : 0), GY - 1 - k, hex(wr() < 0.5 ? '#2e4a2a' : '#3a5a30'));
      }
      // ground: packed dirt with puddles
      h.ground(fb, 5, '#4a3a34', '#2a2026', '#3a2e30');
      KC.rect(fb, 140, GY + 6, 30, 2, hex('#3a3a58')); KC.rect(fb, 144, GY + 6, 18, 1, hex('#6a6a90'));
      KC.rect(fb, 60, GY + 14, 20, 2, hex('#3a3a58'));
    },
    paintAnimated: function (fb, t) {
      // fireflies drifting over the weeds
      for (let i = 0; i < 7; i++) {
        const x = (40 + i * 41 + Math.sin(t * 0.6 + i * 2.1) * 14) % W;
        const y = 118 + Math.sin(t * 0.9 + i * 1.3) * 12;
        const on = (Math.sin(t * 3 + i * 5) + 1) * 0.5;
        if (on > 0.3) { KC.padd(fb, x, y, 120 * on, 140 * on, 40 * on); KC.padd(fb, x + 1, y, 40 * on, 50 * on, 10 * on); }
      }
      // the torn shoji flaps a little
      const f = Math.round(Math.sin(t * 2.2) * 1.5);
      KC.rect(fb, 44 + f, 131, 2, 4, hex('#c8b898'));
      // lantern glow in a far window
      const g = 0.5 + Math.sin(t * 5) * 0.15 + Math.sin(t * 13) * 0.08;
      KC.padd(fb, 70, 109, 50 * g, 30 * g, 0);
    },
  };

  // ---- TEMPLE COURTYARD: the original classic arena ------------------------------------------------------------
  const temple = {
    paintStatic: function (fb) {
      if (KC.Background) KC.Background.paintStatic(fb); else h.gradient(fb, 0, GY, [[0, '#0b0a1a'], [1, '#2a1f45']]);
      // the old background leaves the floor to the game: give the home screen / thumbnails a stone courtyard floor
      const f = KC.makeFB(W, H);
      h.ground(f, 5, '#6a6080', '#2a2440', '#3a3450');
      for (let i = 0; i < fb.px.length; i++) if ((fb.px[i] >>> 24) !== 255) fb.px[i] = f.px[i] >>> 24 === 255 ? f.px[i] : 0xff140c20;
    },
    paintAnimated: function (fb, t, heat) { if (KC.Background) KC.Background.paintAnimated(fb, t, heat); },
  };

  const D = KC.Dojos = { h: h, list: { yard: yard, temple: temple }, _static: {}, _thumbs: {} };
  // other dojo files register themselves with KC.Dojos.add(id, def)
  D.add = function (id, def) { D.list[id] = def; delete D._static[id]; delete D._thumbs[id]; };
  D.get = function (id) { return D.list[id] || D.list.temple; };
  D.current = function () { return (KC.Save && KC.Save.data && KC.Save.data.equip.dojo) || 'yard'; };
  function staticOf(id) {
    if (!D._static[id]) { const fb = KC.makeFB(W, H); D.get(id).paintStatic(fb, h); D._static[id] = fb; }
    return D._static[id];
  }
  D.paint = function (fb, id, t, heat) {
    id = id || D.current();
    fb.px.set(staticOf(id).px);
    const d = D.get(id);
    if (d.paintAnimated) d.paintAnimated(fb, t, heat || 0, h);
  };
  // small preview (box-filtered) for the menus
  D.drawThumb = function (fb, id, x, y, tw, th) {
    const key = id + ':' + tw + 'x' + th;
    let px = D._thumbs[key];
    if (!px) {
      const src = KC.makeFB(W, H);
      D.paint(src, id, 1.3, 0);
      px = new Uint32Array(tw * th);
      const sx = W / tw, sy = H / th;
      for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
        let r = 0, g = 0, b = 0, n = 0;
        for (let yy = Math.floor(j * sy); yy < Math.floor((j + 1) * sy); yy++) for (let xx = Math.floor(i * sx); xx < Math.floor((i + 1) * sx); xx++) {
          const c = src.px[yy * W + xx]; r += c & 255; g += (c >>> 8) & 255; b += (c >>> 16) & 255; n++;
        }
        px[j * tw + i] = KC.rgb(r / n, g / n, b / n);
      }
      D._thumbs[key] = px;
    }
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) KC.pset(fb, x + i, y + j, px[j * tw + i]);
  };
})();
