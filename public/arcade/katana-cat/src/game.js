// Katana Cat - gameplay: cat, targets, director (difficulty), slash resolution, flow/streak, juice.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const W = KC.W, H = KC.H, GY = KC.GROUND_Y, CX = KC.CAT_X;
  const Sim = KC.Sim, K = KC.KIND;
  const A = () => KC.Audio || null;
  const sfx = (name, ...args) => { const a = A(); if (a && a[name]) { try { a[name](...args); } catch (e) { /* audio must never break the game */ } } };

  // ---- Tunables -----------------------------------------------------------------
  const T = KC.TUNE = {
    reach: 50,            // a target is slashable while its centre is this close (px, horizontal) ...
    reachMin: -6,         // ... and not further past the cat than this
    perfect: 27,          // closer than this = PERFECT
    bodyHit: 4,           // target edge this close to the cat centre = it hits the cat
    flowDrain: [0.13, 0.26],  // per second at difficulty 0 .. 1
    flowGain: 0.15, flowGainPerfect: 0.24, flowGainMulti: 0.08,
    fever: 0.8,           // flow >= fever -> score x2
    gap: [0.95, 0.30],    // seconds between arrivals at difficulty 0 .. 1
    minSwitch: [0.45, 0.24], // min seconds between arrivals on opposite sides
    rampTime: 110,        // seconds of play to reach full time-difficulty
  };

  // ---- Target types --------------------------------------------------------------
  const TYPES = {
    crate: { sprite: 'crate', motion: 'thrown', mode: 'split', breakSpeed: 110, mat: 'wood', score: 100, minD: 0, weight: 3 },
    pot: { sprite: 'pot', motion: 'thrown', mode: 'shatter', breakSpeed: 50, mat: 'clay', score: 120, minD: 0, weight: 2.5, coins: true },
    ninja: { sprite: 'ninja', motion: 'run', mode: 'shatter', breakSpeed: 45, mat: 'cloth', score: 150, minD: 0, weight: 3, bleed: 'ink' },
    slime: { sprite: 'slime', motion: 'hop', mode: 'splat', breakSpeed: 0, mat: 'goo', score: 130, minD: 0.1, weight: 2.5 },
    bomb: { sprite: 'bomb', motion: 'thrown', mode: 'shatter', breakSpeed: 90, mat: 'bomb', score: 250, minD: 0.22, weight: 1.2, explode: true },
    shuriken: { sprite: 'shuriken', motion: 'straight', mode: 'bounce', breakSpeed: 9999, mat: 'metal', score: 200, minD: 0.3, weight: 1.6 },
  };
  KC.TYPES = TYPES;

  // ---- Fallback sprites (used only if src/sprites.js is missing an entry) ----------
  function fallbackSprite(name) {
    const shapes = {
      crate: [14, 14, '#a0683a', 'wood', 'rect'], pot: [12, 13, '#b5552d', 'clay', 'oval'], slime: [14, 12, '#3fae49', 'goo', 'oval'],
      ninja: [12, 18, '#3b2a5c', 'cloth', 'rect'], shuriken: [9, 9, '#9aa0b4', 'metal', 'star'], bomb: [11, 13, '#2c2c3c', 'bomb', 'oval'],
      coin: [5, 5, '#e0a820', 'gold', 'oval'], cat: [20, 20, '#2e2a3d', 'fur', 'cat'],
      crow: [16, 12, '#262340', 'cloth', 'oval'], lantern: [12, 16, '#f2e2c0', 'cloth', 'oval'],
      kite: [14, 16, '#f2e2c0', 'cloth', 'oval'], crane: [16, 10, '#f4f4ff', 'cloth', 'oval'], puff: [16, 12, '#e8e4ff', 'goo', 'oval'],
      tengu: [18, 16, '#d4313d', 'cloth', 'oval'], skymine: [12, 16, '#c8c0a8', 'bomb', 'oval'], meteor: [16, 16, '#6a6070', 'stone', 'oval'],
      satellite: [20, 12, '#a8b0c0', 'metal', 'rect'], starjelly: [14, 16, '#ff9ae0', 'goo', 'oval'],
      kasa: [14, 18, '#d4313d', 'cloth', 'oval'], komainu: [16, 14, '#8a8898', 'stone', 'rect'], oni: [16, 18, '#c83a3a', 'cloth', 'rect'],
      usagi: [14, 16, '#f0eef8', 'fur', 'oval'], bolt: [8, 8, '#ffe060', 'gold', 'star'],
    };
    const s = shapes[name];
    const [w, h, c, m, shape] = s;
    const rows = [];
    for (let y = 0; y < h; y++) {
      let r = '';
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w * 2 - 1, v = (y + 0.5) / h * 2 - 1;
        let on = true;
        if (shape === 'oval') on = u * u + v * v < 1;
        if (shape === 'star') on = Math.abs(u) < 0.25 || Math.abs(v) < 0.25 || Math.abs(Math.abs(u) - Math.abs(v)) < 0.2;
        if (shape === 'cat') on = (x > 5 && x < 14 && y > 5) || ((x === 6 || x === 12) && y > 1 && y <= 5) || ((x === 7 || x === 13) && y > 2);
        const edge = on && (x === 0 || y === 0 || x === w - 1 || y === h - 1);
        r += on ? (edge ? 'o' : 'a') : '.';
      }
      rows.push(r);
    }
    const f = []; const n = name === 'cat' ? 6 : (name === 'ninja' ? 4 : (['slime', 'shuriken', 'crow', 'lantern', 'kite', 'crane', 'puff', 'tengu', 'skymine', 'meteor', 'satellite', 'starjelly', 'kasa', 'komainu', 'oni', 'usagi', 'bolt'].includes(name) ? 2 : 1));
    for (let i = 0; i < n; i++) f.push(rows);
    const spr = { w: w, h: h, pal: { o: ['#1c1a26', m], a: [c, m] }, frames: f };
    if (name === 'cat') spr.hands = [[14, 11], [14, 11], [8, 9], [17, 10], [15, 13], [9, 10]];
    return spr;
  }
  function sprite(name) {
    if (name === 'cat' && KC.Looks) { const c = KC.Looks.catSprite(); if (c) return c; }
    const S = KC.SPRITES;
    if (S && S[name]) return S[name];
    const fb = KC._fallback || (KC._fallback = {});
    return fb[name] || (fb[name] = fallbackSprite(name));
  }
  const bmCache = {};
  function bitmap(name, frame, flip) {
    const key = name + ':' + frame + ':' + (flip ? 1 : 0) + (name === 'cat' && KC.Looks ? KC.Looks.lookKey(KC.Looks.current()) : '');
    return bmCache[key] || (bmCache[key] = KC.Sim.bitmapFromSprite(sprite(name), frame, flip));
  }

  // ---- Game state ------------------------------------------------------------------
  const G = KC.Game = {
    state: 'title', time: 0, realTime: 0, runTime: 0,
    score: 0, streak: 0, combo: 0, flowRank: 0, flowPop: 0, best: 0, bestStreak: 0, flow: 1, flowActive: false, results: null,
    targets: [], fx: [], ghosts: [], texts: [], scheduled: [],
    hitstop: 0, slowmo: 0, slowScale: 1, shake: 0, flash: 0, flashColor: 0xffffffff,
    cat: { side: 1, state: 'idle', t: 0, swing: 1, hurt: 0, x: CX, y: GY, frame: 0 },
    mode: 'classic', worldX: 0,
    deathCause: '', overT: 0, lastArrival: 0, lastArrivalSide: 0, nextPatternAt: 0,
    heartT: 0, stats: { hits: 0, perfects: 0, misses: 0, maxTargets: 0, slashes: 0 },
    debug: false,
  };

  function difficulty() {
    const tPart = KC.clamp(G.runTime / T.rampTime, 0, 1);
    const sPart = KC.clamp(G.streak / 140, 0, 1);
    return KC.clamp(tPart * 0.7 + sPart * 0.3, 0, 1);
  }
  G.difficulty = difficulty;
  function heat() { return KC.clamp(G.streak / 50, 0, 1); }
  G.heat = heat;
  // slash colour tiers by streak
  function flowRank() { return KC.P ? KC.P.flowRankOf(G.combo) : (G.streak >= 50 ? 3 : G.streak >= 25 ? 2 : G.streak >= 10 ? 1 : 0); }
  G.flowRank = flowRank;
  // score multiplier of the flow rank (C x1, B x2, A x3, S x4)
  function flowMult() { return KC.P ? KC.P.FLOW[flowRank()].mult : 1 + G.streak / 10; }
  function tierColor(streak) {
    if (KC.Looks) return KC.Looks.trailColors(flowRank());
    if (streak >= 50) return [KC.hex('#ff4fd8'), KC.hex('#8a2cff')];
    if (streak >= 25) return [KC.hex('#ff7a2a'), KC.hex('#d8282a')];
    if (streak >= 10) return [KC.hex('#ffd84a'), KC.hex('#e08a1a')];
    return [KC.hex('#9ff0ff'), KC.hex('#3aa0e8')];
  }

  G.reset = function () {
    Sim.reset();
    G.time = 0; G.runTime = 0; G.score = 0; G.streak = 0; G.combo = 0; G.flowRank = flowRank; G.flowPop = 0; G.flow = 1; G.flowActive = false;
    G.targets.length = 0; G.fx.length = 0; G.ghosts.length = 0; G.texts.length = 0; G.scheduled.length = 0;
    G.hitstop = 0; G.slowmo = 0; G.slowScale = 1; G.shake = 0; G.flash = 0;
    G.cat.state = 'idle'; G.cat.t = 0; G.cat.hurt = 0; G.cat.side = 1; G.cat.x = CX; G.cat.y = GY; G.worldX = 0;
    G.deathCause = ''; G.overT = 0; G.lastArrival = 0.6; G.lastArrivalSide = 0;
    G.stats = { hits: 0, perfects: 0, misses: 0, maxTargets: 0, slashes: 0 };
  };
  G.start = function (mode) {
    if (mode) G.mode = mode;
    G.reset();
    if (KC.Specials) KC.Specials.reset();
    loadBest();
    G.state = 'play';
    G.results = null;
    if (KC.P) KC.P.runStart(G.mode);
    sfx('init');
    if (G.mode === 'runner' && KC.Runner) KC.Runner.start();
    // first target arrives gently after ~1.6 s
    G.lastArrival = 1.0;
  };

  G.toTitle = function () {
    G.mode = 'classic'; G.reset(); loadBest(); G.state = 'title'; sfx('stopMusic'); sfx('stopSky');
    if (KC.Menu) KC.Menu.open('home');
  };

  // ---- Director: schedules targets by their ARRIVAL time at the strike zone ----------
  function pickType(d) {
    let total = 0;
    const opts = [];
    for (const name in TYPES) {
      const t = TYPES[name];
      if (d < t.minD) continue;
      let w = t.weight;
      if (name === 'shuriken' || name === 'bomb') w *= 0.6 + d;
      opts.push([name, w]); total += w;
    }
    let r = Math.random() * total;
    for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
    return opts[0][0];
  }
  // How long from spawn until the target centre is `strikeDx` px from the cat, given difficulty.
  function plan(type, d) {
    const m = TYPES[type].motion;
    const strikeDx = 34;
    if (m === 'run') { const v = KC.lerp(44, 125, d) * KC.rand(0.9, 1.12); return { v: v, travel: (172 - strikeDx) / v }; }
    if (m === 'hop') { const v = KC.lerp(38, 92, d) * KC.rand(0.9, 1.1); return { v: v, travel: (172 - strikeDx) / v }; }
    if (m === 'straight') { const v = KC.lerp(150, 215, d) * KC.rand(0.92, 1.08); return { v: v, travel: (172 - strikeDx) / v }; }
    // thrown: total flight time Tf from x=172 to x=3; strike at fraction (172-34)/(169)
    const Tf = KC.lerp(2.25, 0.85, d) * KC.rand(0.92, 1.1);
    return { v: 0, Tf: Tf, travel: Tf * (172 - strikeDx) / 169 };
  }
  function schedule(type, side, arrival, d) {
    if (KC.Specials) type = KC.Specials.maybeGold(type, false);
    const p = plan(type, d);
    G.scheduled.push({ type: type, side: side, spawnAt: arrival - p.travel, arrival: arrival, p: p });
  }
  // Generate the next pattern of arrivals after G.lastArrival.
  function nextPattern() {
    const d = difficulty();
    const gap = KC.lerp(T.gap[0], T.gap[1], d) * KC.rand(0.85, 1.2);
    const minSwitch = KC.lerp(T.minSwitch[0], T.minSwitch[1], d);
    let side = G.lastArrivalSide === 0 ? (Math.random() < 0.5 ? -1 : 1)
      : (Math.random() < 0.6 ? -G.lastArrivalSide : G.lastArrivalSide);
    const roll = Math.random();
    let seq; // list of [dtFromPrev, side, type]
    if (d > 0.2 && roll < 0.18) { // ping-pong
      const n = KC.irand(3, d > 0.6 ? 5 : 4);
      seq = []; for (let i = 0; i < n; i++) seq.push([i ? gap * 0.9 : gap, i % 2 ? -side : side, pickType(d)]);
    } else if (d > 0.1 && roll < 0.33) { // double on one side
      seq = [[gap, side, pickType(d)], [Math.max(0.22, gap * 0.55), side, pickType(d)]];
    } else if (d > 0.45 && roll < 0.42) { // triple burst on one side
      seq = [[gap, side, pickType(d)], [0.25, side, pickType(d)], [0.25, side, pickType(d)]];
    } else {
      seq = [[gap, side, pickType(d)]];
    }
    let t = Math.max(G.lastArrival, G.time + 0.2);
    let prevSide = G.lastArrivalSide;
    for (const [dt, s, type] of seq) {
      let step = dt;
      if (prevSide !== 0 && s !== prevSide) step = Math.max(step, minSwitch);
      else step = Math.max(step, 0.2);
      t += step;
      schedule(type, s, t, d);
      prevSide = s;
    }
    G.lastArrival = t; G.lastArrivalSide = prevSide;
  }
  function updateDirector() {
    // keep ~4.5 s of arrivals planned ahead (longest travel time is ~3.6 s)
    let guard = 0;
    const hold = KC.Specials && KC.Specials.hold();
    while (!hold && G.lastArrival < G.time + 4.5 && guard++ < 10) nextPattern();
    for (let i = G.scheduled.length - 1; i >= 0; i--) {
      const s = G.scheduled[i];
      if (G.time >= s.spawnAt) { spawnTarget(s); G.scheduled.splice(i, 1); }
    }
  }

  function spawnTarget(s) {
    const def = TYPES[s.type];
    const spr = sprite(def.sprite);
    const side = s.side;
    const late = Math.max(0, G.time - s.spawnAt); // spawned late -> advance along the path
    const t = {
      type: s.type, def: def, side: side, w: spr.w, h: spr.h, x: CX + side * 172, y: 0, vx: 0, vy: 0,
      a: 0, va: 0, age: 0, frame: 0, alive: true, p: s.p, hop: Math.random() * 0.3, arrival: s.arrival, inZone: false,
    };
    const m = def.motion;
    if (m === 'run' || m === 'hop') {
      t.vx = -side * s.p.v; t.y = GY - spr.h / 2;
    } else if (m === 'straight') {
      t.vx = -side * s.p.v; t.y = GY - 12 + KC.rand(-1, 1); t.va = -side * 22;
    } else {
      const Tf = s.p.Tf, g = 300 / (Tf * Tf); // same arc shape at every speed
      const y0 = KC.rand(78, 112), y1 = GY - 10;
      t.y = y0; t.vx = -side * 169 / Tf; t.vy = (y1 - y0 - 0.5 * g * Tf * Tf) / Tf; t.g = g;
      t.va = -side * KC.rand(4, 9);
      sfx('throwWhoosh', side);
    }
    if (late > 0) advanceTarget(t, late);
    G.targets.push(t);
  }

  function advanceTarget(t, dt) {
    const m = t.def.motion;
    t.age += dt;
    t.x += t.vx * dt;
    if (m === 'thrown') { t.vy += t.g * dt; t.y += t.vy * dt; t.a += t.va * dt; }
    else if (m === 'straight') { t.a += t.va * dt; t.frame = ((t.age * 16) | 0) % 2; }
    else if (m === 'run') { t.frame = ((t.age * 12) | 0) % 4; }
    else if (m === 'hop') {
      const period = 0.62;
      const ph = ((t.age + t.hop) % period) / period;
      const hgt = 16 * Math.sin(ph * Math.PI);
      t.y = GY - t.h / 2 - hgt;
      t.frame = (ph < 0.12 || ph > 0.92) ? 1 : 0;
    }
  }

  // ---- Slash ---------------------------------------------------------------------
  function dxOf(t) { return (t.x - CX) * t.side; }   // >0 = on its own side, distance from cat centre
  function slashable(t) {
    const dx = dxOf(t);
    return t.alive && dx <= T.reach && dx >= T.reachMin && t.y > GY - 70;
  }
  G.slashable = slashable;

  G.press = function (side) {
    if (KC.Menu && (G.state === 'title' || G.state === 'over')) { KC.Menu.key(side < 0 ? 'left' : 'right'); return; }
    if (G.state === 'title') { G.start(side < 0 || !KC.Runner ? 'classic' : 'runner'); return; }
    if (G.state === 'over') { if (G.overT > 0.55) G.start(); return; }
    if (G.state !== 'play') return;
    if (KC.Specials && KC.Specials.press(side)) return;
    if (G.mode === 'runner') { KC.Runner.press(side); return; }
    G.stats.slashes++;
    const cat = G.cat;
    cat.side = side; cat.state = 'slash'; cat.t = 0; cat.swing = -cat.swing;
    G.flowActive = true;
    // afterimages along the lunge
    for (let i = 0; i < 3; i++) G.ghosts.push({ x: CX + side * i * 2.5, side: side, frame: 2 + (i > 1 ? 1 : 0), life: 0.16 + i * 0.03, max: 0.16 + i * 0.03 });
    const hits = G.targets.filter((t) => t.side === side && slashable(t));
    const power = 0.5 + heat() * 0.5;
    sfx('slash', power);
    const arc = addArc(side, cat.swing);
    // katana wind blows loose debris off the strike zone
    const gx0 = side > 0 ? CX + 4 : CX - 46, gx1 = side > 0 ? CX + 46 : CX - 4;
    Sim.gust(gx0, GY - 14, gx1, GY - 1, side * 150, -110, 0.45);
    if (hits.length === 0) {
      // warm-up: before the first hit, swings at empty air are free unless something is close
      const near = G.targets.some((t) => t.alive && dxOf(t) < T.reach + 40);
      if (G.stats.hits === 0 && !near) { sfx('miss'); return; }
      const other = G.targets.some((t) => t.side === -side && slashable(t));
      die(other ? 'WRONG WAY' : 'MISS');
      sfx('miss');
      return;
    }
    arc.life = arc.max - 0.055; // a hit shows the full crescent at once (it is frozen by the hit-stop)
    let perfect = true;
    for (const t of hits) if (dxOf(t) > T.perfect) perfect = false;
    const multi = hits.length > 1;
    for (const t of hits) strike(t, side, cat.swing, perfect);
    // streak / score / flow
    const prev = G.streak;
    G.streak += hits.length;
    comboAdd(hits.length);
    G.stats.hits += hits.length;
    if (perfect) G.stats.perfects++;
    const fever = G.flow >= T.fever;
    let pts = 0;
    for (const t of hits) pts += t.def.score;
    pts = Math.round(pts * flowMult() * (perfect ? 1.5 : 1) * (fever ? 2 : 1) * (multi ? 1.5 : 1));
    if (KC.Looks) KC.Looks.trailParticles(CX + side * 3, GY - 11, side, flowRank());
    G.score += pts;
    G.flow = Math.min(1, G.flow + (perfect ? T.flowGainPerfect : T.flowGain) + (multi ? T.flowGainMulti : 0));
    const tx = hits[0].x, ty = hits[0].y;
    floatText(perfect ? 'PERFECT' : '+' + pts, tx, ty - 14, perfect ? KC.hex('#ffe060') : 0xffffffff, perfect ? 1 : 1);
    if (multi) floatText('x' + hits.length + ' CUT', tx, ty - 22, KC.hex('#ff9ae0'), 1);
    // hit-stop + shake, proportional to the hit
    const bomb = hits.some((t) => t.def.explode);
    G.hitstop = Math.max(G.hitstop, 0.045 + (perfect ? 0.03 : 0) + (multi ? 0.03 : 0) + heat() * 0.02);
    G.shake = Math.max(G.shake, 2 + (perfect ? 1.5 : 0) + heat() * 2 + (multi ? 1.5 : 0));
    if (perfect) { G.flash = Math.max(G.flash, 0.22); G.flashColor = 0xffffffff; }
    sfx('combo', G.streak);
    // milestone every 10
    if (Math.floor(G.streak / 10) > Math.floor(prev / 10)) {
      const lvl = Math.floor(G.streak / 10);
      G.slowmo = 0.32; G.slowScale = 0.3;
      G.flash = 0.5; G.flashColor = tierColor(G.streak)[0];
      G.fx.push({ type: 'ring', x: CX, y: GY - 10, r: 4, vr: 260, life: 0.35, max: 0.35, c: tierColor(G.streak)[0] });
      floatText(lvl * 10 + ' STREAK!', CX, 34, tierColor(G.streak)[0], 2);
      sfx('milestone', lvl);
    } else if (multi) { G.slowmo = 0.18; G.slowScale = 0.35; }
    if (bomb) G.shake = Math.max(G.shake, 5);
  };

  // Cut a target into physical pieces.
  function strike(t, side, swing, perfect, ax, ay) {
    t.alive = false;
    const def = t.def;
    if (KC.P && G.state === 'play') KC.P.cut(t, perfect);
    if (KC.Looks) KC.Looks.killFx(t.x, t.y, side, !!(def.golden || def.special));
    if (KC.Specials) KC.Specials.onCut(t, side);
    const spr = sprite(def.sprite);
    const flip = t.flip !== undefined ? t.flip : side > 0; // sprites face right; targets on the right face left
    const bm = KC.Sim.bitmapFromSprite(spr, t.frame, flip);
    // arc centre (cat chest) -> blade is radial, so the cut follows the radial direction with a tilt
    if (ax === undefined) { ax = CX + side * 3; ay = GY - 11; }
    const gy = t.groundY !== undefined ? t.groundY : GY;
    const radial = Math.atan2(t.y - ay, t.x - ax);
    const ang = radial + swing * side * KC.rand(0.25, 0.6);
    // world top-left of the (unrotated) bitmap; thrown/rotating targets: approximate by cutting the unrotated sprite
    const wx = t.x - t.w / 2, wy = t.y - t.h / 2;
    const cut = Sim.cutBitmap(bm, wx, wy, t.x + KC.rand(-1, 1), t.y + KC.rand(-1, 1), ang, 1.3);
    // blade travel direction at the target (tangent of the arc, in the swing direction)
    const tanX = -Math.sin(radial) * swing * side, tanY = Math.cos(radial) * swing * side;
    const kb = KC.lerp(120, 210, heat()) * (perfect ? 1.25 : 1);
    const hs = G.hitstop + 0.09;
    const pieces = [];
    const halves = [[cut.a, 1], [cut.b, -1]];
    for (const [half, sgn] of halves) {
      if (!half) continue;
      // which half is ahead of the blade: normal (nx, ny) dot tangent
      const ahead = (cut.nx * tanX + cut.ny * tanY) * sgn > 0;
      const push = ahead ? 150 : 45;
      const vx = side * kb * (ahead ? 1 : 0.6) + tanX * push * sgn * sgn + t.vx * 0.1 + cut.nx * sgn * 35;
      const vy = -KC.rand(60, 120) + tanY * push + cut.ny * sgn * 35 + Math.min(0, t.vy * 0.2);
      const b = Sim.makeBody(half, wx, wy, {
        vx: vx, vy: vy, a: 0, va: side * (ahead ? 1 : -0.6) * KC.rand(8, 16) * (swing || 1),
        mode: def.mode, breakSpeed: def.breakSpeed, white: hs, tag: def.explode ? 'bomb' : null,
      });
      if (b) pieces.push(b);
    }
    // edge pixels vaporised by the blade -> hot glints along the blade
    const e = cut.edge;
    for (let i = 0; i < e.length; i += 4) {
      const sp = KC.rand(60, 200);
      Sim.spawn(e[i], e[i + 1], side * sp * 0.6 + tanX * sp, tanY * sp - 30, KC.mix(e[i + 2], 0xffffffff, 0.6), e[i + 3], KC.rand(0.15, 0.4), Sim.F_SPARK | Sim.F_GLOW);
    }
    // material debris burst from the cut (real debris: settles into the grid)
    const nDeb = 10 + (heat() * 16) | 0;
    for (let i = 0; i < nDeb; i++) {
      const j = (Math.random() * (bm.w * bm.h)) | 0;
      if (bm.kind[j] === 255) continue;
      const sp = KC.rand(60, 220);
      Sim.spawn(t.x + KC.rand(-2, 2), t.y + KC.rand(-2, 2), side * sp * KC.rand(0.4, 1) + tanX * sp * 0.5, -KC.rand(40, 200) + tanY * sp * 0.4, bm.col[j], bm.kind[j], 0, 0);
    }
    // impact sparks (light)
    const [c1, c2] = tierColor(G.streak);
    const nSp = 12 + (heat() * 22) | 0 + (perfect ? 10 : 0);
    for (let i = 0; i < nSp; i++) {
      const a = Math.random() * Math.PI * 2, sp = KC.rand(60, 280);
      Sim.spawn(t.x, t.y, Math.cos(a) * sp + side * 60, Math.sin(a) * sp - 40, Math.random() < 0.5 ? c1 : 0xffffffff, K.ember, KC.rand(0.12, 0.35), Sim.F_SPARK | Sim.F_GLOW | (Math.random() < 0.5 ? Sim.F_NOCOLL : 0));
    }
    // shockwave
    G.fx.push({ type: 'ring', x: t.x, y: t.y, r: 2, vr: perfect ? 220 : 160, life: 0.18, max: 0.18, c: perfect ? 0xffffffff : c1 });
    G.fx.push({ type: 'slit', x: t.x, y: t.y, ang: ang, life: 0.12, max: 0.12, c: c1, len: 26 });
    // material specifics
    if (def.bleed === 'ink' || def.mode === 'splat') {
      const c = def.mode === 'splat' ? null : KC.hex('#5b2a86');
      const n = def.mode === 'splat' ? 30 : 36;
      for (let i = 0; i < n; i++) {
        const sp = KC.rand(40, 200);
        const j = (Math.random() * (bm.w * bm.h)) | 0;
        const cc = c || (bm.kind[j] !== 255 ? bm.col[j] : KC.hex('#3fae49'));
        Sim.spawn(t.x + KC.rand(-2, 2), t.y + KC.rand(-2, 2), side * sp * 0.8 + tanX * sp * 0.6 + KC.rand(-30, 30), -KC.rand(50, 210) + tanY * sp * 0.3,
          KC.shade(cc, KC.rand(0.8, 1.2)), def.mode === 'splat' ? K.goo : K.ink, 0, 0);
      }
    }
    if (def.coins) {
      for (let i = 0; i < 6; i++) {
        const cb = KC.Sim.bitmapFromSprite(sprite('coin'), 0, false);
        Sim.makeBody(cb, t.x - 2, t.y - 2, { vx: side * KC.rand(30, 160), vy: -KC.rand(120, 260), va: KC.rand(-20, 20), mode: 'bounce', breakSpeed: 9999 });
      }
      for (let i = 0; i < 14; i++) Sim.spawn(t.x, t.y, KC.rand(-90, 90) + side * 50, -KC.rand(60, 220), KC.hex('#ffe070'), K.gold, KC.rand(0.3, 0.8), Sim.F_SPARK | Sim.F_GLOW);
    }
    if (def.mode === 'bounce') { // steel: big spark shower + clang
      for (let i = 0; i < 30; i++) {
        const a = -Math.PI / 2 + KC.rand(-1.3, 1.3), sp = KC.rand(100, 340);
        Sim.spawn(t.x, t.y, Math.cos(a) * sp + side * 80, Math.sin(a) * sp, KC.hex('#fff4c0'), K.metal, KC.rand(0.2, 0.6), Sim.F_SPARK | Sim.F_GLOW);
      }
    }
    if (def.explode) {
      G.fx.push({ type: 'boom', x: t.x + side * 24, y: gy - 5, delay: 0.16, power: 1 });
    }
    sfx('impact', def.mat, perfect ? 1 : 0.75);
    // ground shock under the hit: loose debris hops
    Sim.gust(t.x - 14, gy - 6, t.x + 14, gy - 1, side * 30, -90, 0.25);
  }

  function addArc(side, swing, x, y) {
    if (x === undefined) { x = CX + side * 3; y = GY - 11; }
    const [c1, c2] = tierColor(G.streak);
    // angles in screen space for the RIGHT side: up-back (-1.9) to down-front (0.85); mirrored for left
    let a0 = -1.35, a1 = 1.05;
    if (swing < 0) { const tmp = a0; a0 = a1; a1 = tmp; }
    if (side < 0) { a0 = Math.PI - a0; a1 = Math.PI - a1; }
    const f = { type: 'arc', side: side, a0: a0, a1: a1, life: 0.17, max: 0.17, c1: c1, c2: c2, heat: heat(), x: x, y: y, wk: KC.Looks ? KC.Looks.trailWidth(flowRank()) : 1 };
    G.fx.push(f);
    return f;
  }

  function floatText(s, x, y, c, scale) {
    G.texts.push({ s: s, x: x, y: y, c: c, scale: scale || 1, life: 0.75, max: 0.75 });
  }

  function die(cause) {
    if (G.state !== 'play') return;
    G.state = 'over'; G.deathCause = cause; G.overT = 0;
    G.cat.state = 'hurt'; G.cat.t = 0;
    G.slowmo = 0.9; G.slowScale = 0.25;
    G.shake = 6; G.flash = 0.6; G.flashColor = KC.hex('#ff3040');
    G.best = Math.max(G.best, G.score); G.bestStreak = Math.max(G.bestStreak, G.streak);
    try { if (typeof localStorage !== 'undefined') localStorage.setItem('kc_best_' + G.mode, JSON.stringify({ s: G.best, k: G.bestStreak })); } catch (e) { /* ignore */ }
    sfx('hurt'); sfx('gameOver'); sfx('stopMusic');
    if (KC.P) {
      if (G.mode === 'runner' && KC.Runner) { const R = KC.Runner; KC.P.runnerInfo(Math.max(R.peak, 0), G.worldX, R.isleLands || 0); }
      try { G.results = KC.P.runEnd(G.score, G.streak); } catch (e) { G.results = null; if (typeof console !== 'undefined') console.error(e); }
      if (G.results) G.best = G.results.best;
    }
    if (KC.Menu) KC.Menu.open('results');
  }
  G.die = die;
  function loadBest() {
    G.best = 0; G.bestStreak = 0;
    if (KC.Save && KC.Save.data) { G.best = KC.Save.data.best[G.mode] || 0; G.bestStreak = KC.Save.data.bestStreak[G.mode] || 0; return; }
    try {
      if (typeof localStorage !== 'undefined') {
        const b = JSON.parse(localStorage.getItem('kc_best_' + G.mode) || localStorage.getItem(G.mode === 'classic' ? 'kc_best' : '-') || 'null');
        if (b) { G.best = b.s || 0; G.bestStreak = b.k || 0; }
      }
    } catch (e) { /* ignore */ }
  }
  loadBest();

  // ---- Update ---------------------------------------------------------------------
  G.update = function (dtReal) {
    dtReal = Math.min(dtReal, 1 / 20);
    G.realTime += dtReal;
    if (KC.Specials) KC.Specials.update(dtReal);
    G.shake = Math.max(0, G.shake - dtReal * 22);
    G.flash = Math.max(0, G.flash - dtReal * 3.5);
    if (G.state === 'over') G.overT += dtReal;
    // slash arcs run on real time so the full crescent is visible during the hit-stop freeze
    for (let i = G.fx.length - 1; i >= 0; i--) {
      const f = G.fx[i];
      if (f.type !== 'arc') continue;
      f.life -= dtReal * (G.hitstop > 0 ? 0.35 : 1);
      if (f.life <= 0) G.fx.splice(i, 1);
    }
    if (G.hitstop > 0) { G.hitstop -= dtReal; return; }
    let dt = dtReal;
    if (G.slowmo > 0) { G.slowmo -= dtReal; dt *= G.slowScale; }
    G.time += dt;
    const cat = G.cat;
    cat.t += dt;
    for (let i = G.ghosts.length - 1; i >= 0; i--) { G.ghosts[i].life -= dt; if (G.ghosts[i].life <= 0) G.ghosts.splice(i, 1); }
    if (G.state === 'play') {
      if (KC.P) KC.P.tick(dtReal);
      if (G.flowPop > 0) G.flowPop -= dtReal;
      // flow aura: A and S rank make the cat glow
      const fr = flowRank();
      if (fr >= 2 && Math.random() < dt * (fr === 3 ? 40 : 18)) {
        const [c1] = tierColor(G.streak);
        Sim.spawn(G.cat.x + KC.rand(-8, 8), G.cat.y - KC.rand(2, 18), KC.rand(-10, 10), -KC.rand(20, 50), Math.random() < 0.4 ? 0xffffffff : c1, K.ember, KC.rand(0.25, 0.5), Sim.F_SPARK | Sim.F_GLOW | Sim.F_NOCOLL);
      }
    }
    if (G.mode === 'runner' && KC.Runner) KC.Runner.update(dt); else classicUpdate(dt);
    updateFx(dt);
    Sim.step(dt);
  };

  function classicUpdate(dt) {
    const cat = G.cat;
    if (cat.state === 'slash' && cat.t > 0.2) { cat.state = 'idle'; cat.t = 0; }
    if (G.state === 'play') {
      G.runTime += dt;
      const d = difficulty();
      updateDirector();
      if (G.flowActive && !(KC.Specials && KC.Specials.hold())) {
        G.flow -= KC.lerp(T.flowDrain[0], T.flowDrain[1], d) * dt;
        if (G.flow <= 0) { G.flow = 0; die('FLOW BROKEN'); }
        if (G.flow < 0.28) {
          G.heartT -= dt;
          if (G.heartT <= 0) { G.heartT = 0.55; sfx('heartbeat'); }
        }
      }
      sfx('setIntensity', G.state === 'play' ? Math.max(heat(), G.flowActive ? 0.16 : 0) : 0);
    }
    // targets
    let alive = 0;
    for (let i = G.targets.length - 1; i >= 0; i--) {
      const t = G.targets[i];
      if (!t.alive) { G.targets.splice(i, 1); continue; }
      advanceTarget(t, dt);
      alive++;
      t.inZone = slashable(t);
      t.glow = t.inZone && G.state === 'play' ? (dxOf(t) <= T.perfect ? 'gold' : 'white') : null;
      if (G.state === 'play') {
        const edge = dxOf(t) - t.w / 2;
        const lowEnough = t.y + t.h / 2 > GY - 30;
        if (edge <= T.bodyHit && lowEnough) {
          // the target hits the cat
          if (t.def.explode) { G.fx.push({ type: 'boom', x: t.x, y: t.y, delay: 0, power: 1 }); }
          t.alive = false;
          const bm = KC.Sim.bitmapFromSprite(sprite(t.def.sprite), t.frame, t.side > 0);
          const b = Sim.makeBody(bm, t.x - t.w / 2, t.y - t.h / 2, { vx: t.side * 60, vy: -120, va: t.side * 8, mode: t.def.mode, breakSpeed: 40 });
          die('TOO SLOW');
        }
      } else if (dxOf(t) < -40) t.alive = false;
    }
    G.stats.maxTargets = Math.max(G.stats.maxTargets, alive);
  }

  function updateFx(dt) {
    for (let i = G.fx.length - 1; i >= 0; i--) {
      const f = G.fx[i];
      if (f.type === 'boom') {
        f.delay -= dt;
        if (f.delay <= 0) {
          Sim.explode(f.x, f.y, 19, 320);
          G.fx.push({ type: 'ring', x: f.x, y: f.y, r: 3, vr: 300, life: 0.3, max: 0.3, c: KC.hex('#ffd27a') });
          G.shake = Math.max(G.shake, 7); G.flash = Math.max(G.flash, 0.45); G.flashColor = KC.hex('#ffb060');
          G.hitstop = Math.max(G.hitstop, 0.06);
          sfx('explosion', 1);
          G.fx.splice(i, 1);
        }
        continue;
      }
      if (f.type === 'arc') continue;
      f.life -= dt;
      if (f.type === 'ring') f.r += f.vr * dt;
      if (f.update) f.update(f, dt);
      if (f.life <= 0) G.fx.splice(i, 1);
    }
    for (let i = G.texts.length - 1; i >= 0; i--) {
      const t = G.texts[i]; t.life -= dt; if (!t.fixed) t.y -= 14 * dt;
      if (t.life <= 0) G.texts.splice(i, 1);
    }
  }

  // ---- Render ---------------------------------------------------------------------
  let bgStatic = null;
  G.render = function (fb) {
    if (!bgStatic) {
      bgStatic = KC.makeFB(W, H);
      if (KC.Background) KC.Background.paintStatic(bgStatic);
      else for (let y = 0; y < GY; y++) KC.rect(bgStatic, 0, y, W, 1, KC.mix(KC.hex('#0b0a1a'), KC.hex('#2a1f45'), y / GY));
    }
    const hot = G.state === 'play' ? heat() : 0;
    if (G.mode === 'runner' && KC.Background && KC.Background.paintParallax) KC.Background.paintParallax(fb, G.worldX, G.realTime, hot, KC.Runner ? KC.Runner.camY : 0);
    else if (KC.Dojos && G.mode === 'classic') KC.Dojos.paint(fb, null, G.realTime, hot);
    else {
      fb.px.set(bgStatic.px);
      if (KC.Background) KC.Background.paintAnimated(fb, G.realTime, hot);
      if (G.mode === 'runner') KC.rect(fb, 0, GY, W, H - GY, KC.hex('#0c0918'));
    }
    if (G.mode === 'runner' && KC.Runner) KC.Runner.renderBack(fb);
    Sim.render(fb);
    if (G.mode === 'classic') drawZoneMarks(fb);
    for (const t of G.targets) drawTarget(fb, t);
    if (KC.Specials && G.state === 'play') KC.Specials.render(fb);
    if (G.mode === 'runner' && KC.Runner) KC.Runner.renderFront(fb);
    drawCat(fb);
    for (const f of G.fx) drawFx(fb, f);
    if (G.flash > 0) {
      const a = Math.min(0.6, G.flash) * 0.55;
      const px = fb.px, c = G.flashColor;
      for (let i = 0; i < px.length; i++) px[i] = KC.mix(px[i], c, a);
    }
    for (const t of G.texts) {
      const k = t.life / t.max;
      if (k < 0.25 && ((G.realTime * 30) | 0) % 2) continue;
      KC.text(fb, t.s, t.x | 0, t.y | 0, t.c, t.scale, 'center', KC.hex('#140c20'));
    }
    if (G.noHUD) return;   // clean frames for posters and captures
    drawHUD(fb);
    if (G.mode === 'runner' && KC.Runner && G.state !== 'title' && !(KC.Menu && G.state === 'over')) KC.Runner.drawHUD(fb);
  };

  function drawZoneMarks(fb) {
    // subtle ground ticks at the reach and perfect distances
    const c = KC.hex('#8f86b0'), cp = KC.hex('#c8b070');
    for (const s of [-1, 1]) {
      const xr = CX + s * T.reach, xp = CX + s * T.perfect;
      KC.pblend(fb, xr, GY, c, 0.5); KC.pblend(fb, xr, GY + 1, c, 0.3);
      KC.pblend(fb, xp, GY, cp, 0.45);
    }
  }

  function drawTarget(fb, t) {
    const spr = sprite(t.def.sprite);
    const flip = t.flip !== undefined ? t.flip : t.side > 0;
    const bm = bitmap(t.def.sprite, t.frame, flip);
    const pivX = t.w / 2, pivY = t.h / 2;
    if (t.glow) {
      // glow outline: white = in reach, gold = perfect range (classic) / next dash target (runner)
      const blink = t.glow === 'gold' ? KC.hex('#ffe060') : (((G.realTime * 20) | 0) % 2 ? 0xffffffff : KC.hex('#cfe8ff'));
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) Sim.drawBitmap(fb, bm, pivX, pivY, t.x + ox, t.y + oy, t.a, blink);
    }
    Sim.drawBitmap(fb, bm, pivX, pivY, t.x, t.y, t.a, 0);
    if (t.def.explode) { // fuse spark
      const fx = t.x + (flip ? -3 : 3), fy = t.y - t.h / 2 - 1;
      KC.pset(fb, fx, fy, ((G.realTime * 24) | 0) % 2 ? KC.hex('#fff2a0') : KC.hex('#ff7a2a'));
      if (Math.random() < 0.5) Sim.spawn(fx, fy, KC.rand(-20, 20), -KC.rand(20, 60), KC.hex('#ffb040'), K.ember, 0.2, Sim.F_SPARK | Sim.F_NOCOLL);
    }
  }

  function drawCat(fb) {
    const cat = G.cat;
    const spr = sprite('cat');
    let frame = ((G.realTime * 2.2) | 0) % 2, lunge = 0, feetY = GY;
    const runner = G.mode === 'runner' && G.state !== 'title';
    if (runner) { frame = cat.frame; feetY = Math.round(cat.y); }
    else if (cat.state === 'slash') {
      const t = cat.t;
      frame = t < 0.09 ? 3 : 4;
      lunge = t < 0.03 ? t / 0.03 : Math.max(0, 1 - (t - 0.03) / 0.15);
      lunge *= 7;
    } else if (cat.state === 'hurt') {
      frame = 5; lunge = -Math.min(1, cat.t * 6) * 6;
    }
    const flip = cat.side < 0;
    const x = runner ? cat.x : CX + cat.side * lunge;
    cat.x = x;
    const bm = bitmap('cat', frame, flip);
    // afterimages
    const [c1] = tierColor(G.streak);
    for (const g of G.ghosts) {
      const gb = bitmap('cat', g.frame, g.side < 0);
      const k = g.life / g.max;
      const gx = Math.round(g.x - spr.w / 2), gy = Math.round(g.y !== undefined ? g.y : GY) - spr.h;
      for (let yy = 0; yy < spr.h; yy++) for (let xx = 0; xx < spr.w; xx++) {
        if (gb.kind[yy * spr.w + xx] === 255) continue;
        if (KC.dither(gx + xx, gy + yy) > k * 0.9) continue;
        KC.pblend(fb, gx + xx, gy + yy, c1, 0.55);
      }
    }
    const left = Math.round(x - spr.w / 2), top = feetY - spr.h;
    const hurtBlink = cat.state === 'hurt' && ((G.realTime * 16) | 0) % 2;
    const rot = runner ? (cat.rot || 0) : 0;
    Sim.drawBitmap(fb, bm, spr.w / 2, spr.h / 2, left + spr.w / 2, top + spr.h / 2, rot, hurtBlink ? KC.hex('#ff5060') : 0);
    // katana
    const hands = spr.hands || [[14, 11], [14, 11], [8, 9], [17, 10], [15, 13], [9, 10]];
    let [hx, hy] = hands[frame] || hands[0];
    if (flip) hx = spr.w - 1 - hx;
    if (rot) { // rotate the paw position with the spinning body
      const lx = hx - spr.w / 2, ly = hy - spr.h / 2, cr = Math.cos(rot), sr = Math.sin(rot);
      hx = spr.w / 2 + lx * cr - ly * sr; hy = spr.h / 2 + lx * sr + ly * cr;
    }
    hx += left; hy += top;
    let ang;
    if (runner && cat.state !== 'hurt') {
      if (cat.state === 'dash') ang = cat.dashAng;
      else if (cat.state === 'air') ang = cat.side > 0 ? 0.9 - Math.min(1.6, cat.t * 5) : Math.PI - 0.9 + Math.min(1.6, cat.t * 5);
      else ang = cat.side > 0 ? -0.55 + Math.sin(G.realTime * 12) * 0.08 : Math.PI + 0.55;
    } else if (cat.state === 'slash') {
      const arc = G.fx.find((f) => f.type === 'arc');
      if (arc) { const p = Math.min(1, (arc.max - arc.life) / 0.06); ang = KC.lerp(arc.a0, arc.a1, easeOut(p)); }
      else ang = cat.side > 0 ? 0.6 : Math.PI - 0.6;
    } else if (cat.state === 'hurt') ang = cat.side > 0 ? 2.3 : Math.PI - 2.3;
    else {
      const bob = Math.sin(G.realTime * 2.2) * 0.05;
      ang = cat.side > 0 ? -0.75 + bob : Math.PI + 0.75 - bob;
    }
    drawKatana(fb, hx, hy, ang + rot, cat.state === 'slash' || cat.state === 'dash' ? 19 : 15);
  }
  function easeOut(p) { return 1 - (1 - p) * (1 - p) * (1 - p); }

  function drawKatana(fb, hx, hy, ang, len) {
    if (KC.Looks) { KC.Looks.drawKatana(fb, hx, hy, ang, len); return; }
    const ca = Math.cos(ang), sa = Math.sin(ang);
    // handle (behind the hand)
    for (let i = -4; i < 0; i++) KC.pset(fb, Math.round(hx + ca * i), Math.round(hy + sa * i), i === -4 ? KC.hex('#d8a840') : KC.hex('#4a2438'));
    // guard
    KC.pset(fb, Math.round(hx - sa), Math.round(hy + ca), KC.hex('#d8a840'));
    KC.pset(fb, Math.round(hx + sa), Math.round(hy - ca), KC.hex('#d8a840'));
    // blade: back edge + bright edge, slight curve
    for (let i = 1; i <= len; i++) {
      const curve = (i / len) * (i / len) * 1.2;
      const bx = hx + ca * i + sa * curve, by = hy + sa * i - ca * curve;
      KC.pset(fb, Math.round(bx), Math.round(by), i === len ? 0xffffffff : KC.hex('#c8d4f0'));
      KC.pset(fb, Math.round(bx + sa * 0.8), Math.round(by - ca * 0.8), KC.hex('#6a7498'));
    }
    const tipx = Math.round(hx + ca * len), tipy = Math.round(hy + sa * len);
    KC.padd(fb, tipx, tipy, 60, 60, 70);
  }

  function drawFx(fb, f) {
    const k = f.life / f.max;
    if (f.type === 'arc') return drawArc(fb, f, k);
    if (KC.Looks && (f.type === 'bolt' || f.type === 'void' || f.type === 'inkslash')) return KC.Looks.drawFx(fb, f, k);
    if (f.type === 'ring') {
      const r = f.r, n = Math.max(12, (r * 6) | 0);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2;
        const x = f.x + Math.cos(a) * r, y = f.y + Math.sin(a) * r * 0.8;
        if (KC.dither(x | 0, y | 0) > k + 0.1) continue;
        KC.pset(fb, x, y, k > 0.5 ? 0xffffffff : f.c);
      }
    }
    if (f.type === 'slit') {
      // a thin bright line where the blade passed through the target
      const ca = Math.cos(f.ang), sa = Math.sin(f.ang), L = f.len * (1.2 - k * 0.4);
      for (let i = -L; i <= L; i++) {
        const tt = 1 - Math.abs(i) / L;
        if (tt * k < 0.15) continue;
        KC.pset(fb, f.x + ca * i, f.y + sa * i, tt * k > 0.5 ? 0xffffffff : f.c);
      }
    }
  }

  // Crescent slash: sweeps from a0 to a1 in ~60 ms, then thins out and dithers away.
  function drawArc(fb, f, k) {
    const age = f.max - f.life;
    const sweep = easeOut(Math.min(1, age / 0.06));
    const fade = Math.max(0, (age - 0.05) / (f.max - 0.05)); // 0 -> 1 after the sweep
    const R1 = 39 + f.heat * 3, thick = (20 + f.heat * 4) * (f.wk || 1);
    const aCur = KC.lerp(f.a0, f.a1, sweep);
    const span = f.a1 - f.a0;
    const x0 = Math.max(0, (f.x - R1 - 1) | 0), x1 = Math.min(W - 1, (f.x + R1 + 1) | 0);
    const y0 = Math.max(0, (f.y - R1 - 1) | 0), y1 = Math.min(GY, (f.y + R1 + 1) | 0);
    const px = fb.px;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - f.x, dy = (y + 0.5 - f.y);
      const r = Math.hypot(dx, dy);
      if (r > R1 || r < R1 - thick - 2) continue;
      let a = Math.atan2(dy, dx);
      // position along the sweep (0 = start, 1 = end); handle angle wrap
      let u = (a - f.a0) / span;
      if (u < 0 || u > 1) { a += a < 0 ? Math.PI * 2 : -Math.PI * 2; u = (a - f.a0) / span; }
      if (u < 0 || u > sweep) continue;
      // crescent: thickest in the middle of the sweep, thin at both ends, eaten from the tail as it fades
      const prof = Math.sin(Math.PI * KC.clamp(u, 0, 1));
      const th = thick * prof * (1 - fade * 0.85);
      const inner = R1 - th;
      if (r < inner) continue;
      if (u < fade * 0.9) continue;
      const depth = (R1 - r) / Math.max(1, th);    // 0 at outer edge -> 1 at inner edge
      const lead = (sweep - u) * span;              // radians behind the leading edge
      let c;
      if (r > R1 - 1.6 || Math.abs(lead) < 0.1) c = 0xffffffff;
      else if (depth < 0.32) c = f.c1;
      else c = f.c2;
      // dither out the inner part and the fading tail
      const th2 = depth * 1.1 + fade * 0.9;
      if (KC.dither(x, y) < th2 - 0.45) continue;
      const i = y * W + x;
      px[i] = depth > 0.7 ? KC.mix(px[i], c, 0.6) : c;
    }
  }

  // consecutive successful cuts -> flow rank C/B/A/S (a rank-up pops on the HUD)
  function comboAdd(n) {
    G.combo += n;
    const up = KC.P ? KC.P.combo(G.combo) : 0;
    if (up) {
      G.flowPop = 0.9;
      const c = KC.hex(KC.P.FLOW[up].color);
      G.fx.push({ type: 'ring', x: G.cat.x, y: G.cat.y - 10, r: 4, vr: 300, life: 0.3, max: 0.3, c: c });
      sfx('flowUp', up);
    }
  }
  function comboBreak() {
    if (G.combo >= 10) floatText('FLOW BROKEN', G.cat.x, G.cat.y - 34, KC.hex('#ff7080'), 1);
    G.combo = 0;
    if (KC.P) KC.P.combo(0);
  }
  function bar(fb, x, y, w, h, frac, c, bg) {
    KC.rect(fb, x - 1, y - 1, w + 2, h + 2, KC.hex('#140c20'));
    KC.rect(fb, x, y, w, h, bg);
    KC.rect(fb, x, y, Math.round(w * KC.clamp(frac, 0, 1)), h, c);
  }

  function drawFlowRank(fb) {
    if (!KC.P) return;
    const shadow = KC.hex('#140c20');
    const fr = flowRank(), F = KC.P.FLOW[fr];
    const pop = Math.max(0, G.flowPop);
    const sc = pop > 0.6 ? 4 : 3;
    const c = pop > 0 && ((G.realTime * 16) | 0) % 2 ? 0xffffffff : KC.hex(F.color);
    const x = W - 9, y = 12;
    KC.text(fb, F.id, x, y, c, sc, 'right', shadow);
    KC.text(fb, 'X' + F.mult, x - sc * 4 - 2, y + sc * 5 - 5, KC.hex(F.color), 1, 'right', shadow);
    if (fr < 3) {   // progress to the next rank
      const a = F.at, b = KC.P.FLOW[fr + 1].at, w = 18;
      const fx = x - w + 1, fy = y + sc * 5 + 2;
      KC.rect(fb, fx, fy, w, 1, KC.hex('#2a2040'));
      KC.rect(fb, fx, fy, Math.round(w * KC.clamp((G.combo - a) / (b - a), 0, 1)), 1, KC.hex(KC.P.FLOW[fr + 1].color));
    }
  }
  function drawToasts(fb) {
    const M = KC.Missions;
    if (!M || !M.toasts.length) return;
    const t = M.toasts[0];
    t.t -= 1 / 60;
    if (t.t <= 0) { M.toasts.shift(); return; }
    const shadow = KC.hex('#140c20');
    const y = H - 22;
    KC.text(fb, t.s, CX, y, KC.hex('#7dffb0'), 1, 'center', shadow);
    KC.text(fb, t.sub, CX, y + 8, 0xffffffff, 1, 'center', shadow);
  }
  function drawHUD(fb) {
    const shadow = KC.hex('#140c20');
    if (KC.Menu && (G.state === 'title' || G.state === 'over')) {
      if (G.state === 'over' && G.overT < 0.35) return;
      KC.Menu.render(fb); return;
    }
    if (G.state === 'play') { drawFlowRank(fb); drawToasts(fb); if (KC.Specials) KC.Specials.drawHUD(fb); }
    if (G.state === 'title') {
      KC.text(fb, 'KATANA CAT', CX + 1, 13, KC.hex('#5a1f3a'), 3, 'center', null);
      KC.text(fb, 'KATANA CAT', CX, 12, KC.hex('#ffe9c8'), 3, 'center', null);
      const blink = ((G.realTime * 2) | 0) % 2;
      KC.text(fb, '< CLASSIC', CX - 22, 96, blink ? 0xffffffff : KC.hex('#cfc4ff'), 1, 'right', shadow);
      KC.text(fb, 'RUNNER >', CX + 22, 96, blink ? 0xffffffff : KC.hex('#cfc4ff'), 1, 'left', shadow);
      KC.text(fb, 'STAND AND SLASH', CX - 22, 104, KC.hex('#8f86b0'), 1, 'right', shadow);
      KC.text(fb, 'DASH ENEMY TO ENEMY', CX + 22, 104, KC.hex('#8f86b0'), 1, 'left', shadow);
      KC.text(fb, 'PRESS AN ARROW TO PICK A MODE', CX, 118, KC.hex('#cfc4ff'), 1, 'center', shadow);
      return;
    }
    // flow meter (top centre)
    const fever = G.flow >= T.fever;
    let fc = G.flow < 0.28 ? (((G.realTime * 8) | 0) % 2 ? KC.hex('#ff3040') : KC.hex('#ff9090')) : (fever ? KC.mix(KC.hex('#ffd84a'), 0xffffffff, (Math.sin(G.realTime * 18) + 1) * 0.25) : KC.hex('#9ff0ff'));
    bar(fb, CX - 50, 6, 100, 4, G.flow, fc, KC.hex('#2a2040'));
    KC.pset(fb, CX - 50 + Math.round(100 * T.fever), 5, KC.hex('#ffd84a'));
    KC.text(fb, 'FLOW', CX - 54, 6, KC.hex('#cfc4ff'), 1, 'right', shadow);
    if (fever) KC.text(fb, 'X2', CX + 54, 6, KC.hex('#ffd84a'), 1, 'left', shadow);
    // streak (big)
    if (G.streak > 0) {
      const [c1] = tierColor(G.streak);
      const sc = G.streak >= 25 ? 3 : 2;
      KC.text(fb, String(G.streak), CX, 15, c1, sc, 'center', shadow);
    }
    KC.text(fb, String(G.score), 4, 4, 0xffffffff, 1, 'left', shadow);
    KC.text(fb, 'BEST ' + (KC.P ? KC.P.fmtNum(G.best) : G.bestStreak), W - 4, 4, KC.hex('#8f86b0'), 1, 'right', shadow);
    if (G.state === 'over' && G.overT > 0.35) {
      const px = fb.px;
      const a = Math.min(0.55, (G.overT - 0.35) * 2);
      for (let i = 0; i < px.length; i++) px[i] = KC.mix(px[i], KC.hex('#0a0614'), a);
      KC.text(fb, G.deathCause, CX, 40, KC.hex('#ff5060'), 3, 'center', KC.hex('#3a0a18'));
      KC.text(fb, 'STREAK ' + G.streak + '    SCORE ' + G.score, CX, 64, 0xffffffff, 1, 'center', shadow);
      const nb = G.streak >= G.bestStreak && G.streak > 0;
      KC.text(fb, nb ? 'NEW BEST!' : 'BEST STREAK ' + G.bestStreak, CX, 74, KC.hex('#ffd84a'), 1, 'center', shadow);
      if (G.overT > 0.55 && ((G.realTime * 2) | 0) % 2) KC.text(fb, 'ARROW: RETRY    R: MODES', CX, 90, KC.hex('#cfc4ff'), 1, 'center', shadow);
    }
    if (G.debug) {
      const c = Sim.counts();
      KC.text(fb, 'P' + c.particles + ' B' + c.bodies + ' C' + c.cells + ' D' + difficulty().toFixed(2) + ' F' + (KC._fps || 0), 4, H - 8, 0xffffffff, 1, 'left', shadow);
    }
  }

  // helpers shared with src/runner.js
  G.lib = { sfx: sfx, sprite: sprite, bitmap: bitmap, strike: strike, addArc: addArc, floatText: floatText,
    tierColor: tierColor, heat: heat, die: die, easeOut: easeOut, TYPES: TYPES, comboAdd: comboAdd, comboBreak: comboBreak, flowMult: flowMult };

  // debris and pieces hitting the ground make small sounds
  Sim.onLand = function (k, p) { if (p > 0.35) sfx('land', p * 0.6); };
  Sim.onBodyImpact = function (b, speed) { if (speed > 120 && b.hits < 3) sfx('land', Math.min(1, speed / 350)); };
  Sim.reset();
})();
