// Katana Cat - pixel simulation.
// Three layers that exchange matter with each other:
//  1. GRID   - a W x H cellular automaton (rock ground, settled powder, liquid, smoke, fire).
//  2. PARTICLES - free ballistic pixels (float pos/vel, gravity, bounce, collide with the grid).
//               When a debris particle comes to rest it is written into the grid; when a grid
//               cell loses its support it is lifted back out as a particle. So piles form, slide,
//               get blown away by explosions and katana gusts.
//  3. BODIES - rigid pixel chunks (halves of a cut object): position, velocity, angle, spin.
//               They collide with the grid, split or shatter on impact into particles, and when
//               they come to rest they are stamped into the grid as debris cells.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const W = KC.W, H = KC.H, N = W * H;

  const M = KC.MAT = { EMPTY: 0, ROCK: 1, POWDER: 2, LIQUID: 3, GAS: 4, FIRE: 5 };
  const K = KC.KIND = { stone: 0, wood: 1, clay: 2, goo: 3, cloth: 4, metal: 5, bomb: 6, fur: 7, gold: 8, ink: 9, smoke: 10, ember: 11 };
  // Per-kind physical behaviour.
  //  mat: grid material when settled, rest: bounce restitution, slip: chance to slide down a slope per step,
  //  life: seconds a settled cell lives before it may decay, spread: liquid horizontal flow per step, drag: air drag
  const KP = [];
  KP[K.stone] = { mat: M.POWDER, rest: 0.25, slip: 0.55, life: 12, drag: 0.2 };
  KP[K.wood] = { mat: M.POWDER, rest: 0.35, slip: 0.3, life: 13, drag: 0.6 };
  KP[K.clay] = { mat: M.POWDER, rest: 0.3, slip: 0.7, life: 12, drag: 0.3 };
  KP[K.goo] = { mat: M.LIQUID, rest: 0.0, slip: 1, life: 7, spread: 3, drag: 0.4 };
  KP[K.cloth] = { mat: M.POWDER, rest: 0.1, slip: 0.2, life: 10, drag: 1.4 };
  KP[K.metal] = { mat: M.POWDER, rest: 0.6, slip: 0.85, life: 14, drag: 0.1 };
  KP[K.bomb] = { mat: M.POWDER, rest: 0.3, slip: 0.6, life: 10, drag: 0.2 };
  KP[K.fur] = { mat: M.POWDER, rest: 0.1, slip: 0.2, life: 10, drag: 1.4 };
  KP[K.gold] = { mat: M.POWDER, rest: 0.55, slip: 0.9, life: 18, drag: 0.1 };
  KP[K.ink] = { mat: M.LIQUID, rest: 0.0, slip: 1, life: 7, spread: 2, drag: 0.5 };
  KP[K.smoke] = { mat: M.GAS, rest: 0, slip: 0, life: 1.2, drag: 3 };
  KP[K.ember] = { mat: M.FIRE, rest: 0.3, slip: 0, life: 0.5, drag: 1 };
  KC.KIND_PROPS = KP;
  KC.kindOf = function (materialName) {
    const k = K[materialName];
    return k === undefined ? K.stone : k;
  };

  const GRAV = 430;           // px / s^2
  const MAXP = 9000;          // particle capacity
  const STEP_HZ = 120;        // particles/bodies step rate (grid runs at half)

  // ---- Grid -----------------------------------------------------------------
  const mat = new Uint8Array(N);
  const kind = new Uint8Array(N);
  const col = new Uint32Array(N);
  const age = new Float32Array(N);     // seconds since settled (or remaining life for gas/fire)
  const stamp = new Uint8Array(N);
  let stampId = 1;
  let gridFrame = 0;

  // ---- Particles (structure of arrays) --------------------------------------
  const P = {
    n: 0,
    x: new Float32Array(MAXP), y: new Float32Array(MAXP),
    vx: new Float32Array(MAXP), vy: new Float32Array(MAXP),
    ox: new Float32Array(MAXP), oy: new Float32Array(MAXP),
    col: new Uint32Array(MAXP), kind: new Uint8Array(MAXP),
    life: new Float32Array(MAXP), maxLife: new Float32Array(MAXP),
    flag: new Uint8Array(MAXP),
  };
  const F_SPARK = 1;   // never settles, dies when life runs out, drawn as glowing streak
  const F_GLOW = 2;    // additive glow halo
  const F_NOCOLL = 4;  // ignores the grid (pure light)

  const bodies = [];
  const Sim = KC.Sim = {
    M: M, K: K, F_SPARK: F_SPARK, F_GLOW: F_GLOW, F_NOCOLL: F_NOCOLL,
    mat: mat, kind: kind, col: col, P: P, bodies: bodies,
    onLand: null,      // callback(kindId, power) for debris impact sounds
    onBodyImpact: null,// callback(body, speed)
    stats: { landed: 0 },
  };

  function solidAt(x, y) {
    if (y < 0) return false;
    if (x < 0 || x >= W || y >= H) return true;
    const m = mat[y * W + x];
    return m === M.ROCK || m === M.POWDER || m === M.LIQUID;
  }
  Sim.solidAt = solidAt;
  function freeAt(i) { const m = mat[i]; return m === M.EMPTY || m === M.GAS || m === M.FIRE; }

  function setCell(i, m, k, c) {
    mat[i] = m; kind[i] = k; col[i] = c; age[i] = 0; stamp[i] = stampId;
  }
  function clearCell(i) { mat[i] = M.EMPTY; }

  // Write a debris pixel into the grid at (x, y) or the nearest free cell above it.
  function deposit(x, y, k, c) {
    x |= 0; y |= 0;
    if (x < 0 || x >= W) return false;
    if (y >= H) y = H - 1;
    const m = KP[k].mat;
    for (let t = 0; t < 8 && y >= 0; t++, y--) {
      const i = y * W + x;
      if (freeAt(i)) { setCell(i, m, k, c); return true; }
    }
    return false;
  }
  Sim.deposit = deposit;

  // ---- Ground ---------------------------------------------------------------
  function hash(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  Sim.groundColor = function (x, y) {
    const d = y - KC.GROUND_Y;
    const n = hash(x, y);
    if (d === 0) return KC.mix(KC.hex('#7d7399'), KC.hex('#9a90b8'), n * 0.6);            // lit top edge
    if (d === 1) return KC.mix(KC.hex('#5a5278'), KC.hex('#6a6088'), n);
    if (d < 9) {                                                                          // flagstones
      const tile = ((x + (d > 4 ? 9 : 0)) % 18);
      if (tile === 0 || d === 5) return KC.hex('#231d33');                                 // grout
      const base = KC.mix(KC.hex('#3e3656'), KC.hex('#4a4266'), hash((x / 18) | 0, d > 4 ? 1 : 0));
      return KC.shade(base, 0.9 + n * 0.2 - d * 0.015);
    }
    const deep = KC.mix(KC.hex('#2a2238'), KC.hex('#161220'), Math.min(1, (d - 9) / 20));
    return n > 0.93 ? KC.shade(deep, 1.35) : KC.shade(deep, 0.92 + n * 0.12);
  };
  Sim.reset = function () {
    mat.fill(0); kind.fill(0); age.fill(0); stamp.fill(0);
    P.n = 0; bodies.length = 0;
    for (let y = KC.GROUND_Y; y < H; y++) for (let x = 0; x < W; x++) {
      setCell(y * W + x, M.ROCK, K.stone, Sim.groundColor(x, y));
    }
  };

  // ---- Runner support: empty world, column fill, scrolling ---------------------
  Sim.clearAll = function () {
    mat.fill(0); kind.fill(0); age.fill(0); stamp.fill(0);
    P.n = 0; bodies.length = 0;
  };
  Sim.setRock = function (x, y, c) {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    setCell(y * W + x, M.ROCK, K.stone, c);
  };
  Sim.isRock = function (x, y) {
    x |= 0; y |= 0;
    return x >= 0 && x < W && y >= 0 && y < H && mat[y * W + x] === M.ROCK;
  };
  // first ROCK row at column x at or below y0 (H if none = pit)
  Sim.rockTop = function (x, y0) {
    x |= 0;
    if (x < 0 || x >= W) return H;
    for (let y = Math.max(0, y0 | 0); y < H; y++) if (mat[y * W + x] === M.ROCK) return y;
    return H;
  };
  // Shift the whole simulation n whole pixels to the LEFT (camera moved right by n).
  // fillColumn(x) is called for each new column x in [W-n, W) after it was cleared.
  Sim.scroll = function (n, fillColumn) {
    n |= 0;
    if (n <= 0) return;
    if (n >= W) {
      mat.fill(0);
      for (let x = 0; x < W; x++) fillColumn(x);
    } else {
      for (let y = 0; y < H; y++) {
        const r = y * W;
        mat.copyWithin(r, r + n, r + W); kind.copyWithin(r, r + n, r + W);
        col.copyWithin(r, r + n, r + W); age.copyWithin(r, r + n, r + W);
        stamp.copyWithin(r, r + n, r + W);
        mat.fill(0, r + W - n, r + W);
      }
      for (let x = W - n; x < W; x++) fillColumn(x);
    }
    for (let i = 0; i < P.n; i++) { P.x[i] -= n; P.ox[i] -= n; }
    for (const b of bodies) b.x -= n;
  };
  // Vertical camera move: n > 0 shifts everything DOWN n rows (camera went up; new top rows are empty sky),
  // n < 0 shifts everything UP (camera went down); fillRow(y) refills each new bottom row after it was cleared.
  Sim.scrollV = function (n, fillRow) {
    n |= 0;
    if (n === 0) return;
    const m = Math.abs(n);
    if (m >= H) {
      mat.fill(0);
      for (let y = 0; y < H; y++) fillRow(y);
    } else if (n > 0) {
      const s = m * W, e = (H - m) * W;
      mat.copyWithin(s, 0, e); kind.copyWithin(s, 0, e); col.copyWithin(s, 0, e);
      age.copyWithin(s, 0, e); stamp.copyWithin(s, 0, e);
      mat.fill(0, 0, s);
      for (let y = 0; y < m; y++) fillRow(y);      // rows entering at the top (sky islands)
    } else {
      const s = m * W, e = H * W;
      mat.copyWithin(0, s, e); kind.copyWithin(0, s, e); col.copyWithin(0, s, e);
      age.copyWithin(0, s, e); stamp.copyWithin(0, s, e);
      mat.fill(0, e - s, e);
      for (let y = H - m; y < H; y++) fillRow(y);
    }
    for (let i = 0; i < P.n; i++) { P.y[i] += n; P.oy[i] += n; }
    for (const b of bodies) b.y += n;
  };

  // ---- Particles ------------------------------------------------------------
  Sim.spawn = function (x, y, vx, vy, c, k, life, flags) {
    if (P.n >= MAXP) {
      // recycle a random non-spark particle so big explosions never just stop
      const j = (Math.random() * P.n) | 0;
      killParticle(j);
    }
    const i = P.n++;
    P.x[i] = x; P.y[i] = y; P.ox[i] = x; P.oy[i] = y;
    P.vx[i] = vx; P.vy[i] = vy; P.col[i] = c; P.kind[i] = k;
    P.life[i] = life || 0; P.maxLife[i] = life || 0; P.flag[i] = flags || 0;
    return i;
  };
  function killParticle(i) {
    const j = --P.n;
    if (i === j) return;
    P.x[i] = P.x[j]; P.y[i] = P.y[j]; P.ox[i] = P.ox[j]; P.oy[i] = P.oy[j];
    P.vx[i] = P.vx[j]; P.vy[i] = P.vy[j]; P.col[i] = P.col[j]; P.kind[i] = P.kind[j];
    P.life[i] = P.life[j]; P.maxLife[i] = P.maxLife[j]; P.flag[i] = P.flag[j];
  }

  let landCount = 0;
  function stepParticles(dt) {
    for (let i = 0; i < P.n; i++) {
      const f = P.flag[i];
      const k = P.kind[i];
      const kp = KP[k];
      P.ox[i] = P.x[i]; P.oy[i] = P.y[i];
      if (f & F_SPARK) {
        P.life[i] -= dt;
        if (P.life[i] <= 0) { killParticle(i); i--; continue; }
      }
      let vx = P.vx[i], vy = P.vy[i];
      const g = k === K.ember ? -GRAV * 0.15 : (k === K.smoke ? -GRAV * 0.05 : GRAV);
      vy += g * dt;
      const drag = 1 - kp.drag * dt;
      vx *= drag; vy *= drag;
      let x = P.x[i], y = P.y[i];
      if (f & F_NOCOLL) {
        x += vx * dt; y += vy * dt;
        if (x < -4 || x > W + 4 || y > H + 4 || y < -40) { killParticle(i); i--; continue; }
        P.x[i] = x; P.y[i] = y; P.vx[i] = vx; P.vy[i] = vy;
        continue;
      }
      const dx = vx * dt, dy = vy * dt;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
      const sx = dx / steps, sy = dy / steps;
      let dead = false;
      for (let s = 0; s < steps; s++) {
        const tx = x + sx, ty = y + sy;
        const ix = Math.floor(tx), iy = Math.floor(ty);
        if (ix < 0 || ix >= W || iy >= H) { dead = true; break; }
        if (!solidAt(ix, iy)) { x = tx; y = ty; continue; }
        // collision: find the blocking axis
        const cx = Math.floor(x), cy = Math.floor(y);
        const blockY = solidAt(cx, iy);
        const blockX = solidAt(ix, cy);
        if (blockY || !blockX) {
          const impact = Math.abs(vy);
          if (f & F_SPARK) {
            vy = -vy * 0.45; vx *= 0.7;
          } else {
            if (impact > 90 && landCount < 6) {
              landCount++;
              if (Sim.onLand) Sim.onLand(k, Math.min(1, impact / 400));
            }
            vy = -vy * kp.rest; vx *= 0.55;
            if (Math.abs(vy) < 45 || kp.mat === M.LIQUID) {
              // come to rest -> becomes part of the grid
              if (kp.mat === M.LIQUID || kp.mat === M.POWDER) deposit(cx, cy, k, P.col[i]);
              dead = true;
            }
          }
        } else {
          vx = -vx * (f & F_SPARK ? 0.5 : kp.rest);
          if (kp.mat === M.LIQUID && !(f & F_SPARK)) { deposit(cx, cy, k, P.col[i]); dead = true; }
        }
        break;
      }
      if (dead) { killParticle(i); i--; continue; }
      P.x[i] = x; P.y[i] = y; P.vx[i] = vx; P.vy[i] = vy;
    }
  }

  // ---- Grid automaton (60 Hz) -------------------------------------------------
  function liftToParticle(i, x, y, vy) {
    Sim.spawn(x + 0.5, y + 0.5, (Math.random() - 0.5) * 6, vy, col[i], kind[i], 0, 0);
    clearCell(i);
  }
  let looseCells = 0, decayBoost = 1;
  const CELL_BUDGET = 2200;   // above this many settled cells, debris decays faster (keeps the arena readable)
  function stepGrid(dt) {
    decayBoost = Math.max(1, (looseCells / CELL_BUDGET) * (looseCells / CELL_BUDGET) * 3);
    looseCells = 0;
    stampId = (stampId % 250) + 1;
    gridFrame++;
    const flip = gridFrame & 1;
    for (let y = H - 1; y >= 0; y--) {
      const row = y * W;
      for (let xi = 0; xi < W; xi++) {
        const x = flip ? xi : W - 1 - xi;
        const i = row + x;
        const m = mat[i];
        if (m === M.EMPTY || m === M.ROCK || stamp[i] === stampId) continue;
        age[i] += dt;
        if (m === M.POWDER || m === M.LIQUID) {
          const k = kind[i], kp = KP[k];
          looseCells++;
          // slow decay so the arena never fills up (faster when over budget)
          if (age[i] * decayBoost > kp.life && Math.random() < (m === M.LIQUID ? 0.03 : 0.012) * decayBoost) { clearCell(i); continue; }
          if (y >= H - 1) continue;
          const b = i + W;
          if (freeAt(b)) { liftToParticle(i, x, y, 25); continue; }
          if (Math.random() < kp.slip) {
            const d = Math.random() < 0.5 ? -1 : 1;
            let moved = false;
            for (let t = 0; t < 2 && !moved; t++) {
              const dd = t ? -d : d;
              const nx = x + dd;
              if (nx < 0 || nx >= W) continue;
              if (freeAt(b + dd) && freeAt(i + dd)) {
                const j = b + dd;
                mat[j] = m; kind[j] = k; col[j] = col[i]; age[j] = age[i]; stamp[j] = stampId;
                clearCell(i); moved = true;
              }
            }
            if (moved) continue;
          }
          if (m === M.LIQUID) {
            const d = Math.random() < 0.5 ? -1 : 1;
            let tx = x;
            for (let s = 1; s <= kp.spread; s++) {
              const nx = x + d * s;
              if (nx < 0 || nx >= W || !freeAt(row + nx)) break;
              tx = nx;
              if (freeAt(row + W + nx)) break; // found an edge to fall from
            }
            if (tx !== x) {
              const j = row + tx;
              mat[j] = m; kind[j] = k; col[j] = col[i]; age[j] = age[i]; stamp[j] = stampId;
              clearCell(i);
            }
          }
        } else if (m === M.GAS || m === M.FIRE) {
          // age counts DOWN for gas/fire (remaining life)
          age[i] -= dt * 2;
          if (age[i] <= 0) {
            if (m === M.FIRE && Math.random() < 0.5) { mat[i] = M.GAS; kind[i] = K.smoke; col[i] = KC.hex('#4a4058'); age[i] = 0.8 + Math.random(); }
            else clearCell(i);
            continue;
          }
          if (y === 0) { clearCell(i); continue; }
          const dx = ((Math.random() * 3) | 0) - 1;
          const nx = x + dx;
          if (nx >= 0 && nx < W) {
            const j = i - W + dx;
            if (mat[j] === M.EMPTY) {
              mat[j] = m; kind[j] = kind[i]; col[j] = col[i]; age[j] = age[i]; stamp[j] = stampId;
              clearCell(i);
            }
          }
        }
      }
    }
  }

  // ---- Bodies ---------------------------------------------------------------
  // A body is a small bitmap (w, h, colour, kind; kind 255 = empty) with a pivot at its centroid.
  Sim.makeBitmap = function (w, h) {
    const k = new Uint8Array(w * h); k.fill(255);
    return { w: w, h: h, col: new Uint32Array(w * h), kind: k };
  };
  // Sprite (KC.SPRITES entry) frame -> bitmap. flip mirrors horizontally.
  Sim.bitmapFromSprite = function (spr, frame, flip) {
    const bm = Sim.makeBitmap(spr.w, spr.h);
    const rows = spr.frames[frame % spr.frames.length];
    const cache = spr._pal || (spr._pal = {});
    for (let y = 0; y < spr.h; y++) {
      const r = rows[y];
      for (let x = 0; x < spr.w; x++) {
        const ch = r[x];
        if (ch === '.' || ch === undefined) continue;
        let e = cache[ch];
        if (!e) {
          const p = spr.pal[ch];
          if (!p) continue;
          e = cache[ch] = { c: KC.hex(p[0]), k: KC.kindOf(p[1]) };
        }
        const xx = flip ? spr.w - 1 - x : x;
        bm.col[y * spr.w + xx] = e.c;
        bm.kind[y * spr.w + xx] = e.k;
      }
    }
    return bm;
  };

  // Build a body from a bitmap whose top-left sits at world (wx, wy).
  Sim.makeBody = function (bm, wx, wy, opts) {
    let sx = 0, sy = 0, n = 0;
    const kc = {};
    for (let y = 0; y < bm.h; y++) for (let x = 0; x < bm.w; x++) {
      const k = bm.kind[y * bm.w + x];
      if (k === 255) continue;
      sx += x + 0.5; sy += y + 0.5; n++;
      kc[k] = (kc[k] || 0) + 1;
    }
    if (n === 0) return null;
    const px = sx / n, py = sy / n;
    let r = 0, main = 0, best = -1;
    for (const k in kc) if (kc[k] > best) { best = kc[k]; main = +k; }
    const pts = [];
    for (let y = 0; y < bm.h; y++) for (let x = 0; x < bm.w; x++) {
      const i = y * bm.w + x;
      if (bm.kind[i] === 255) continue;
      const lx = x + 0.5 - px, ly = y + 0.5 - py;
      r = Math.max(r, Math.hypot(lx, ly));
      pts.push(lx, ly, i);
    }
    const o = opts || {};
    const b = {
      bm: bm, pivX: px, pivY: py, pts: pts, count: n, radius: r + 1, kind: main,
      x: wx + px, y: wy + py, vx: o.vx || 0, vy: o.vy || 0, a: o.a || 0, va: o.va || 0,
      mode: o.mode || 'shatter',     // what happens on a hard impact: shatter | split | bounce | splat
      breakSpeed: o.breakSpeed !== undefined ? o.breakSpeed : 140,
      rest: 0, life: 0, hits: 0, glow: o.glow || 0, white: o.white || 0,
      tag: o.tag || null, dead: false, onImpact: o.onImpact || null,
    };
    bodies.push(b);
    return b;
  };

  function bodyCollides(b, x, y, a) {
    const ca = Math.cos(a), sa = Math.sin(a);
    const pts = b.pts;
    // sample every pixel for small bodies, every 2nd for big ones
    const step = b.count > 90 ? 6 : 3;
    for (let p = 0; p < pts.length; p += step) {
      const lx = pts[p], ly = pts[p + 1];
      const wx = Math.floor(x + lx * ca - ly * sa), wy = Math.floor(y + lx * sa + ly * ca);
      if (wy >= 0 && (wx < -30 || wx >= W + 30)) continue;
      if (wx >= 0 && wx < W && solidAt(wx, wy)) return true;
      if (wy >= H) return true;
    }
    return false;
  }

  // Break a body into free particles. spread = explosive speed of the pixels.
  Sim.shatter = function (b, spread, liftY) {
    const ca = Math.cos(b.a), sa = Math.sin(b.a);
    const pts = b.pts;
    for (let p = 0; p < pts.length; p += 3) {
      const lx = pts[p], ly = pts[p + 1], i = pts[p + 2];
      const wx = b.x + lx * ca - ly * sa, wy = b.y + lx * sa + ly * ca;
      const ang = Math.random() * Math.PI * 2, sp = Math.random() * spread;
      // rotational velocity component  v = w x r
      const rvx = -b.va * (wy - b.y), rvy = b.va * (wx - b.x);
      Sim.spawn(wx, wy - 0.5, b.vx * 0.6 + rvx * 0.5 + Math.cos(ang) * sp,
        b.vy * 0.3 + rvy * 0.5 + Math.sin(ang) * sp - (liftY || 0) * Math.random(),
        b.bm.col[i], b.bm.kind[i], 0, 0);
    }
    b.dead = true;
  };

  // Split a body into horizontal strips (planks) in its local frame; tiny bits become particles.
  Sim.split = function (b, stripH) {
    const bm = b.bm;
    const ca = Math.cos(b.a), sa = Math.sin(b.a);
    for (let y0 = 0; y0 < bm.h; y0 += stripH) {
      const h = Math.min(stripH, bm.h - y0);
      const nb = Sim.makeBitmap(bm.w, h);
      let n = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < bm.w; x++) {
        const si = (y0 + y) * bm.w + x;
        if (bm.kind[si] === 255) continue;
        nb.kind[y * bm.w + x] = bm.kind[si]; nb.col[y * bm.w + x] = bm.col[si]; n++;
      }
      if (n === 0) continue;
      // world position of this strip's top-left: local (0 - pivX, y0 - pivY) rotated
      const lx = -b.pivX, ly = y0 - b.pivY;
      const wx = b.x + lx * ca - ly * sa, wy = b.y + lx * sa + ly * ca;
      if (n < 5) {
        for (let y = 0; y < h; y++) for (let x = 0; x < bm.w; x++) {
          const k = nb.kind[y * bm.w + x];
          if (k !== 255) Sim.spawn(wx + x, wy + y, b.vx + KC.rand(-60, 60), b.vy * 0.3 - KC.rand(20, 90), nb.col[y * bm.w + x], k, 0, 0);
        }
        continue;
      }
      const c = Sim.makeBody(nb, 0, 0, {
        vx: b.vx * 0.7 + KC.rand(-70, 70), vy: -Math.abs(b.vy) * 0.35 - KC.rand(30, 110),
        a: b.a, va: KC.rand(-14, 14), mode: 'shatter', breakSpeed: 170,
      });
      if (c) { // place exactly where the strip was (makeBody positioned it at pivot of (0,0))
        const pcx = c.pivX - 0, pcy = c.pivY - 0;
        c.x = wx + pcx * ca - pcy * sa; c.y = wy + pcx * sa + pcy * ca;
      }
      // splinters from the break line
      for (let s = 0; s < 3; s++) Sim.spawn(wx + Math.random() * bm.w, wy, KC.rand(-80, 80), KC.rand(-120, -30), b.bm.col[b.pts[2]], b.kind, 0, 0);
    }
    b.dead = true;
  };

  // Stamp a resting body into the grid as settled debris.
  function stampBody(b) {
    const ca = Math.cos(b.a), sa = Math.sin(b.a);
    const pts = b.pts;
    for (let p = 0; p < pts.length; p += 3) {
      const lx = pts[p], ly = pts[p + 1], i = pts[p + 2];
      deposit(b.x + lx * ca - ly * sa, b.y + lx * sa + ly * ca, b.bm.kind[i], b.bm.col[i]);
    }
    b.dead = true;
  }

  function stepBodies(dt) {
    for (let bi = 0; bi < bodies.length; bi++) {
      const b = bodies[bi];
      if (b.dead) continue;
      b.life += dt;
      if (b.white > 0) b.white -= dt;
      b.vy += GRAV * dt;
      const speed = Math.hypot(b.vx, b.vy);
      const steps = Math.max(1, Math.ceil(speed * dt / 1.5));
      const sdt = dt / steps;
      for (let s = 0; s < steps && !b.dead; s++) {
        const nx = b.x + b.vx * sdt, ny = b.y + b.vy * sdt, na = b.a + b.va * sdt;
        if (!bodyCollides(b, nx, ny, na)) { b.x = nx; b.y = ny; b.a = na; continue; }
        // collision response
        const impact = Math.abs(b.vy) + Math.abs(b.vx) * 0.35;
        b.hits++;
        if (Sim.onBodyImpact) Sim.onBodyImpact(b, impact);
        if (b.onImpact && b.onImpact(b, impact)) break;
        if (impact > b.breakSpeed && b.mode !== 'bounce') {
          if (b.mode === 'split' && b.count > 24) Sim.split(b, 3);
          else if (b.mode === 'splat') Sim.splat(b, impact);
          else Sim.shatter(b, 40 + impact * 0.25, impact * 0.3);
          break;
        }
        // bounce: try pushing out upwards (ground) else reflect horizontally (walls / piles)
        let fixed = false;
        for (let up = 1; up <= 4; up++) {
          if (!bodyCollides(b, nx, ny - up, na)) { b.x = nx; b.y = ny - up; b.a = na; fixed = true; break; }
        }
        if (fixed || Math.abs(b.vy) > Math.abs(b.vx)) {
          b.vy = -b.vy * (b.mode === 'bounce' ? 0.45 : 0.25);
          b.vx *= 0.7;
          b.va = b.va * 0.5 + b.vx * 0.03;
        } else {
          b.vx = -b.vx * 0.3; b.va *= -0.5;
        }
        break;
      }
      if (b.dead) continue;
      // resting detection -> stamp into the grid
      if (Math.abs(b.vy) < 25 && Math.abs(b.vx) < 25 && b.hits > 0) b.rest += dt; else b.rest = 0;
      if (b.rest > 0.25 || b.life > 6) { stampBody(b); continue; }
      if (b.x < -40 || b.x > W + 40 || b.y > H + 40) b.dead = true;
    }
    for (let i = bodies.length - 1; i >= 0; i--) if (bodies[i].dead) bodies.splice(i, 1);
  }

  // Liquid splash: all pixels become liquid/goo particles spraying out sideways.
  Sim.splat = function (b, impact) {
    const ca = Math.cos(b.a), sa = Math.sin(b.a);
    const pts = b.pts;
    const sp = 40 + impact * 0.45;
    for (let p = 0; p < pts.length; p += 3) {
      const lx = pts[p], ly = pts[p + 1], i = pts[p + 2];
      const wx = b.x + lx * ca - ly * sa, wy = b.y + lx * sa + ly * ca;
      Sim.spawn(wx, wy - 1, b.vx * 0.4 + KC.rand(-sp, sp), -KC.rand(10, sp * 0.8), b.bm.col[i], b.bm.kind[i], 0, 0);
    }
    b.dead = true;
  };

  // ---- Cutting --------------------------------------------------------------
  // Cut a bitmap (top-left at world wx, wy) along a line through (cx, cy) with tangent angle `ang`.
  // Returns { a, b, edge } : two bitmaps (side +normal / -normal) and the list of edge pixels
  // [x, y, colour, kind, ...] that were vaporised by the blade.
  Sim.cutBitmap = function (bm, wx, wy, cx, cy, ang, width) {
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    const A = Sim.makeBitmap(bm.w, bm.h), B = Sim.makeBitmap(bm.w, bm.h);
    const edge = [];
    let na = 0, nb = 0;
    const half = (width || 1.2) * 0.5;
    for (let y = 0; y < bm.h; y++) for (let x = 0; x < bm.w; x++) {
      const i = y * bm.w + x;
      const k = bm.kind[i];
      if (k === 255) continue;
      const d = (wx + x + 0.5 - cx) * nx + (wy + y + 0.5 - cy) * ny;
      if (Math.abs(d) < half) { edge.push(wx + x + 0.5, wy + y + 0.5, bm.col[i], k); continue; }
      const T = d > 0 ? A : B;
      T.kind[i] = k; T.col[i] = bm.col[i];
      if (d > 0) na++; else nb++;
    }
    return { a: na ? A : null, b: nb ? B : null, edge: edge, nx: nx, ny: ny };
  };

  // ---- Big events ------------------------------------------------------------
  // Explosion: carves the ground, throws loose matter and particles outward, pushes bodies, fire + smoke.
  Sim.explode = function (x, y, r, power) {
    const r2 = r * r;
    const x0 = Math.max(0, (x - r) | 0), x1 = Math.min(W - 1, (x + r) | 0);
    const y0 = Math.max(0, (y - r) | 0), y1 = Math.min(H - 1, (y + r) | 0);
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const dx = xx - x, dy = yy - y, d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const i = yy * W + xx, m = mat[i];
      if (m === M.EMPTY) continue;
      const d = Math.sqrt(d2) + 0.01, f = (1 - d / r);
      // rock only breaks in the inner part (crater); loose matter everywhere
      if (m === M.ROCK && d > r * 0.62) continue;
      if (m === M.GAS || m === M.FIRE) { clearCell(i); continue; }
      const sp = power * (0.4 + f) * KC.rand(0.6, 1.2);
      if (m === M.ROCK && Math.random() < 0.45) { clearCell(i); continue; } // part of the crater just vaporises
      const c = m === M.ROCK ? KC.shade(col[i], 1.1) : col[i];
      Sim.spawn(xx + 0.5, yy + 0.5, dx / d * sp, dy / d * sp - power * 0.35 * f, c, kind[i], 0, 0);
      clearCell(i);
    }
    // push free particles
    for (let i = 0; i < P.n; i++) {
      const dx = P.x[i] - x, dy = P.y[i] - y, d2 = dx * dx + dy * dy;
      if (d2 > r2 * 4) continue;
      const d = Math.sqrt(d2) + 0.5, f = 1 - d / (r * 2);
      P.vx[i] += dx / d * power * f; P.vy[i] += dy / d * power * f - power * 0.2 * f;
    }
    // push / shatter bodies
    for (const b of bodies) {
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) + 0.5;
      if (d > r * 2.2) continue;
      const f = 1 - d / (r * 2.2);
      b.vx += dx / d * power * f; b.vy += dy / d * power * f - power * 0.3 * f;
      b.va += KC.rand(-20, 20) * f;
      if (d < r) Sim.shatter(b, power * 0.5, power * 0.2);
    }
    // fireball: embers (sparks) + fire and smoke cells
    const nFire = (r * 7) | 0;
    for (let s = 0; s < nFire; s++) {
      const a = Math.random() * Math.PI * 2, sp = Math.random() * power * 1.1;
      const c = KC.mix(KC.hex('#fff2a0'), KC.hex('#ff5a1e'), Math.random());
      Sim.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 40, c, K.ember, KC.rand(0.25, 0.7), F_SPARK | F_GLOW);
    }
    for (let s = 0; s < r * 10; s++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r * 0.9;
      const xx = (x + Math.cos(a) * d) | 0, yy = (y + Math.sin(a) * d) | 0;
      if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
      const i = yy * W + xx;
      if (mat[i] !== M.EMPTY) continue;
      if (Math.random() < 0.45) setCell(i, M.FIRE, K.ember, KC.mix(KC.hex('#ffd25a'), KC.hex('#ff4a1a'), Math.random()));
      else setCell(i, M.GAS, K.smoke, KC.mix(KC.hex('#3a3248'), KC.hex('#5a5070'), Math.random()));
      age[i] = KC.rand(0.4, 1.6);
    }
  };

  // Katana gust / ground shock: lift loose debris in a box and fling it with (vx, vy) +- jitter.
  Sim.gust = function (x0, y0, x1, y1, vx, vy, prob) {
    x0 = Math.max(0, x0 | 0); x1 = Math.min(W - 1, x1 | 0);
    y0 = Math.max(0, y0 | 0); y1 = Math.min(H - 1, y1 | 0);
    let n = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x, m = mat[i];
      if ((m !== M.POWDER && m !== M.LIQUID) || Math.random() > prob) continue;
      Sim.spawn(x + 0.5, y + 0.5, vx * KC.rand(0.5, 1.2), vy * KC.rand(0.5, 1.3), col[i], kind[i], 0, 0);
      clearCell(i); n++;
    }
    return n;
  };

  // ---- Main step -------------------------------------------------------------
  let acc = 0, gridToggle = 0;
  Sim.step = function (dt) {
    // fixed sub-steps at STEP_HZ; grid at half rate
    acc += dt;
    const h = 1 / STEP_HZ;
    let guard = 0;
    while (acc >= h && guard++ < 8) {
      landCount = 0;
      stepParticles(h);
      stepBodies(h);
      if ((gridToggle ^= 1)) stepGrid(h * 2);
      acc -= h;
    }
    if (guard >= 8) acc = 0;
  };

  // ---- Rendering --------------------------------------------------------------
  // Draws grid cells, bodies and particles over fb (which already holds the background).
  Sim.render = function (fb) {
    const px = fb.px;
    for (let i = 0; i < N; i++) {
      const m = mat[i];
      if (m === M.EMPTY) continue;
      if (m === M.ROCK) px[i] = col[i];
      // settled debris drawn at 75 % brightness so live debris and targets stay readable
      else if (m === M.POWDER) { const c = col[i]; px[i] = (c - ((c >>> 2) & 0x003f3f3f)) >>> 0; }
      else if (m === M.LIQUID) {
        // glossy surface highlight where nothing is above
        px[i] = (i >= W && mat[i - W] === M.EMPTY) ? KC.shade(col[i], 1.45) : col[i];
      } else if (m === M.GAS) {
        px[i] = KC.mix(px[i], col[i], Math.min(0.75, age[i] * 0.6));
      } else if (m === M.FIRE) {
        px[i] = KC.mix(col[i], KC.hex('#fff0a0'), Math.min(1, age[i] * 0.6));
      }
    }
    for (const b of bodies) drawBody(fb, b);
    drawParticles(fb);
  };

  function drawBody(fb, b) {
    Sim.drawBitmap(fb, b.bm, b.pivX, b.pivY, b.x, b.y, b.a, b.white > 0 ? 0xffffffff : 0);
  }
  // Draw a bitmap rotated by a around its pivot (pivX, pivY local) placed at world (x, y).
  // solid != 0 draws every opaque pixel in that single colour (hit flash / outline pass).
  Sim.drawBitmap = function (fb, bm, pivX, pivY, x, y, a, solid) {
    const ca = Math.cos(a), sa = Math.sin(a);
    const bw = bm.w, bh = bm.h;
    const R = Math.ceil(Math.hypot(Math.max(pivX, bw - pivX), Math.max(pivY, bh - pivY))) + 1;
    const cx = Math.round(x), cy = Math.round(y);
    const px = fb.px, fw = fb.w;
    for (let oy = -R; oy <= R; oy++) {
      const wy = cy + oy;
      if (wy < 0 || wy >= fb.h) continue;
      for (let ox = -R; ox <= R; ox++) {
        const wx = cx + ox;
        if (wx < 0 || wx >= fw) continue;
        // inverse rotate world offset into bitmap space
        const dx = wx + 0.5 - x, dy = wy + 0.5 - y;
        const ix = Math.floor(dx * ca + dy * sa + pivX), iy = Math.floor(-dx * sa + dy * ca + pivY);
        if (ix < 0 || iy < 0 || ix >= bw || iy >= bh) continue;
        const j = iy * bw + ix;
        if (bm.kind[j] === 255) continue;
        px[wy * fw + wx] = solid ? solid : bm.col[j];
      }
    }
  };

  function drawParticles(fb) {
    const px = fb.px;
    for (let i = 0; i < P.n; i++) {
      const x = P.x[i] | 0, y = P.y[i] | 0;
      if (x < 0 || x >= W || y < 0 || y >= H) continue;
      const f = P.flag[i];
      if (f & F_SPARK) {
        const t = P.maxLife[i] > 0 ? P.life[i] / P.maxLife[i] : 1;
        const c = P.col[i];
        // streak from previous position (motion blur in pixels)
        const ox = P.ox[i] | 0, oy = P.oy[i] | 0;
        const len = Math.max(Math.abs(x - ox), Math.abs(y - oy));
        if (len > 0 && len < 12) {
          for (let s = 1; s <= len; s++) {
            const sx = (ox + (x - ox) * s / len) | 0, sy = (oy + (y - oy) * s / len) | 0;
            if (sx >= 0 && sx < W && sy >= 0 && sy < H) {
              const j = sy * W + sx;
              px[j] = KC.mix(px[j], c, 0.35 + 0.6 * t * (s / len));
            }
          }
        }
        px[y * W + x] = t > 0.5 ? KC.mix(c, 0xffffffff, (t - 0.5)) : KC.mix(px[y * W + x], c, 0.4 + t);
        if ((f & F_GLOW) && t > 0.3) {
          const g = (28 * t) | 0;
          KC.padd(fb, x + 1, y, KC.R(c) * g >> 8, KC.G(c) * g >> 8, KC.B(c) * g >> 8);
          KC.padd(fb, x - 1, y, KC.R(c) * g >> 8, KC.G(c) * g >> 8, KC.B(c) * g >> 8);
          KC.padd(fb, x, y + 1, KC.R(c) * g >> 8, KC.G(c) * g >> 8, KC.B(c) * g >> 8);
          KC.padd(fb, x, y - 1, KC.R(c) * g >> 8, KC.G(c) * g >> 8, KC.B(c) * g >> 8);
        }
      } else {
        px[y * W + x] = P.col[i];
        // fast debris leaves a 1 px trail
        const vx = P.vx[i], vy = P.vy[i];
        if (vx * vx + vy * vy > 160 * 160) {
          const ox = P.ox[i] | 0, oy = P.oy[i] | 0;
          if (ox >= 0 && ox < W && oy >= 0 && oy < H && (ox !== x || oy !== y)) {
            const j = oy * W + ox; px[j] = KC.mix(px[j], P.col[i], 0.5);
          }
        }
      }
    }
  }

  Sim.counts = function () {
    let cells = 0;
    for (let i = 0; i < N; i++) { const m = mat[i]; if (m !== M.EMPTY && m !== M.ROCK) cells++; }
    return { particles: P.n, bodies: bodies.length, cells: cells };
  };
})();
