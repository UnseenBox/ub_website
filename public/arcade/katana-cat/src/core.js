// Katana Cat - core: shared namespace, screen constants, framebuffer drawing helpers.
// Classic script (no modules) so index.html runs straight from disk (file://).
// Everything lives on the global object KC.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const KC = root.KC = root.KC || {};

  // ---- Screen ---------------------------------------------------------------
  // The whole game renders into ONE low-res framebuffer of W x H pixels which is
  // then scaled up (nearest neighbour) to the window. 1 framebuffer pixel = 1 game pixel.
  KC.W = 320;
  KC.H = 180;
  KC.GROUND_Y = 150;      // first row of solid ground; the cat stands with feet on y = GROUND_Y - 1
  KC.CAT_X = 160;         // cat centre x

  // ---- Colours --------------------------------------------------------------
  // Framebuffer pixels are Uint32 in ImageData byte order (little endian): 0xAABBGGRR.
  KC.rgb = function (r, g, b) {
    return ((255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
  };
  KC.R = (c) => c & 255;
  KC.G = (c) => (c >>> 8) & 255;
  KC.B = (c) => (c >>> 16) & 255;
  // Linear blend of two packed colours, t in 0..1 (t = 0 -> a, t = 1 -> b).
  KC.mix = function (a, b, t) {
    const it = 1 - t;
    return KC.rgb(KC.R(a) * it + KC.R(b) * t, KC.G(a) * it + KC.G(b) * t, KC.B(a) * it + KC.B(b) * t);
  };
  // Multiply brightness (k > 1 brightens, clamps at 255).
  KC.shade = function (c, k) {
    return KC.rgb(Math.min(255, KC.R(c) * k), Math.min(255, KC.G(c) * k), Math.min(255, KC.B(c) * k));
  };
  // Additive light.
  KC.add = function (c, r, g, b) {
    return KC.rgb(Math.min(255, KC.R(c) + r), Math.min(255, KC.G(c) + g), Math.min(255, KC.B(c) + b));
  };
  KC.hex = function (s) {
    const n = parseInt(s.replace('#', ''), 16);
    return KC.rgb((n >> 16) & 255, (n >> 8) & 255, n & 255);
  };

  // ---- Framebuffer ----------------------------------------------------------
  // fb = { w, h, px: Uint32Array(w*h) }. Index = y * w + x.
  KC.makeFB = function (w, h) {
    return { w: w, h: h, px: new Uint32Array(w * h) };
  };
  KC.pset = function (fb, x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= fb.w || y >= fb.h) return;
    fb.px[y * fb.w + x] = c;
  };
  // Blend colour c over the pixel with opacity a (0..1).
  KC.pblend = function (fb, x, y, c, a) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= fb.w || y >= fb.h) return;
    const i = y * fb.w + x;
    fb.px[i] = KC.mix(fb.px[i], c, a);
  };
  // Additive glow on one pixel.
  KC.padd = function (fb, x, y, r, g, b) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= fb.w || y >= fb.h) return;
    const i = y * fb.w + x;
    fb.px[i] = KC.add(fb.px[i], r, g, b);
  };
  KC.rect = function (fb, x, y, w, h, c) {
    let x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0);
    let x1 = Math.min(fb.w, (x + w) | 0), y1 = Math.min(fb.h, (y + h) | 0);
    for (let yy = y0; yy < y1; yy++) {
      const row = yy * fb.w;
      for (let xx = x0; xx < x1; xx++) fb.px[row + xx] = c;
    }
  };
  // Bresenham line.
  KC.line = function (fb, x0, y0, x1, y1, c) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 2000; guard++) {
      KC.pset(fb, x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  };
  KC.disc = function (fb, cx, cy, r, c) {
    const r2 = r * r;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (x * x + y * y <= r2) KC.pset(fb, cx + x, cy + y, c);
    }
  };

  // ---- Small utilities ------------------------------------------------------
  KC.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  KC.lerp = (a, b, t) => a + (b - a) * t;
  KC.rand = (a, b) => a + Math.random() * (b - a);
  KC.irand = (a, b) => (a + Math.floor(Math.random() * (b - a + 1)));
  KC.chance = (p) => Math.random() < p;
  // 4x4 Bayer matrix (values 0..15) for ordered dithering.
  KC.BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  KC.dither = (x, y) => KC.BAYER4[((y & 3) << 2) | (x & 3)] / 16;
})();
