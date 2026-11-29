// Katana Cat - cosmetics: builds the cat sprite from the equipped outfit / fur / eyes / headwear (palette maps +
// stamped overlays on the original 20x20 cat, so proportions and animation never change), katana blade styles,
// slash-trail colours by flow rank, finishing effects. Everything is cosmetic: no item changes the gameplay.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;

  // ---- fur: the cat's own palette chars (o outline, d body, m chest, r rim light, n muzzle/shade) ----------------
  const FUR = {
    midnight: { o: '#1c1a26', d: '#2e2a3d', m: '#3a3450', r: '#4a4462', n: '#665e80' },
    ginger: { o: '#2e140a', d: '#c8682a', m: '#f0b070', r: '#e89048', n: '#8a3a14' },
    white: { o: '#3a3850', d: '#dcdcea', m: '#ffffff', r: '#f4f4ff', n: '#a8a8c0' },
    ash: { o: '#1e1e26', d: '#62626e', m: '#8a8a98', r: '#7e7e8c', n: '#46464e' },
    lucky: { o: '#4a2a08', d: '#f0b830', m: '#fff0a0', r: '#ffe070', n: '#b07a10' },
  };
  const EYES = { gold: '#ffd23f', jade: '#4aff8a', ice: '#9ff0ff', ruby: '#ff3040' };
  // outfits recolour the scarf (s, k) and the chest under it (c = 'chest' pixels found automatically)
  // rags: dirty brown cloth with holes, the fur dusty
  const OUTFIT = {
    rags: { s: '#7a6048', k: '#4a3828', c: null, holes: true, dust: '#5a4a3a' },
    gi: { s: '#e8e4d8', k: '#a8a498', c: '#d8d4c8', cs: '#a8a498' },
    scarf: { s: '#d4313d', k: '#8e1f2a', c: null },
    armor: { s: '#d4313d', k: '#8e1f2a', c: '#8a90a8', cs: '#5a6078', plate: true },
    shogun: { s: '#2a1a28', k: '#c8283a', c: '#ffd84a', cs: '#c89a20', plate: true },
    kensei: { s: '#e8e0ff', k: '#8a5acf', c: '#3a2a5a', cs: '#2a1a40', glow: '#c8b0ff' },
  };
  // the pixel between the eyes (eye row) in each of the cat's 6 frames: headwear is stamped relative to it
  const FACE = [[9, 4], [9, 5], [8, 6], [10, 6], [10, 7], [7, 5]];
  const PADX = 4, PADT = 7;       // the composed sprite has room for hats: 28 x 27, feet still on the last row

  // ---- katana blades ------------------------------------------------------------------------------------------
  // edge, back, guard, wrap, pommel, len (+/- px), glow (rgb added along the blade), fx particle colour
  const BLADES = {
    stick: { edge: '#9a7a4a', back: '#5a4028', guard: null, wrap: '#6a4a2a', pommel: '#6a4a2a', len: -3, stick: true },
    bokken: { edge: '#d8b080', back: '#8a6a40', guard: '#4a3020', wrap: '#3a2a20', pommel: '#5a3a20', len: -1 },
    copper: { edge: '#ffc090', back: '#b0603a', guard: '#c87a3a', wrap: '#4a2438', pommel: '#c87a3a', len: 0 },
    steel: { edge: '#c8d4f0', back: '#6a7498', guard: '#d8a840', wrap: '#4a2438', pommel: '#d8a840', len: 0 },
    tachi: { edge: '#d8d8f0', back: '#1a1a26', guard: '#ffd84a', wrap: '#1a1a24', pommel: '#ffd84a', len: 2 },
    moon: { edge: '#f0f6ff', back: '#9ab0e0', guard: '#e0e8ff', wrap: '#3a3a6a', pommel: '#e0e8ff', len: 2, glow: [30, 40, 70] },
    k_red: { edge: '#ff8090', back: '#a01020', guard: '#3a0a10', wrap: '#2a0a10', pommel: '#ff4050', len: 2, glow: [70, 0, 10], fx: '#ff4050' },
    k_shadow: { edge: '#c8a0ff', back: '#1a0a2a', guard: '#5a3a8a', wrap: '#120a1a', pommel: '#9a6aff', len: 2, glow: [30, 0, 60], fx: '#9a6aff' },
    k_ice: { edge: '#e8ffff', back: '#5ab0e0', guard: '#c8f8ff', wrap: '#2a4a6a', pommel: '#c8f8ff', len: 2, glow: [20, 50, 70], fx: '#c8f8ff' },
    k_flame: { edge: '#fff0a0', back: '#d83a1a', guard: '#ff8a2a', wrap: '#3a1a0a', pommel: '#ff8a2a', len: 2, glow: [80, 30, 0], fx: '#ffb040' },
    k_neon: { edge: '#d0fff0', back: '#1a8a6a', guard: '#ff5ae0', wrap: '#1a1a2a', pommel: '#5affc8', len: 2, glow: [0, 80, 50], fx: '#5affc8' },
    k_gold: { edge: '#fffbe0', back: '#c89a20', guard: '#fff0a0', wrap: '#5a3a10', pommel: '#ffd84a', len: 2, glow: [60, 50, 0], fx: '#ffd84a' },
    k_dragon: { edge: '#c0ffb0', back: '#1a6a3a', guard: '#ffd84a', wrap: '#0a2a14', pommel: '#ffd84a', len: 3, glow: [10, 70, 20], fx: '#4aff6a' },
  };

  // ---- slash trails: colour pair per flow rank (C B A S), width factor, extra particles ----------------------
  const T4 = (a) => a.map((p) => p.map(KC.hex));
  const TRAILS = {
    none: { tiers: T4([['#c0c8d8', '#6a7088'], ['#d0d8e8', '#7a8098'], ['#e0e8f8', '#8a90a8'], ['#f0f4ff', '#9aa0b8']]), width: 0.55 },
    wind: { tiers: T4([['#e0f4ff', '#8ac8e8'], ['#c0f0ff', '#5ab0e0'], ['#a0ffff', '#3a90d0'], ['#ffffff', '#5ac8ff']]), width: 0.85 },
    spirit: { tiers: T4([['#9ff0ff', '#3aa0e8'], ['#ffd84a', '#e08a1a'], ['#ff7a2a', '#d8282a'], ['#ff4fd8', '#8a2cff']]), width: 1 },
    ember: { tiers: T4([['#ffb040', '#c83a1a'], ['#ffc860', '#d84a1a'], ['#ffe080', '#e8401a'], ['#fff4c0', '#ff3a1a']]), width: 1, part: 'ember' },
    sakura: { tiers: T4([['#ffc0d8', '#d86a9a'], ['#ffb0d0', '#e05a90'], ['#ffd0e8', '#f04a8a'], ['#fff0f8', '#ff5aa0']]), width: 1.05, part: 'petal' },
    celestial: { tiers: T4([['#e0e8ff', '#6a5aff'], ['#f0f0ff', '#7a4aff'], ['#fffbe0', '#9a5aff'], ['#ffffff', '#c05aff']]), width: 1.1, part: 'star' },
    rainbow: { tiers: null, width: 1.1, part: 'star' },
  };
  const FLOW_W = [0.8, 0.9, 1.0, 1.15];

  const L = KC.Looks = { FUR: FUR, EYES: EYES, OUTFIT: OUTFIT, BLADES: BLADES, TRAILS: TRAILS, FACE: FACE, PADX: PADX, PADT: PADT, key: 'x', _cache: {} };
  const eq = (slot, fallback) => (KC.Save && KC.Save.data && KC.Save.data.equip[slot]) || fallback;
  L.invalidate = function () { L.key = 'x' + Math.random().toString(36).slice(2, 8); };

  // look = { outfit, fur, eyes, head } (defaults: what is equipped)
  L.current = function () {
    return { outfit: eq('outfit', 'rags'), fur: eq('fur', 'midnight'), eyes: eq('eyes', 'gold'), head: eq('head', 'nohat') };
  };
  L.lookKey = (lk) => lk.outfit + '|' + lk.fur + '|' + lk.eyes + '|' + lk.head;

  // Compose the cat sprite for a look. Cached per look.
  L.catSprite = function (lk) {
    lk = lk || L.current();
    const key = L.lookKey(lk);
    if (L._cache[key]) return L._cache[key];
    const base = KC.SPRITES && KC.SPRITES.cat;
    if (!base) return null;
    const fur = FUR[lk.fur] || FUR.midnight, out = OUTFIT[lk.outfit] || OUTFIT.scarf;
    const W = base.w + PADX * 2, H = base.h + PADT;
    const pal = {};
    for (const ch in base.pal) pal[ch] = base.pal[ch].slice();
    for (const ch in fur) if (pal[ch]) pal[ch] = [fur[ch], 'fur'];
    pal.e = [EYES[lk.eyes] || EYES.gold, 'fur'];
    pal.s = [out.s, 'cloth']; pal.k = [out.k, 'cloth'];
    if (out.c) { pal.C = [out.c, out.plate ? 'metal' : 'cloth']; pal.D = [out.cs, out.plate ? 'metal' : 'cloth']; }
    if (out.holes) pal.H = [out.dust, 'cloth'];
    if (out.glow) pal.G = [out.glow, 'cloth'];
    const hat = lk.head && lk.head !== 'nohat' && KC.SPRITES ? KC.SPRITES['hat_' + lk.head] : null;
    if (hat) for (const ch in hat.pal) pal['@' + ch] = hat.pal[ch];   // hat chars live in their own namespace
    const frames = base.frames.map((rows, fi) => {
      const g = [];
      for (let y = 0; y < H; y++) g.push(new Array(W).fill('.'));
      for (let y = 0; y < base.h; y++) for (let x = 0; x < base.w; x++) g[y + PADT][x + PADX] = rows[y][x];
      // chest = body pixels 1..3 rows below the scarf (works in every pose)
      if (out.c) {
        // body pixels at most 3 px from a scarf pixel that is level with or above them
        const mark = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const c = g[y][x];
          if (c !== 'd' && c !== 'm') continue;
          let k = 9;
          for (let dy = -3; dy <= 0; dy++) for (let dx = -3; dx <= 3; dx++) {
            const yy = y + dy, xx = x + dx;
            if (yy >= 0 && xx >= 0 && xx < W && g[yy][xx] === 's') k = Math.min(k, Math.max(Math.abs(dx), -dy));
          }
          if (k <= 3) mark.push([x, y, k]);
        }
        for (const [x, y, k] of mark) g[y][x] = k === 1 && out.plate ? 'D' : 'C';
        if (out.plate) for (const [x, y] of mark) if (g[y - 1] && g[y - 1][x] === 'C' && (x + y) % 3 === 0) g[y][x] = 'D';
      }
      if (out.holes) {   // holes in the rags + dust patches on the fur (fixed pattern, same in every frame)
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const c = g[y][x], h = (x * 7 + y * 13) % 11;
          if ((c === 's' || c === 'k') && h === 0) g[y][x] = 'd';
          else if ((c === 's') && h === 5) g[y][x] = 'k';
          else if (c === 'd' && h === 3 && y > PADT + 9) g[y][x] = 'H';
        }
      }
      if (out.glow) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === 'k' && (x + y) % 4 === 0) g[y][x] = 'G';
      if (hat) {
        const [fx, fy] = FACE[fi] || FACE[0];
        const hr = hat.frames[Math.min(hat.frames.length - 1, fi === 5 ? 1 : 0)];
        const ox = fx + PADX - hat.anchor[0], oy = fy + PADT - hat.anchor[1];
        for (let y = 0; y < hat.h; y++) for (let x = 0; x < hat.w; x++) {
          const c = hr[y][x];
          if (c === '.') continue;
          const X = ox + x, Y = oy + y;
          if (X >= 0 && Y >= 0 && X < W && Y < H) g[Y][X] = '@' + c;
        }
      }
      return g;
    });
    // sprite rows must be strings of single chars: remap every used palette key to one character
    const keys = Object.keys(pal);
    const pool = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&*+-=?^_~:;<>';
    const map = {}, pal2 = {};
    let n = 0;
    for (const k of keys) { const ch = pool[n++]; map[k] = ch; pal2[ch] = pal[k]; }
    const spr = {
      w: W, h: H, pal: pal2,
      frames: frames.map((g) => g.map((row) => row.map((c) => (c === '.' ? '.' : (map[c] || '.'))).join(''))),
      hands: (base.hands || [[15, 12], [15, 13], [4, 12], [18, 11], [15, 14], [4, 10]]).map(([x, y]) => [x + PADX, y + PADT]),
      look: key,
    };
    L._cache[key] = spr;
    return spr;
  };

  // ---- katana ---------------------------------------------------------------------------------------------------
  L.blade = function (id) { return BLADES[id || eq('katana', 'stick')] || BLADES.steel; };
  const hc = {};
  const H = (s) => hc[s] || (hc[s] = KC.hex(s));
  // draws the equipped katana: hand at (hx, hy), angle ang, blade length len
  L.drawKatana = function (fb, hx, hy, ang, len, id) {
    const b = L.blade(id);
    len += b.len;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    if (b.stick) {
      // a crooked stick: no guard, a knot, a slight bend
      for (let i = -3; i <= len; i++) {
        const bend = Math.sin(i * 0.5) * 0.6;
        const x = Math.round(hx + ca * i + sa * bend), y = Math.round(hy + sa * i - ca * bend);
        KC.pset(fb, x, y, i === Math.floor(len * 0.55) ? H(b.back) : H(b.edge));
        if (i < len - 1 && i % 3 === 0) KC.pset(fb, Math.round(x + sa * 0.8), Math.round(y - ca * 0.8), H(b.back));
      }
      return;
    }
    for (let i = -4; i < 0; i++) KC.pset(fb, Math.round(hx + ca * i), Math.round(hy + sa * i), i === -4 ? H(b.pommel) : H(b.wrap));
    if (b.guard) {
      KC.pset(fb, Math.round(hx - sa), Math.round(hy + ca), H(b.guard));
      KC.pset(fb, Math.round(hx + sa), Math.round(hy - ca), H(b.guard));
    }
    for (let i = 1; i <= len; i++) {
      const curve = (i / len) * (i / len) * 1.2;
      const bx = hx + ca * i + sa * curve, by = hy + sa * i - ca * curve;
      KC.pset(fb, Math.round(bx), Math.round(by), i === len ? 0xffffffff : H(b.edge));
      KC.pset(fb, Math.round(bx + sa * 0.8), Math.round(by - ca * 0.8), H(b.back));
      if (b.glow && i % 2 === 0) { const g = b.glow; KC.padd(fb, Math.round(bx - sa), Math.round(by + ca), g[0], g[1], g[2]); KC.padd(fb, Math.round(bx + sa * 1.8), Math.round(by - ca * 1.8), g[0] >> 1, g[1] >> 1, g[2] >> 1); }
    }
    KC.padd(fb, Math.round(hx + ca * len), Math.round(hy + sa * len), 60, 60, 70);
  };

  // ---- trails ---------------------------------------------------------------------------------------------------
  L.trail = function (id) { return TRAILS[id || eq('trail', 'none')] || TRAILS.none; };
  // [c1, c2] slash colours for a flow rank (0..3)
  L.trailColors = function (flow, id) {
    const t = L.trail(id);
    if (!t.tiers) {   // rainbow: hue cycles with time
      const tm = (KC.Game ? KC.Game.realTime : 0) * 0.8 + flow * 0.1;
      return [hsl(tm % 1, 1, 0.72), hsl((tm + 0.15) % 1, 0.9, 0.5)];
    }
    return t.tiers[Math.max(0, Math.min(3, flow | 0))];
  };
  L.trailWidth = function (flow, id) { return L.trail(id).width * FLOW_W[Math.max(0, Math.min(3, flow | 0))]; };
  function hsl(h, s, l) {
    const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return KC.rgb(f(0) * 255, f(8) * 255, f(4) * 255);
  }
  // extra particles of the trail along a slash (x, y = arc centre)
  L.trailParticles = function (x, y, side, flow) {
    const t = L.trail(), Sim = KC.Sim, K = KC.KIND;
    if (!t.part || !Sim) return;
    const [c1, c2] = L.trailColors(flow);
    const n = 3 + flow * 3;
    for (let i = 0; i < n; i++) {
      const a = KC.rand(-1.3, 1.1), r = KC.rand(24, 40);
      const px = x + side * Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (t.part === 'ember') Sim.spawn(px, py, side * KC.rand(20, 80), -KC.rand(20, 90), Math.random() < 0.5 ? c1 : c2, K.ember, KC.rand(0.2, 0.5), Sim.F_SPARK | Sim.F_GLOW | Sim.F_NOCOLL);
      else if (t.part === 'petal') Sim.spawn(px, py, side * KC.rand(10, 50), -KC.rand(10, 40), Math.random() < 0.5 ? c1 : c2, K.ember, KC.rand(0.5, 1.0), Sim.F_SPARK | Sim.F_NOCOLL);
      else Sim.spawn(px, py, KC.rand(-20, 20), KC.rand(-20, 20), Math.random() < 0.6 ? 0xffffffff : c1, K.ember, KC.rand(0.2, 0.45), Sim.F_SPARK | Sim.F_GLOW | Sim.F_NOCOLL);
    }
  };

  // ---- finishing effects (on every cut; big = special targets and executions) ----------------------------------
  L.effect = function () { return eq('effect', 'sparks'); };
  L.killFx = function (x, y, side, big) {
    const id = L.effect(), Sim = KC.Sim, K = KC.KIND, G = KC.Game;
    if (!Sim || id === 'sparks') return;
    const k = big ? 2.5 : 1;
    if (id === 'ink') {
      for (let i = 0; i < 14 * k; i++) {
        const a = Math.random() * Math.PI * 2, sp = KC.rand(40, 160);
        Sim.spawn(x, y, Math.cos(a) * sp + side * 40, Math.sin(a) * sp - 40, KC.hex(Math.random() < 0.7 ? '#141018' : '#3a2a4a'), K.ink, 0, 0);
      }
      G.fx.push({ type: 'inkslash', x: x, y: y, side: side, life: 0.3, max: 0.3, big: big });
    } else if (id === 'thunder') {
      G.fx.push({ type: 'bolt', x: x, y: y, life: 0.22, max: 0.22, seed: Math.random() * 1000, big: big });
      if (big) { G.flash = Math.max(G.flash, 0.35); G.flashColor = KC.hex('#c8e8ff'); }
    } else if (id === 'petals') {
      for (let i = 0; i < 18 * k; i++) {
        const a = Math.random() * Math.PI * 2, sp = KC.rand(30, 130);
        Sim.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 50, KC.hex(Math.random() < 0.5 ? '#ffb0d0' : '#ff7ab0'), K.ember, KC.rand(0.6, 1.3), Sim.F_SPARK | Sim.F_NOCOLL);
      }
    } else if (id === 'void') {
      G.fx.push({ type: 'void', x: x, y: y, ang: side > 0 ? -0.35 : Math.PI + 0.35, life: big ? 0.45 : 0.25, max: big ? 0.45 : 0.25, big: big });
    }
  };
  // draw the effect fx types (called from game.js drawFx)
  L.drawFx = function (fb, f, k) {
    if (f.type === 'bolt') {
      let rs = f.seed;
      const rnd = () => { rs = (rs * 9301 + 49297) % 233280; return rs / 233280; };
      let x = f.x + (rnd() - 0.5) * 30, y = Math.max(0, f.y - (f.big ? 120 : 70));
      while (y < f.y) {
        const nx = x + (rnd() - 0.5) * 10 + (f.x - x) * 0.25, ny = y + 6 + rnd() * 6;
        KC.line(fb, x, y, nx, ny, k > 0.5 ? 0xffffffff : KC.hex('#9ad8ff'));
        if (f.big) KC.line(fb, x + 1, y, nx + 1, ny, KC.hex('#5a9aff'));
        x = nx; y = ny;
      }
    } else if (f.type === 'void') {
      const ca = Math.cos(f.ang), sa = Math.sin(f.ang), L2 = (f.big ? 160 : 70) * (1 - k * 0.3);
      for (let i = -L2; i <= L2; i++) {
        const x = f.x + ca * i, y = f.y + sa * i;
        KC.pset(fb, x, y, 0xff000000);
        KC.pset(fb, x - sa, y + ca, k > 0.4 ? 0xffffffff : KC.hex('#9a6aff'));
        KC.pset(fb, x + sa, y - ca, KC.hex('#2a0a3a'));
      }
    } else if (f.type === 'inkslash') {
      const R = (f.big ? 26 : 16) * (1.2 - k * 0.4);
      for (let a = -1.2; a <= 1.2; a += 0.05) {
        const x = f.x + Math.cos(a) * R * f.side, y = f.y + Math.sin(a) * R * 0.6;
        if (KC.dither(x | 0, y | 0) > k + 0.2) continue;
        KC.pset(fb, x, y, KC.hex('#141018')); KC.pset(fb, x, y + 1, KC.hex('#141018'));
      }
    }
  };

  // ---- preview: draw a look (cat + katana) at any position and scale into a framebuffer (menus) ------------------
  // opts: { look, katana, frame, flip, scale, ang }
  L.drawPreview = function (fb, cx, feetY, opts) {
    opts = opts || {};
    const spr = L.catSprite(opts.look);
    if (!spr) return;
    const s = opts.scale || 1, fr = spr.frames[opts.frame || 0], flip = !!opts.flip;
    const left = Math.round(cx - spr.w * s / 2), top = feetY - spr.h * s;
    const col = {};
    for (const ch in spr.pal) col[ch] = H(spr.pal[ch][0]);
    // katana behind / in front: draw on a small temp fb then scale
    const tmp = L._tmp || (L._tmp = KC.makeFB(64, 56));
    tmp.px.fill(0);
    const ox = Math.floor((64 - spr.w) / 2), oy = 56 - spr.h - 2;
    for (let y = 0; y < spr.h; y++) for (let x = 0; x < spr.w; x++) {
      const c = fr[y][flip ? spr.w - 1 - x : x];
      if (c !== '.') tmp.px[(oy + y) * 64 + ox + x] = col[c];
    }
    if (opts.katana !== false) {
      let [hx, hy] = spr.hands[opts.frame || 0];
      if (flip) hx = spr.w - 1 - hx;
      const ang = opts.ang !== undefined ? opts.ang : (flip ? Math.PI + 0.75 : -0.75);
      L.drawKatana(tmp, ox + hx, oy + hy, ang, 15, opts.katana);
    }
    const bx = Math.round(cx - 32 * s), by = feetY - (56 - 2) * s;
    for (let y = 0; y < 56; y++) for (let x = 0; x < 64; x++) {
      const c = tmp.px[y * 64 + x];
      if (!c) continue;
      if (s === 1) KC.pset(fb, bx + x, by + y, c); else KC.rect(fb, bx + x * s, by + y * s, s, s, c);
    }
    void left; void top;
  };
})();
