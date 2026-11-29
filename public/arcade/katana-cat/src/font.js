// Katana Cat - tiny 3x5 pixel font drawn straight into the framebuffer.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  // each glyph: 5 rows of 3 bits (MSB = left)
  const G = {
    'A': [2, 5, 7, 5, 5], 'B': [6, 5, 6, 5, 6], 'C': [3, 4, 4, 4, 3], 'D': [6, 5, 5, 5, 6], 'E': [7, 4, 6, 4, 7],
    'F': [7, 4, 6, 4, 4], 'G': [3, 4, 5, 5, 3], 'H': [5, 5, 7, 5, 5], 'I': [7, 2, 2, 2, 7], 'J': [1, 1, 1, 5, 2],
    'K': [5, 5, 6, 5, 5], 'L': [4, 4, 4, 4, 7], 'M': [5, 7, 7, 5, 5], 'N': [6, 5, 5, 5, 5], 'O': [2, 5, 5, 5, 2],
    'P': [6, 5, 6, 4, 4], 'Q': [2, 5, 5, 6, 3], 'R': [6, 5, 6, 5, 5], 'S': [3, 4, 2, 1, 6], 'T': [7, 2, 2, 2, 2],
    'U': [5, 5, 5, 5, 7], 'V': [5, 5, 5, 5, 2], 'W': [5, 5, 7, 7, 5], 'X': [5, 5, 2, 5, 5], 'Y': [5, 5, 2, 2, 2],
    'Z': [7, 1, 2, 4, 7], '0': [7, 5, 5, 5, 7], '1': [2, 6, 2, 2, 7], '2': [6, 1, 2, 4, 7], '3': [6, 1, 2, 1, 6],
    '4': [5, 5, 7, 1, 1], '5': [7, 4, 6, 1, 6], '6': [3, 4, 7, 5, 7], '7': [7, 1, 1, 2, 2], '8': [7, 5, 7, 5, 7],
    '9': [7, 5, 7, 1, 6], ' ': [0, 0, 0, 0, 0], '!': [2, 2, 2, 0, 2], '.': [0, 0, 0, 0, 2], ':': [0, 2, 0, 2, 0],
    '-': [0, 0, 7, 0, 0], 'x': [0, 5, 2, 5, 0], '<': [1, 2, 4, 2, 1], '>': [4, 2, 1, 2, 4], '/': [1, 1, 2, 4, 4],
    "'": [2, 2, 0, 0, 0], '+': [0, 2, 7, 2, 0], '?': [6, 1, 2, 0, 2],
    ',': [0, 0, 0, 2, 4], '(': [1, 2, 2, 2, 1], ')': [4, 2, 2, 2, 4], '%': [5, 1, 2, 4, 5], '=': [0, 7, 0, 7, 0],
    '#': [5, 7, 5, 7, 5], '*': [0, 5, 2, 5, 0], '_': [0, 0, 0, 0, 7], '"': [5, 5, 0, 0, 0], ';': [0, 2, 0, 2, 4],
    '[': [3, 2, 2, 2, 3], ']': [6, 2, 2, 2, 6], '&': [2, 5, 2, 5, 3],
  };
  KC.textWidth = function (s, scale) { return s.length * 4 * (scale || 1) - (scale || 1); };
  // Draw text with optional 1px drop shadow. align: 'left' | 'center' | 'right'
  // The glyphs always go into the framebuffer (tests, thumbnails, anything covering the text later still works).
  // In the browser main.js turns on KC.TextLayer for the screen framebuffer: every text call is also remembered with the
  // pixels it wrote; at the end of the frame the text that is still visible is taken back out of the picture and drawn
  // again at screen resolution in a clean font (owner: the 3x5 pixel font was hard to read).
  const TL = KC.TextLayer = { on: false, fb: null, cmds: [] };
  let rec = null;   // the command being drawn: pixel writes go into rec.w = [index, previous, written, ...]
  function put(fb, x, y, s, c) {
    for (let yy = y; yy < y + s; yy++) {
      if (yy < 0 || yy >= fb.h) continue;
      for (let xx = x; xx < x + s; xx++) {
        if (xx < 0 || xx >= fb.w) continue;
        const i = yy * fb.w + xx;
        if (rec) rec.w.push(i, fb.px[i], c);
        fb.px[i] = c;
      }
    }
  }
  function glyphs(fb, s, x, y, c, scale) {
    for (let n = 0; n < s.length; n++) {
      const g = G[s[n]] || G[s[n].toUpperCase()] || G['?'];
      for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++) {
        if (g[r] & (4 >> b)) put(fb, x + (n * 4 + b) * scale, y + r * scale, scale, c);
      }
    }
  }
  KC.text = function (fb, s, x, y, c, scale, align, shadow) {
    scale = scale || 1; s = String(s);
    const w = KC.textWidth(s, scale);
    if (align === 'center') x -= (w / 2) | 0; else if (align === 'right') x -= w;
    x = Math.floor(x); y = Math.floor(y);
    const hasSh = shadow !== undefined && shadow !== null;
    if (TL.on && fb === TL.fb) { rec = { s: s, x: x, y: y, c: c, scale: scale, align: align || 'left', shadow: hasSh ? shadow : null, w: [], nGlyph: 0 }; TL.cmds.push(rec); }
    if (hasSh) glyphs(fb, s, x + scale, y + scale, shadow, scale);
    if (rec) rec.nGlyph = rec.w.length;
    glyphs(fb, s, x, y, c, scale);
    rec = null;
  };
  // End of frame: decide which texts are still visible (most of their glyph pixels untouched), take every visible
  // text's pixels back out of the framebuffer (newest first) and return those texts for drawing at screen resolution.
  TL.finish = function () {
    const px = TL.fb.px, cmds = TL.cmds, out = [];
    // newest first; a pixel covered by a newer visible text still counts (a title drawn twice as its own shadow)
    if (!TL.mark || TL.mark.length !== px.length) TL.mark = new Uint8Array(px.length); else TL.mark.fill(0);
    const mark = TL.mark;
    for (let j = cmds.length - 1; j >= 0; j--) {
      const r = cmds[j];
      let n = 0, ok = 0;
      for (let k = r.nGlyph; k < r.w.length; k += 3) { n++; if (px[r.w[k]] === r.w[k + 2] || mark[r.w[k]]) ok++; }
      r.vis = n === 0 || ok >= n * 0.5;
      if (r.vis) for (let k = 0; k < r.w.length; k += 3) mark[r.w[k]] = 1;
    }
    for (let j = cmds.length - 1; j >= 0; j--) {
      const r = cmds[j];
      if (!r.vis) continue;
      const a = r.w;
      for (let k = a.length - 3; k >= 0; k -= 3) if (px[a[k]] === a[k + 2]) px[a[k]] = a[k + 1];
    }
    for (const r of cmds) if (r.vis && r.s.trim()) out.push(r);
    TL.cmds = [];
    return out;
  };
})();
