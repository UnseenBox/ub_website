// Katana Cat - special gameplay moments:
//  * EXECUTION DUEL: now and then the IRON SAMURAI comes (clear warning: gong + banner). When it reaches the cat, time
//    slows down and the player alternates LEFT / RIGHT: every alternate press is a katana cut that fills the execution
//    meter; pressing the same side twice does nothing (holding never helps). Full meter = finishing blow. Running out
//    of time = the samurai shoves the cat (combo lost, flow drops) and walks away: no death, no hidden help either.
//    Classic: it walks in from one side while the arrivals pause. Runner: it waits on a long flat roof ahead.
//  * GOLDEN TARGETS: golden pots worth bonus coins (classic + runner).
//  * SHARDS (runner): some cuts drop a shard (by altitude band; bombs -> flame, golden -> gold, executions -> dragon).
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const W = KC.W, H = KC.H, GY = KC.GROUND_Y, CX = KC.CAT_X;
  const G = KC.Game, Sim = KC.Sim, L = G.lib, K = KC.KIND;
  const sfx = L.sfx;
  const X = KC.hex;

  const ST = KC.STUNE = {
    firstDuel: 30, duelEvery: [60, 80],   // classic: seconds of play before the first duel / between duels
    runnerFirst: 1400, runnerEvery: [55, 75], // runner: world px before the first duel / seconds between duels
    need: 12, time: 5.0,                  // alternate presses needed, seconds to land them (real time)
    walk: 62,                             // approach speed (px/s)
    warn: 2.0,                            // seconds of warning before it walks in (classic)
    goldChance: 0.06, goldChanceRunner: 0.15,
    shardChance: 0.04, flameChance: 0.06, goldShard: 0.6,
  };
  const T = L.TYPES;
  T.ironsam = { sprite: 'ironsam', motion: 'run', mode: 'shatter', breakSpeed: 60, mat: 'metal', score: 1500, minD: 9, weight: 0 };
  T.goldpot = Object.assign({}, T.pot, { sprite: 'goldpot', golden: true, score: 500, minD: 9, weight: 0 });

  // golden pot = the pot sprite recoloured into a gold ramp (built once from whatever pot sprite exists)
  function makeGoldPot() {
    const S = KC.SPRITES;
    if (!S || S.goldpot || !S.pot) return;
    const ramp = ['#4a2e06', '#8a5a10', '#c88a1a', '#ffd84a', '#fff4c0'];
    const pal = {};
    for (const ch in S.pot.pal) {
      const c = X(S.pot.pal[ch][0]);
      const l = (0.3 * KC.R(c) + 0.59 * KC.G(c) + 0.11 * KC.B(c)) / 255;
      pal[ch] = [ramp[Math.min(4, Math.floor(l * 5.2))], 'gold'];
    }
    S.goldpot = { w: S.pot.w, h: S.pot.h, pal: pal, frames: S.pot.frames };
  }
  makeGoldPot();

  const SP = KC.Specials = { ST: ST, phase: 'idle', t: 0, foe: null, hits: 0, last: 0, timer: 0, nextAt: ST.firstDuel, banner: null, lastRunnerDuel: -999 };

  SP.reset = function () {
    makeGoldPot();
    SP.phase = 'idle'; SP.t = 0; SP.foe = null; SP.hits = 0; SP.last = 0; SP.timer = 0; SP.banner = null; SP.wrong = 0;
    SP.nextAt = ST.firstDuel; SP.lastRunnerDuel = -999;
    if (KC.Runner) KC.Runner.duelLock = false;
  };
  // director / flow drain pause
  SP.hold = function () {
    if (G.mode === 'runner') return SP.phase === 'fight' || SP.phase === 'finish';
    return SP.phase !== 'idle';
  };
  SP.busy = function () { return SP.phase === 'fight' || SP.phase === 'finish' || SP.phase === 'approach'; };

  // ---- classic: schedule, warn, approach -------------------------------------------------------------------------
  function startWarn() {
    SP.phase = 'warn'; SP.t = 0;
    SP.side = Math.random() < 0.5 ? -1 : 1;
    SP.banner = { s: 'A CHALLENGER APPROACHES!', t: ST.warn + 1.5 };
    sfx('duelWarn');
    G.shake = Math.max(G.shake, 3);
  }
  function makeFoe(x, y, side) {
    const spr = L.sprite('ironsam');
    return { x: x, y: y, side: side, w: spr.w, h: spr.h, frame: 0, hitT: 0, step: 0, leave: false };
  }
  // ---- runner: a duel chunk is requested by the map builder ----------------------------------------------------------
  SP.wantRunnerDuel = function () {
    if (G.mode !== 'runner' || SP.phase !== 'idle' || G.state !== 'play') return false;
    if (G.worldX < ST.runnerFirst) return false;
    if (!KC.Runner || KC.Runner.camY > 0) return false;
    if (G.runTime - SP.lastRunnerDuel < SP.runnerGap) return false;
    return true;
  };
  SP.runnerGap = 0;
  SP.spawnRunner = function (wx, top) {
    if (SP.phase !== 'idle') return;
    SP.phase = 'approach'; SP.t = 0; SP.side = 1;
    const spr = L.sprite('ironsam');
    SP.foe = makeFoe(wx - G.worldX, top - spr.h / 2, 1);
    SP.foe.wx = wx; SP.foe.top = top;
    SP.banner = { s: 'A CHALLENGER AWAITS!', t: 2.4 };
    SP.lastRunnerDuel = G.runTime;
    SP.runnerGap = KC.rand(ST.runnerEvery[0], ST.runnerEvery[1]);
    sfx('duelWarn');
  };

  function aliveTargets() { let n = 0; for (const t of G.targets) if (t.alive && !t.doomed) n++; return n; }
  function startFight() {
    SP.phase = 'fight'; SP.t = 0; SP.hits = 0; SP.last = 0; SP.timer = ST.time; SP.wrong = 0;
    SP.foe.frame = 2;
    G.flash = Math.max(G.flash, 0.35); G.flashColor = X('#ff3040');
    G.shake = Math.max(G.shake, 4);
    if (G.mode === 'runner' && KC.Runner) {
      KC.Runner.duelLock = true;
      // the rooftop clears: everything else on the ground near the cat runs away
      for (const t of G.targets) if (t.alive && !t.sky && Math.abs(t.x - G.cat.x) < 150) { t.alive = false; Sim.spawn(t.x, t.y, 0, -40, X('#cfc4ff'), K.ember, 0.3, Sim.F_SPARK | Sim.F_NOCOLL); }
    }
    G.cat.side = SP.foe.side;
  }

  // a press during the duel; returns true when the duel used it (the normal slash code must not run)
  SP.press = function (side) {
    if (G.state !== 'play') return false;
    if (SP.phase === 'approach') return G.mode === 'classic' && aliveTargets() === 0;  // classic: calm before the duel
    if (SP.phase === 'finish') return true;
    if (SP.phase !== 'fight') return false;
    if (side === SP.last) { SP.wrong = 0.5; sfx('miss'); return true; }   // the same side twice: no cut
    SP.last = side;
    SP.hits++;
    const f = SP.foe, cat = G.cat;
    cat.state = G.mode === 'runner' ? cat.state : 'slash'; cat.t = 0; cat.swing = -cat.swing || 1; cat.side = f.side;
    // a cut across the armour: sparks, a slit, afterimages
    const ax = cat.x + f.side * 3, ay = (G.mode === 'runner' ? cat.y : GY) - 11;
    const arc = L.addArc(f.side, cat.swing, ax, ay);
    arc.life = arc.max - 0.04;
    const hx = f.x + KC.rand(-6, 6), hy = f.y + KC.rand(-9, 9);
    G.fx.push({ type: 'slit', x: hx, y: hy, ang: (side > 0 ? -0.6 : 0.6) + KC.rand(-0.3, 0.3), life: 0.14, max: 0.14, c: L.tierColor(G.streak)[0], len: 20 });
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, sp = KC.rand(80, 260);
      Sim.spawn(hx, hy, Math.cos(a) * sp - f.side * 40, Math.sin(a) * sp - 60, Math.random() < 0.5 ? X('#fff4c0') : X('#ff8a3a'), K.metal, KC.rand(0.15, 0.4), Sim.F_SPARK | Sim.F_GLOW);
    }
    for (let i = 0; i < 2; i++) G.ghosts.push({ x: cat.x - f.side * (3 + i * 3), y: G.mode === 'runner' ? cat.y : undefined, side: f.side, frame: 3, life: 0.12 + i * 0.03, max: 0.12 + i * 0.03 });
    f.hitT = 0.09; f.frame = 3;
    G.hitstop = Math.max(G.hitstop, 0.025);
    G.shake = Math.max(G.shake, 2 + SP.hits * 0.15);
    sfx('duelHit', SP.hits);
    if (SP.hits >= ST.need) finishBlow();
    return true;
  };

  function finishBlow() {
    SP.phase = 'finish'; SP.t = 0;
    const f = SP.foe, cat = G.cat;
    const t = { type: 'ironsam', def: T.ironsam, x: f.x, y: f.y, w: f.w, h: f.h, side: f.side, frame: 3, flip: f.side > 0, vx: 0, vy: 0, alive: true, groundY: f.y + f.h / 2 };
    L.strike(t, f.side, cat.swing || 1, true, cat.x + f.side * 3, (G.mode === 'runner' ? cat.y : GY) - 11);
    if (KC.Looks) KC.Looks.killFx(f.x, f.y, f.side, true);
    // a giant X across the samurai
    G.fx.push({ type: 'slit', x: f.x, y: f.y, ang: 0.8, life: 0.4, max: 0.4, c: X('#ffffff'), len: 46 });
    G.fx.push({ type: 'slit', x: f.x, y: f.y, ang: -0.8, life: 0.4, max: 0.4, c: X('#ffd84a'), len: 46 });
    G.fx.push({ type: 'ring', x: f.x, y: f.y, r: 4, vr: 380, life: 0.45, max: 0.45, c: X('#ffd84a') });
    G.flash = 0.7; G.flashColor = 0xffffffff;
    G.shake = Math.max(G.shake, 9);
    G.slowmo = 1.1; G.slowScale = 0.22;
    const pts = Math.round(T.ironsam.score * L.flowMult());
    G.score += pts;
    G.streak += 1; L.comboAdd(1); G.stats.hits++;
    G.flow = Math.min(1, G.flow + 0.5);
    L.floatText('EXECUTION!', W / 2, 40, X('#ffd84a'), 3); G.texts[G.texts.length - 1].fixed = true;
    L.floatText('+' + pts, f.x, f.y - 22, 0xffffffff, 1);
    if (KC.P) KC.P.execution();
    if (G.mode === 'runner') giveShard('dragon', f.x, f.y);
    sfx('duelFinish');
    SP.foe = null;
    if (G.mode === 'runner' && KC.Runner) {
      // the cat springs off the broken armour: the run goes on in the air
      const R = KC.Runner;
      R.duelLock = false;
      cat.state = 'air'; cat.t = 0; R.vy = -KC.RTUNE.bounce; R.vx = 40; R.inv = 0.4; R.chain = 0;
    }
  }
  function failDuel() {
    SP.phase = 'leave'; SP.t = 0;
    L.comboBreak();
    G.flow = Math.max(0.12, G.flow - 0.35);
    L.floatText('OVERPOWERED!', W / 2, 44, X('#ff5060'), 2); G.texts[G.texts.length - 1].fixed = true;
    G.shake = Math.max(G.shake, 6); G.flash = 0.4; G.flashColor = X('#ff3040');
    sfx('hurt');
    SP.foe.leave = true; SP.foe.frame = 0;
    if (G.mode === 'runner' && KC.Runner) KC.Runner.duelLock = false;
  }

  // ---- update (real time) --------------------------------------------------------------------------------------------
  SP.update = function (dtReal) {
    if (SP.banner) { SP.banner.t -= dtReal; if (SP.banner.t <= 0) SP.banner = null; }
    if (SP.wrong > 0) SP.wrong -= dtReal;
    if (G.state !== 'play') { if (SP.phase === 'fight') SP.phase = 'idle'; return; }
    SP.t += dtReal;
    const f = SP.foe, cat = G.cat;
    // golden glints
    for (const t of G.targets) if (t.alive && t.def.golden && Math.random() < dtReal * 14) Sim.spawn(t.x + KC.rand(-5, 5), t.y + KC.rand(-5, 5), 0, -10, Math.random() < 0.5 ? 0xffffffff : X('#ffd84a'), K.ember, 0.25, Sim.F_SPARK | Sim.F_GLOW | Sim.F_NOCOLL);
    if (G.mode === 'classic') {
      if (SP.phase === 'idle' && G.runTime >= SP.nextAt && G.stats.hits > 0) startWarn();
      else if (SP.phase === 'warn') {
        if (SP.t > ST.warn && aliveTargets() === 0 && G.scheduled.length === 0) {
          SP.phase = 'approach'; SP.t = 0;
          const spr = L.sprite('ironsam');
          SP.foe = makeFoe(CX + SP.side * 190, GY - spr.h / 2, SP.side);
        }
      } else if (SP.phase === 'approach') {
        f.x -= f.side * ST.walk * dtReal;
        f.step += dtReal;
        if (f.step > 0.42) { f.step = 0; sfx('land', 0.8); G.shake = Math.max(G.shake, 1.5); }
        f.frame = ((SP.t * 2.4) | 0) % 2;
        if ((f.x - CX) * f.side <= 36) startFight();
      }
    } else if (G.mode === 'runner' && f) {
      f.x = f.wx - G.worldX;
      f.y = f.top - f.h / 2 + (KC.Runner ? KC.Runner.camY : 0);
      if (SP.phase === 'approach') {
        f.frame = ((SP.t * 1.5) | 0) % 2;
        const dx = f.x - cat.x;
        if (dx < 44 && dx > 0 && cat.state === 'run') startFight();
        else if (dx < -10 || f.x < -40) { SP.phase = 'idle'; SP.foe = null; }   // the cat jumped past it: no duel
      }
    }
    if (SP.phase === 'fight') {
      SP.timer -= dtReal;
      G.slowmo = Math.max(G.slowmo, 0.06); G.slowScale = 0.2;    // the world crawls while the blades meet
      if (f.hitT > 0) { f.hitT -= dtReal; if (f.hitT <= 0) f.frame = 2; }
      if (SP.timer <= 0) failDuel();
    } else if (SP.phase === 'finish') {
      if (SP.t > 1.3) endDuel();
    } else if (SP.phase === 'leave') {
      if (f) {
        if (G.mode === 'runner') f.wx += 160 * dtReal; else f.x += f.side * 120 * dtReal;
        f.frame = ((SP.t * 4) | 0) % 2;
        if (SP.t > 1.6) endDuel();
      } else endDuel();
    }
  };
  function endDuel() {
    SP.phase = 'idle'; SP.foe = null; SP.t = 0;
    SP.nextAt = G.runTime + KC.rand(ST.duelEvery[0], ST.duelEvery[1]);
    if (G.mode === 'classic') { G.lastArrival = G.time + 0.9; G.flowActive = true; }
    if (KC.Runner) KC.Runner.duelLock = false;
  }

  // ---- cuts: golden coins, runner shards -----------------------------------------------------------------------------
  function giveShard(id, x, y) {
    if (!KC.P) return;
    const s = KC.P.SHARD[id];
    KC.P.shard(id);
    L.floatText('+1 ' + s.name, x, y - 30, X(s.color), 1);
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, sp = KC.rand(30, 120);
      Sim.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 40, i % 3 ? X(s.color) : 0xffffffff, K.ember, KC.rand(0.3, 0.7), Sim.F_SPARK | Sim.F_GLOW | Sim.F_NOCOLL);
    }
    sfx('coin', 10);
  }
  SP.giveShard = giveShard;
  const BAND_SHARD = [['red'], ['red', 'ice'], ['ice'], ['neon'], ['shadow']];
  SP.onCut = function (t, side) {
    if (G.state !== 'play') return;
    const def = t.def || {};
    if (def.golden) {
      L.floatText('+10 COINS', t.x, t.y - 24, X('#ffd84a'), 1);
      for (let i = 0; i < 24; i++) Sim.spawn(t.x, t.y, KC.rand(-120, 120), -KC.rand(60, 240), X(i % 2 ? '#ffd84a' : '#fff4c0'), K.gold, KC.rand(0.4, 0.9), Sim.F_SPARK | Sim.F_GLOW);
      sfx('coin', 8);
    }
    if (G.mode !== 'runner' || def.sprite === 'ironsam') return;
    let id = null;
    if (def.golden) { if (Math.random() < ST.goldShard) id = 'gold'; }
    else if (def.explode || def.rocket) { if (Math.random() < ST.flameChance) id = 'flame'; }
    else if (Math.random() < ST.shardChance) {
      const RT = KC.RTUNE, R = KC.Runner;
      const alt = GY - t.y + (R ? R.camY : 0);
      let b = 0; while (b < RT.bands.length && alt >= RT.bands[b]) b++;
      const pool = BAND_SHARD[b];
      id = pool[(Math.random() * pool.length) | 0];
    }
    if (id) giveShard(id, t.x, t.y);
  };
  // classic: some pots and crates come in golden
  SP.maybeGold = function (type, runner) { return (type === 'pot' || (!runner && type === 'crate')) && Math.random() < (runner ? ST.goldChanceRunner : ST.goldChance) ? 'goldpot' : type; };

  // ---- drawing -----------------------------------------------------------------------------------------------------
  SP.render = function (fb) {
    const f = SP.foe;
    if (!f) return;
    const bm = L.bitmap('ironsam', f.frame, f.side > 0);
    // shadow
    for (let x = -10; x <= 10; x++) KC.pblend(fb, f.x + x, f.y + f.h / 2, 0xff000000, 0.35 * (1 - Math.abs(x) / 11));
    if (SP.phase === 'fight') {
      const c = ((G.realTime * 10) | 0) % 2 ? X('#ff3040') : X('#ff9a40');
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) Sim.drawBitmap(fb, bm, f.w / 2, f.h / 2, f.x + ox, f.y + oy, 0, c);
    }
    const shakeX = f.hitT > 0 ? f.side * 2 : 0;
    Sim.drawBitmap(fb, bm, f.w / 2, f.h / 2, f.x + shakeX, f.y, 0, f.hitT > 0.05 ? 0xffffffff : 0);
    // the eyes glow
    KC.padd(fb, f.x + f.side * 2, f.y - 8, 80, 20, 0);
  };
  SP.drawHUD = function (fb) {
    const sh = X('#140c20');
    if (SP.banner && G.state === 'play') {
      const b = SP.banner;
      if (((G.realTime * 6) | 0) % 2 || b.t < 1) KC.text(fb, b.s, W / 2, 46, X('#ff5060'), 1, 'center', sh);
      if (SP.phase === 'warn' && G.mode === 'classic') {
        const x = CX + SP.side * 140;
        if (((G.realTime * 4) | 0) % 2) KC.text(fb, '!', x, 118, X('#ff5060'), 3, 'center', sh);
      }
    }
    if (SP.phase === 'approach' && G.mode === 'classic' && aliveTargets() === 0) KC.text(fb, 'GET READY: LEFT + RIGHT, LEFT + RIGHT ...', W / 2, 58, X('#ffe9c8'), 1, 'center', sh);
    if (SP.phase !== 'fight') return;
    // EXECUTE meter
    KC.text(fb, 'EXECUTE!', W / 2, 30, ((G.realTime * 8) | 0) % 2 ? X('#ffd84a') : 0xffffffff, 2, 'center', sh);
    const bw = 120, bx = W / 2 - bw / 2, by = 44;
    KC.rect(fb, bx - 1, by - 1, bw + 2, 7, sh);
    KC.rect(fb, bx, by, bw, 5, X('#3a1a2a'));
    KC.rect(fb, bx, by, Math.round(bw * SP.hits / ST.need), 5, X('#ffd84a'));
    for (let i = 1; i < ST.need; i++) KC.rect(fb, bx + Math.round(bw * i / ST.need), by, 1, 5, X('#5a2a3a'));
    KC.rect(fb, bx, by + 7, Math.round(bw * Math.max(0, SP.timer) / ST.time), 1, X('#ff5060'));
    // the two keys: the one to press next blinks
    const want = SP.last === 0 ? 0 : -SP.last;
    const blink = ((G.realTime * 10) | 0) % 2;
    for (const s of [-1, 1]) {
      const x = W / 2 + s * 22 - 8, y = 55;
      const lit = want === 0 || want === s;
      KC.rect(fb, x, y, 16, 14, lit && blink ? X('#ffd84a') : X('#2a1f45'));
      KC.rect(fb, x + 1, y + 1, 14, 12, lit ? X('#4a3a7a') : X('#1a1230'));
      KC.text(fb, s < 0 ? '<' : '>', x + 8, y + 2, lit ? 0xffffffff : X('#6a6088'), 2, 'center', null);
    }
    if (SP.wrong > 0) KC.text(fb, 'ALTERNATE LEFT AND RIGHT!', W / 2, 73, X('#ff9a8a'), 1, 'center', sh);
  };
})();
