// Katana Cat - RUNNER mode.
// The cat auto-runs right over an endless rooftop map. LEFT/RIGHT dashes the cat to the nearest enemy on that
// side and cuts it; a kill bounces the cat into the air so the next press chains (enemy -> enemy).
// Pits are crossed by chaining off flying enemies. The pixel simulation scrolls with the camera.
// SKY CLIMB: every kill while air juggling calls in the next flyer above, so the cat can climb through the sky and the
// clouds into space (the camera follows vertically). Getting down: free-fall and kill something close to the ground
// (a fall from more than RT.safeFall = SPLAT), or chain a descending flight of paper cranes.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const W = KC.W, H = KC.H, GY = KC.GROUND_Y;
  const G = KC.Game, Sim = KC.Sim, L = G.lib, K = KC.KIND;
  const sfx = L.sfx;

  // ---- Tunables ------------------------------------------------------------------
  const RT = KC.RTUNE = {
    camX: 96,              // screen x the camera keeps the cat at (more view ahead)
    run: [72, 120],        // run speed (px/s) at difficulty 0 .. 1
    dashRange: 140,        // max horizontal dash distance
    dashUp: 105, dashDown: 75, // max vertical reach above / below the cat's chest
    dashSpeed: 950,        // px/s, duration clamped to [dashMin, dashMax]
    dashMin: 0.055, dashMax: 0.14,
    overshoot: 10,         // the cat ends this far past the enemy (it slices THROUGH)
    bounce: 210,           // upward speed after a kill
    gravity: 560,
    airDrift: 0.8,         // forward speed in the air (fraction of run speed)
    whiffDist: 30, whiffFlow: 0.22,
    flowDrain: [0.09, 0.2], flowGain: 0.13, flowChain: 0.04,
    stepUp: 13,            // the cat walks up steps this tall without a jump
    invuln: 0.12,          // seconds of safety after a dash ends
    bufferTime: 0.22,      // a press during a dash is kept this long and fires on arrival
    rampDist: 9000,        // world px to reach full distance difficulty
    // ---- sky climb ----
    camFree: 40,           // the vertical camera starts following once the cat is above this screen y
    camRise: 112, camFall: 44, camRate: 6, // screen y the camera keeps the cat at while rising / falling
    bands: [240, 900, 1600, 2500], // altitude (px above the base roofs) of SKY, CLOUDS, STORM, SPACE
    safeFall: 200,         // landing after falling more than this since the last kill = SPLAT
    maxFall: 460,          // terminal fall speed
    dashDownSky: 130,      // reach below the cat while high in the air
    rungGap: [25, 50],     // the next flyer appears this far above the bounce apex
    rungSide: [35, 95], rungFwd: 0.7, rungLife: 2.6,
    flyIn: 0.32,           // called flyers swoop in from off-screen in this time
    craneEvery: 6, craneMinAlt: 400, craneStep: [80, 95], craneDx: [40, 55], craneBounce: 120, craneSink: 8,
    spring: 1.45,          // cloud puff bounce multiplier
    rocket: 430,           // sky-mine launch speed
    skyDrain: 0.35,        // flow drain factor above the rooftops
    catchDist: 320,        // a lethal fall calls a catcher flyer when this close to the ground
    braceDist: 170,        // ... and gives a slow-mo "STRIKE!" moment this close
    kiteChance: 0.35,      // chance of a launch kite above a flat roof
    kmPerPx: 0.04,         // HUD altitude unit (SPACE = 100 KM)
    // ---- sky islands ----
    isleMinAlt: 300,       // no island tops lower than this
    isleLen: [70, 150], isleGap: [40, 90], isleCount: [2, 4], isleStep: 25, // archipelago shape
    isleAbove: [60, 100],  // the first top this far above the screen top (scrolls in from above while climbing)
    isleAhead: [30, 70],   // the first island starts this far before the point where the cat will reach its height
    isleEvery: 2.5,        // seconds in the sky without an archipelago nearby before the next one
    isleKeep: 450,         // an archipelago counts as "nearby" within this altitude
    oniEvery: 2.3, boltSpeed: 105,
  };

  // Runner-only target types (classic never picks them: minD > 1)
  const T = L.TYPES;
  T.crow = { sprite: 'crow', motion: 'fly', mode: 'shatter', breakSpeed: 55, mat: 'cloth', score: 140, minD: 9, weight: 0 };
  T.lantern = { sprite: 'lantern', motion: 'fly', mode: 'shatter', breakSpeed: 40, mat: 'cloth', score: 160, minD: 9, weight: 0 };
  const skyType = (o) => Object.assign({ motion: 'fly', minD: 9, weight: 0 }, o);
  T.kite = skyType({ sprite: 'kite', mode: 'shatter', breakSpeed: 50, mat: 'cloth', score: 170 });
  T.crane = skyType({ sprite: 'crane', mode: 'shatter', breakSpeed: 40, mat: 'cloth', score: 120, guide: true });
  T.puff = skyType({ sprite: 'puff', mode: 'splat', breakSpeed: 0, mat: 'goo', score: 190, spring: true });
  T.tengu = skyType({ sprite: 'tengu', mode: 'shatter', breakSpeed: 45, mat: 'cloth', score: 320, hazard: true, bleed: 'ink' });
  T.skymine = skyType({ sprite: 'skymine', mode: 'shatter', breakSpeed: 90, mat: 'bomb', score: 300, explode: true, rocket: true });
  T.meteor = skyType({ sprite: 'meteor', mode: 'shatter', breakSpeed: 60, mat: 'stone', score: 360, hazard: true });
  T.satellite = skyType({ sprite: 'satellite', mode: 'bounce', breakSpeed: 9999, mat: 'metal', score: 260 });
  T.starjelly = skyType({ sprite: 'starjelly', mode: 'splat', breakSpeed: 0, mat: 'goo', score: 240 });
  // sky-island enemies: they stand on the islands (ground rules: touching them kills), one new design per band
  const isleType = (o) => Object.assign({ motion: 'hop', minD: 9, weight: 0, isleFoe: true }, o);
  T.kasa = isleType({ sprite: 'kasa', mode: 'shatter', breakSpeed: 45, mat: 'cloth', score: 210 });
  T.komainu = isleType({ sprite: 'komainu', mode: 'shatter', breakSpeed: 60, mat: 'stone', score: 260 });
  T.oni = isleType({ sprite: 'oni', mode: 'shatter', breakSpeed: 45, mat: 'cloth', score: 300, bleed: 'ink' });
  T.usagi = isleType({ sprite: 'usagi', mode: 'shatter', breakSpeed: 45, mat: 'fur', score: 280 });
  T.bolt = skyType({ sprite: 'bolt', mode: 'shatter', breakSpeed: 0, mat: 'gold', score: 90, hazard: true });
  const ISLE_FOES = [null, ['kasa'], ['komainu', 'kasa', 'komainu'], ['oni', 'komainu', 'oni'], ['usagi', 'usagi', 'oni']];
  const GAP_FLY = [null, ['kite', 'crow', 'lantern'], ['puff', 'kite'], ['kite', 'puff'], ['satellite', 'starjelly']];
  const LAUNCH = [null, ['kite', 'puff'], ['puff', 'kite'], ['puff', 'kite'], ['starjelly', 'satellite']];
  const pick = (a) => a[(Math.random() * a.length) | 0];
  // which flyers are called in as the next step of a climb, per altitude band (rooftops, sky, clouds, storm, space)
  const RUNGS = [
    ['crow', 'lantern', 'kite'],
    ['kite', 'kite', 'crow', 'lantern'],
    ['puff', 'kite', 'puff', 'crow'],
    ['kite', 'puff', 'skymine', 'puff'],
    ['satellite', 'starjelly', 'starjelly', 'satellite', 'starjelly'],
  ];
  const BAND_NAMES = ['ROOFTOPS', 'THE SKY', 'THE CLOUDS', 'STORM HEIGHTS', 'SPACE!'];
  const BAND_COLORS = ['#8a80aa', '#7aa8ff', '#e0dcff', '#b08cff', '#ffe060'].map(KC.hex);

  const R = KC.Runner = {
    segs: [], plans: [], events: [], warnings: [], mapEnd: 0, level: GY, chunkIdx: 0,
    chain: 0, bestChain: 0, scrollAcc: 0, dash: null, inv: 0, stepT: 0, buffer: 0, bufferT: 0, vx: 0, vy: 0,
    kills: 0, falls: 0,
    camY: 0, camYf: 0, apexAlt: 0, peak: 0, bestPeak: 0, band: 0, banner: null,
    flight: null, flightT: 0, descending: false, danger: false, braced: false, catcherCalled: false,
    hazT: 3, saves: 0, craneHint: false,
    isles: [], isleT: 0, altV: 0, lastAlt: 0, wxV: 70, lastWx: 0, isleLands: 0,
  };

  function difficulty() {
    return KC.clamp(KC.clamp(G.worldX / RT.rampDist, 0, 1) * 0.7 + KC.clamp(G.streak / 150, 0, 1) * 0.3, 0, 1);
  }
  R.difficulty = difficulty;
  const runSpeed = () => (R.duelLock ? 0 : KC.lerp(RT.run[0], RT.run[1], difficulty()));

  // ---- Altitude ------------------------------------------------------------------------
  // R.camY = how far the camera is above the base view (px). Screen y = base y + camY.
  const altOf = (y) => GY - y + R.camY;        // screen y -> altitude above the base roofs
  const yOf = (alt) => GY - alt + R.camY;      // altitude -> screen y
  const catAlt = () => altOf(G.cat.y);
  R.catAlt = catAlt;
  function bandOf(alt) { let b = 0; while (b < RT.bands.length && alt >= RT.bands[b]) b++; return b; }
  R.bandOf = bandOf;
  const km = (alt) => (Math.max(0, alt) * RT.kmPerPx).toFixed(1) + 'KM';

  // ---- Map: segments of ground (top y) or pit (top = null), in WORLD x -------------------
  function addSeg(len, top) {
    const x0 = R.mapEnd;
    R.segs.push({ x0: x0, x1: x0 + len, top: top });
    R.mapEnd += len;
    return x0;
  }
  function segAt(wx) {
    const s = R.segs;
    for (let i = 0; i < s.length; i++) if (wx >= s[i].x0 && wx < s[i].x1) return s[i];
    return null;
  }
  // altitude of the roof at world x, null over a pit
  function groundAltAt(wx) { const s = segAt(wx); return s && s.top !== null ? GY - s.top : null; }
  function plan(wx, type, wy, extra) { R.plans.push(Object.assign({ wx: wx, type: type, wy: wy }, extra || {})); }
  function groundEnemy(wx, type, top) {
    if (KC.Specials) type = KC.Specials.maybeGold(type, true);
    const spr = L.sprite(T[type].sprite);
    plan(wx, type, top - spr.h / 2, { ground: top });
  }
  function pickGround(d) {
    const pool = ['ninja', 'ninja', 'crate', 'pot'];
    if (d > 0.08) pool.push('slime');
    if (d > 0.3) pool.push('ninja', 'slime');
    return pool[(Math.random() * pool.length) | 0];
  }

  // The map is an endless repetition of this chunk cycle (difficulty changes sizes, counts and speeds).
  const CYCLE = ['flat', 'gap1', 'flat', 'step', 'gap2', 'flat', 'bombs', 'gap1', 'chaser', 'gap3', 'step', 'flat'];
  function appendChunk() {
    const d = difficulty();
    let name = CYCLE[R.chunkIdx++ % CYCLE.length];
    // an EXECUTION DUEL: a long flat roof with the iron samurai waiting on it (src/specials.js)
    if (!R.duelQueued && KC.Specials && KC.Specials.wantRunnerDuel()) { name = 'duel'; R.chunkIdx--; }
    if (name === 'gap3' && d < 0.3) name = 'gap2';
    if (name === 'gap2' && d < 0.12) name = 'gap1';
    if (name === 'chaser' && d < 0.2) name = 'flat';
    if (name === 'bombs' && d < 0.12) name = 'flat';
    const Lv = R.level;
    if (name === 'flat') {
      const len = KC.irand(150, 230);
      const x0 = addSeg(len, Lv);
      let n = 1 + (d > 0.3 ? 1 : 0) + (d > 0.65 ? 1 : 0) + (Math.random() < 0.3 ? 1 : 0);
      n = Math.min(3, n);
      const gap = Math.max(46, (len - 70) / n);
      for (let i = 0; i < n; i++) groundEnemy(x0 + 55 + i * gap + KC.rand(-6, 6), pickGround(d), Lv);
      // a launch kite high above some roofs: the way up into the sky
      if (R.chunkIdx > 1 && Math.random() < RT.kiteChance) plan(x0 + len * KC.rand(0.45, 0.75), 'kite', Lv - KC.rand(80, 95), { sky: true });
    } else if (name === 'step') {
      const opts = [GY, GY - 10, GY - 20].filter((v) => v !== Lv && Lv - v <= 10);
      const nl = opts[(Math.random() * opts.length) | 0];
      const x0 = addSeg(150, nl);
      R.level = nl;
      groundEnemy(x0 + 80, pickGround(d), nl);
    } else if (name === 'gap1' || name === 'gap2' || name === 'gap3') {
      const k = name === 'gap1' ? 1 : name === 'gap2' ? 2 : 3;
      const wP = Math.round((k === 1 ? 42 : k === 2 ? 100 : 160) + d * (k === 1 ? 28 : 40) + KC.rand(-6, 6));
      addSeg(56, Lv);
      const p0 = addSeg(wP, null);
      for (let i = 0; i < k; i++) {
        const fx = p0 + wP * (i + 0.5) / k;
        const fy = Lv - KC.rand(34, 48) - (i % 2) * 12;
        plan(fx, (i + R.chunkIdx) % 2 ? 'lantern' : 'crow', fy, { fly: true });
      }
      const far = Lv === GY ? GY : (Math.random() < 0.5 ? Lv : Lv + 10);
      const x2 = addSeg(90, far);
      R.level = far;
      if (k > 1 && d > 0.2) groundEnemy(x2 + 34, pickGround(d), far);
    } else if (name === 'bombs') {
      const x0 = addSeg(210, Lv);
      groundEnemy(x0 + 60, 'bomb', Lv);
      groundEnemy(x0 + 112, 'ninja', Lv);
      groundEnemy(x0 + 165, Math.random() < 0.5 ? 'crate' : 'bomb', Lv);
    } else if (name === 'duel') {
      const x0 = addSeg(300, Lv);
      R.events.push({ wx: x0 + 190, type: 'duel', top: Lv });
      R.duelQueued = true;
    } else if (name === 'chaser') {
      const x0 = addSeg(220, Lv);
      groundEnemy(x0 + 150, pickGround(d), Lv);
      R.events.push({ wx: x0 + 30, type: 'chaser' });
    }
  }

  // ---- Rooftop pixels for a new column / row (world x continuous) --------------------------
  function hash(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const C = {
    ridge: KC.hex('#9a90b8'), ridge2: KC.hex('#7d7399'), cap: KC.hex('#4a3f6a'), cap2: KC.hex('#3a3156'),
    tile: KC.hex('#3e3656'), grout: KC.hex('#231d33'), wall: KC.hex('#1c1630'), beam: KC.hex('#2c2244'),
    win: KC.hex('#c87a3a'), winDark: KC.hex('#3a2a30'),
  };
  function roofColor(wx, d, edge) {
    const n = hash(wx, d);
    let c;
    if (d === 0) c = KC.mix(C.ridge2, C.ridge, n * 0.7);
    else if (d < 3) c = ((wx >> 2) & 1) ? C.cap : C.cap2;
    else if (d < 9) {
      const row = (d - 3) >> 1;
      c = ((wx + row * 2) % 5 === 0 || (d - 3) % 2 === 1 && n > 0.8) ? C.grout : KC.shade(C.tile, 1.05 - d * 0.02 + n * 0.08);
    } else {
      const bx = ((wx % 28) + 28) % 28;
      c = bx < 2 ? C.beam : KC.shade(C.wall, 0.9 + n * 0.15);
      // a few warm windows in the walls
      if (d >= 13 && d <= 17 && bx >= 9 && bx <= 13 && hash((wx / 28) | 0, 7) > 0.55) c = d === 13 || bx === 9 ? C.winDark : C.win;
      if (d > 22) c = KC.shade(c, Math.max(0.35, 1 - (d - 22) * 0.06));
    }
    if (edge) c = KC.shade(c, d === 0 ? 1.2 : 0.7);
    return c;
  }
  function fillColumn(x) {
    const wx = G.worldX + x;
    const s = segAt(wx);
    if (!s || s.top === null) return;
    const edge = wx - s.x0 < 1 || s.x1 - wx <= 1;
    const y0 = s.top + R.camY;
    for (let y = Math.max(0, y0); y < H; y++) Sim.setRock(x, y, roofColor(wx, y - y0, edge));
  }
  function fillColumnAll(x) {
    fillColumn(x);
    const wx = G.worldX + x;
    for (const is of R.isles) if (wx >= is.x0 && wx < is.x1) paintIsleCol(is, x);
  }
  // a new bottom row after the camera moved down
  function fillRow(y) {
    for (let x = 0; x < W; x++) {
      const wx = G.worldX + x, s = segAt(wx);
      if (!s || s.top === null) continue;
      const y0 = s.top + R.camY;
      if (y < y0) continue;
      Sim.setRock(x, y, roofColor(wx, y - y0, wx - s.x0 < 1 || s.x1 - wx <= 1));
    }
    for (const is of R.isles) {
      const t0 = GY - is.alt + R.camY;
      if (y < t0 || y > t0 + is.depth + 14) continue;
      const xa = Math.max(0, is.x0 - G.worldX), xb = Math.min(W, is.x1 - G.worldX);
      for (let x = xa; x < xb; x++) {
        const wx = G.worldX + x, top = t0 + isleTopOff(is, wx), dep = isleDepth(is, wx);
        if (y >= top && y < top + dep) Sim.setRock(x, y, isleColor(is, wx, y - top, dep));
      }
    }
  }

  // ---- Sky islands: floating land in WORLD x with a flat top at altitude is.alt -------------
  const IC = {
    grassHi: KC.hex('#9ae060'), grassHi2: KC.hex('#c8f08a'), grass: KC.hex('#55ad3e'), grass2: KC.hex('#3f8a34'),
    dirt: KC.hex('#6e4c38'), dirtDeep: KC.hex('#3a2630'), pebble: KC.hex('#7c6a60'),
    cloudTop: KC.hex('#ffffff'), cloud: KC.hex('#ecebff'), cloudMid: KC.hex('#d6d2f4'), cloudLow: KC.hex('#8a84c0'),
    slateTop: KC.hex('#7a7aa0'), slate: KC.hex('#545272'), slateMid: KC.hex('#3c3654'), slateLow: KC.hex('#211d30'),
    crystal: KC.hex('#b070ff'), crystal2: KC.hex('#ffe060'),
    dust: KC.hex('#c4c2cc'), moon: KC.hex('#a2a0aa'), moonMid: KC.hex('#8a8892'), moonLow: KC.hex('#4a4852'), crater: KC.hex('#6a6872'), craterDark: KC.hex('#4a4852'), rim: KC.hex('#bab8c4'),
    root: KC.hex('#4a3a2a'), root2: KC.hex('#3a5a2a'),
  };
  // the ends of the top are rounded 1-2 px down
  function isleTopOff(is, wx) { const e = Math.min(wx - is.x0, is.x1 - 1 - wx); return e <= 0 ? 2 : e === 1 ? 1 : 0; }
  // rock thickness under the top at world x: deep in the middle, thin at the ends, a jagged / puffy underside
  function isleDepth(is, wx) {
    const u = (wx - is.x0 + 0.5) / (is.x1 - is.x0);
    let d = is.depth * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.55);
    if (is.theme === 2) d *= 0.78 + 0.22 * Math.abs(Math.sin(u * Math.PI * (3 + (is.seed % 3))));
    else {
      d += (hash(wx >> 1, is.seed) - 0.5) * 5;
      if (hash(wx >> 2, is.seed + 7) > 0.8) d += (2 + hash(wx >> 2, is.seed + 9) * 7) * [0.4, 1, 1, 0.5][wx & 3];
    }
    return Math.max(3, Math.round(d));
  }
  // per-island features from its seed: jagged crystal veins (storm), random craters (asteroid)
  function isleFeatures(is) {
    if (is.veins) return;
    let sd = is.seed * 9301 + 49297;
    const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const len = is.x1 - is.x0;
    is.veins = []; is.craters = [];
    for (let k = 0, n = 2 + Math.round(len / 45); k < n; k++) {
      is.veins.push({ x: is.x0 + 8 + rnd() * (len - 16), s: (rnd() - 0.5) * 1.2, d0: 2 + Math.floor(rnd() * 5), l: 6 + Math.floor(rnd() * is.depth * 0.7) });
    }
    for (let k = 0, n = 2 + Math.round(len / 22); k < n; k++) {
      const x = is.x0 + 6 + rnd() * (len - 12), u = (x - is.x0) / len;
      const room = is.depth * Math.pow(Math.sin(Math.PI * u), 0.55);
      if (room < 10) continue;
      is.craters.push({ x: x, d: 3 + rnd() * (room * 0.6 - 3), r: 1.4 + rnd() * 2.2 });
    }
  }
  function isleColor(is, wx, d, dep) {
    isleFeatures(is);
    const n = hash(wx, d + is.seed * 31), f = d / Math.max(1, dep);
    let c;
    if (is.theme === 1) {          // grass on earth
      if (d === 0) c = n > 0.85 ? IC.grassHi2 : IC.grassHi;
      else if (d < 3) c = n > 0.5 ? IC.grass : IC.grass2;
      else if (d < 6 && hash(wx, is.seed + 1) > (d - 2) * 0.28) c = IC.grass2;     // grass drips over the edge of the earth
      else c = n > 0.975 ? IC.pebble : KC.shade(KC.mix(IC.dirt, IC.dirtDeep, f), 0.94 + n * 0.1);
    } else if (is.theme === 2) {   // a solid cloud bank
      if (d === 0) c = IC.cloudTop;
      else if (d < 3) c = IC.cloud;
      else c = KC.mix(IC.cloudMid, IC.cloudLow, KC.clamp(Math.pow(f, 1.4) + (n - 0.5) * 0.08, 0, 1));
    } else if (is.theme === 3) {   // storm slate with glowing crystal veins
      if (d === 0) c = IC.slateTop;
      else if (d < 2) c = IC.slate;
      else {
        c = KC.shade(KC.mix(IC.slateMid, IC.slateLow, f), 0.93 + n * 0.12);
        // jagged glowing veins, like frozen lightning in the rock
        for (const v of is.veins) {
          const k = d - v.d0;
          if (k < 0 || k > v.l) continue;
          const vx = Math.round(v.x + v.s * k + (((k >> 1) & 1) ? 1 : 0));
          if (wx === vx) { c = (k % 5 === 2) ? IC.crystal2 : IC.crystal; break; }
        }
      }
    } else {                       // cratered asteroid
      if (d === 0) c = IC.dust;
      else if (d < 2) c = IC.moon;
      else {
        c = KC.shade(KC.mix(IC.moonMid, IC.moonLow, f), 0.94 + n * 0.1);
        // craters: shadowed upper half inside, a lit lip below (light from above)
        for (const cr of is.craters) {
          const dx = wx + 0.5 - cr.x, dy = d + 0.5 - cr.d, r = Math.hypot(dx, dy * 1.25);
          if (r < cr.r) { c = KC.shade(dy < 0 ? IC.craterDark : IC.crater, 1 - f * 0.25); break; }
          if (r < cr.r + 1 && dy > 0) { c = KC.shade(IC.rim, 1 - f * 0.3); break; }
        }
      }
    }
    if (d === dep - 1) c = KC.shade(c, 0.72);
    const e = Math.min(wx - is.x0, is.x1 - 1 - wx);
    if (e <= 0) c = KC.shade(c, 0.8);
    return c;
  }
  function paintIsleCol(is, x) {
    const wx = G.worldX + x, top = GY - is.alt + R.camY + isleTopOff(is, wx), dep = isleDepth(is, wx);
    for (let y = Math.max(0, top); y < Math.min(H, top + dep); y++) Sim.setRock(x, y, isleColor(is, wx, y - top, dep));
  }
  function paintIsle(is) {
    const xa = Math.max(0, is.x0 - G.worldX), xb = Math.min(W, is.x1 - G.worldX);
    for (let x = xa; x < xb; x++) paintIsleCol(is, x);
  }
  // the highest floor (island top or roof) at or below altitude alt at world x; null = a pit all the way down
  function floorAltN(wx, alt) {
    let best = null;
    for (const is of R.isles) if (wx >= is.x0 && wx < is.x1 && is.alt <= alt + 2 && (best === null || is.alt > best)) best = is.alt;
    return best !== null ? best : groundAltAt(wx);
  }
  function floorAlt(wx, alt) { const f = floorAltN(wx, alt); return f === null ? 0 : f; }
  R.floorAlt = floorAlt;
  // the island whose rock (plus a margin) contains the screen point (sx, sy)
  function isleAtW(wx, a, pad, padUp) {
    for (const is of R.isles) {
      if (wx >= is.x0 - pad && wx < is.x1 + pad && a <= is.alt + padUp && a >= is.alt - is.depth - 12 - pad) return is;
    }
    return null;
  }
  const isleBlock = (sx, sy, pad) => isleAtW(G.worldX + sx, altOf(sy), pad, pad);
  // an archipelago ahead of a climbing cat, just above the screen (it scrolls in from the top as the cat climbs).
  // Never planned under a falling cat: the way down stays free (a new island below would force another save).
  function planArchipelago() {
    const cat = G.cat;
    let alt = Math.max(RT.isleMinAlt, Math.round(altOf(0) + KC.irand(RT.isleAbove[0], RT.isleAbove[1])));
    // aim it at where the cat will be when it reaches that height (measured climb and forward speeds)
    const tReach = KC.clamp((alt - catAlt()) / Math.max(R.altV, 90), 0.4, 3.5);
    let wx = Math.round(G.worldX + cat.x + KC.clamp(R.wxV, 40, 160) * tReach - KC.rand(RT.isleAhead[0], RT.isleAhead[1]));
    const n = KC.irand(RT.isleCount[0], RT.isleCount[1]);
    for (let i = 0; i < n; i++) {
      const len = KC.irand(RT.isleLen[0], RT.isleLen[1]) + (i === 0 ? 30 : 0);   // the first one is easy to land on
      const theme = Math.max(1, bandOf(alt));
      const is = { x0: wx, x1: wx + len, alt: alt, depth: KC.clamp(Math.round(len * KC.rand(0.26, 0.36)), 16, 50), theme: theme, seed: KC.irand(1, 9999) };
      while (R.mapEnd < is.x1 + 200) appendChunk();
      R.isles.push(is);
      paintIsle(is);
      const ne = len > 115 ? 2 : 1;
      for (let k = 0; k < ne; k++) {
        const type = pick(ISLE_FOES[theme]), spr = L.sprite(T[type].sprite);
        const ex = wx + len * (ne === 1 ? KC.rand(0.5, 0.75) : (k ? KC.rand(0.75, 0.85) : KC.rand(0.35, 0.45)));
        plan(ex, type, GY - alt - spr.h / 2, { ground: GY - alt, isle: is });
      }
      const gap = KC.irand(RT.isleGap[0], RT.isleGap[1]);
      if (i < n - 1) plan(is.x1 + gap / 2, pick(GAP_FLY[theme]), GY - (alt + KC.irand(30, 46)), { sky: true });
      else plan(is.x1 - KC.irand(10, 25), pick(LAUNCH[theme]), GY - (alt + KC.irand(80, 95)), { sky: true });
      wx = is.x1 + gap;
      alt = Math.max(RT.isleMinAlt, alt + KC.irand(-RT.isleStep, RT.isleStep));
    }
    R.isleT = 0;
  }
  R.planArchipelago = planArchipelago;
  // test hooks: add one island (painted at once) / one enemy standing on it
  R.addIsle = function (is) { R.isles.push(is); paintIsle(is); return is; };
  R.addIsleFoe = function (is, type, wx) { const spr = L.sprite(T[type].sprite); plan(wx, type, GY - is.alt - spr.h / 2, { ground: GY - is.alt, isle: is }); };
  function updateIsles(dt) {
    const cat = G.cat, a = catAlt();
    for (let i = R.isles.length - 1; i >= 0; i--) if (R.isles[i].x1 < G.worldX - 40) R.isles.splice(i, 1);
    if (R.isles.some((is) => is.x1 > G.worldX + cat.x - 10 && Math.abs(is.alt - a) < RT.isleKeep)) { R.isleT = 0; return; }
    // only while climbing (not on the way down, not following cranes)
    if (cat.state === 'run' || a < RT.isleMinAlt - 60 || R.descending || R.altV <= 0) return;
    R.isleT += dt;
    if (R.isleT < RT.isleEvery) return;
    planArchipelago();
  }
  // island enemies: they stay on their island and act only when the cat is on their level
  function isleMove(t, dt) {
    const cat = G.cat, is = t.isle;
    const dx = cat.x - t.x, dir = dx < 0 ? -1 : 1;
    const near = G.state === 'play' && Math.abs(cat.y - t.groundY) < 70 && Math.abs(dx) < 150;
    const gy = t.groundY - t.h / 2;
    switch (t.type) {
      case 'kasa': case 'usagi': {           // hoppers: the umbrella ghost hops low and quick, the moon rabbit big and floaty
        const moon = t.type === 'usagi', P = moon ? 1.25 : 0.75, ph = (t.age % P) / P;
        t.y = gy - (moon ? 26 : 11) * Math.sin(ph * Math.PI);
        t.frame = moon ? (ph > 0.08 && ph < 0.92 ? 1 : 0) : (ph < 0.14 || ph > 0.9 ? 1 : 0);
        if (near && ph > 0.08 && ph < 0.92) t.x += dir * (moon ? 36 : 26) * dt;
        if (near && t.lastPh !== undefined && ph < t.lastPh && t.x > 0 && t.x < W) sfx('hop', moon ? 'fur' : 'wood');
        t.lastPh = ph;
        break;
      }
      case 'komainu': {                      // the stone guardian sits, crouches, then pounces at the cat
        if (!t.st) { t.st = 'sit'; t.cd = 0; }
        if (t.st === 'sit') {
          t.y = gy; t.frame = 0; t.cd -= dt;
          if (near && t.cd <= 0 && Math.abs(dx) < 85) { t.st = 'crouch'; t.stT = 0.4; }
        } else if (t.st === 'crouch') {
          t.frame = 1; t.y = gy + 1; t.stT -= dt;
          if (t.stT <= 0) { t.st = 'leap'; t.lvx = dir * 95; t.lvy = -150; t.ly = 0; sfx('pounce'); }
        } else {
          t.frame = 1; t.lvy += 520 * dt; t.ly += t.lvy * dt; t.x += t.lvx * dt;
          if (t.ly >= 0) { t.ly = 0; t.st = 'sit'; t.cd = 1.1; }
          t.y = gy + t.ly;
        }
        break;
      }
      case 'oni': {                          // beats its thunder drum and throws lightning orbs at the cat
        t.y = gy;
        if (t.cd === undefined) t.cd = 1.2;
        if (t.hitT > 0) { t.hitT -= dt; t.frame = 1; } else t.frame = 0;
        if (near && Math.abs(dx) < 200 && t.x > 0 && t.x < W) {
          t.cd -= dt;
          if (t.cd <= 0) { t.cd = RT.oniEvery; t.hitT = 0.25; throwBolt(t); }
        }
        break;
      }
      default: t.y = gy;
    }
    const lo = is.x0 - G.worldX + 6, hi = is.x1 - G.worldX - 6;
    if (t.x < lo) t.x = lo;
    if (t.x > hi) t.x = hi;
    if (t.st !== 'leap') t.flip = dx < 0;
  }
  function throwBolt(o) {
    const cat = G.cat;
    const b = spawnSky('bolt', o.x + (o.flip ? -8 : 8), o.y - 4, {});
    const dx = cat.x - b.hx, dy = cat.y - 10 - b.baseY, d = Math.hypot(dx, dy) || 1;
    b.mvx = dx / d * RT.boltSpeed; b.mvy = dy / d * RT.boltSpeed; b.ttl = 3.2;
    G.fx.push({ type: 'ring', x: o.x, y: o.y - 4, r: 2, vr: 120, life: 0.18, max: 0.18, c: KC.hex('#ffe060') });
    sfx('drum');
  }

  // ---- Start --------------------------------------------------------------------------
  R.start = function () {
    R.duelQueued = false; R.duelLock = false;
    Sim.clearAll();
    G.worldX = 0;
    R.segs.length = 0; R.plans.length = 0; R.events.length = 0; R.warnings.length = 0;
    R.mapEnd = 0; R.level = GY; R.chunkIdx = 0; R.chain = 0; R.bestChain = 0; R.scrollAcc = 0;
    R.dash = null; R.inv = 0; R.stepT = 0; R.buffer = 0; R.bufferT = 0; R.vx = 0; R.vy = 0; R.kills = 0;
    R.camY = 0; R.camYf = 0; R.apexAlt = 0; R.peak = 0; R.band = 0; R.banner = null;
    R.flight = null; R.flightT = 0; R.descending = false; R.danger = false; R.braced = false; R.catcherCalled = false;
    R.hazT = 3; R.saves = 0; R.splatted = false;
    R.isles.length = 0; R.isleT = 0; R.altV = 0; R.lastAlt = 0; R.wxV = 70; R.lastWx = RT.camX; R.isleLands = 0;
    try { if (typeof localStorage !== 'undefined') R.bestPeak = +(localStorage.getItem('kc_peak') || 0) || 0; } catch (e) { /* ignore */ }
    addSeg(300, GY);                       // quiet lead-in
    while (R.mapEnd < W + 500) appendChunk();
    for (let x = 0; x < W; x++) fillColumnAll(x);
    const cat = G.cat;
    cat.rot = 0;
    cat.x = RT.camX; cat.y = GY; cat.state = 'run'; cat.t = 0; cat.side = 1; cat.frame = 0;
    G.flowActive = false;
  };

  // ---- Targets ------------------------------------------------------------------------
  function spawnPlans() {
    while (R.plans.length && R.plans[0].wx < G.worldX + W + 24) {
      const p = R.plans.shift();
      if (p.sky) { spawnSky(p.type, p.wx - G.worldX, p.wy + R.camY, {}); continue; }
      const def = T[p.type];
      const spr = L.sprite(def.sprite);
      G.targets.push({
        type: p.type, def: def, x: p.wx - G.worldX, y: p.wy + R.camY, baseY: p.wy + R.camY, w: spr.w, h: spr.h, vx: 0, vy: 0, a: 0,
        age: Math.random() * 3, frame: 0, alive: true, doomed: false, flip: true, side: 1,
        role: p.fly ? 'fly' : 'ground', groundY: p.ground !== undefined ? p.ground + R.camY : undefined, isle: p.isle || null,
      });
    }
    R.plans.sort((a, b) => a.wx - b.wx);
    // chaser events: warn, then a ninja sprints in from behind (only while the camera is down on the roofs)
    for (let i = R.events.length - 1; i >= 0; i--) {
      const e = R.events[i];
      if (e.type === 'duel') {
        if (e.wx < G.worldX + W + 30) { R.events.splice(i, 1); R.duelQueued = false; if (R.camY <= 0 && KC.Specials) KC.Specials.spawnRunner(e.wx, e.top); }
        continue;
      }
      if (e.wx < G.worldX + G.cat.x) {
        R.events.splice(i, 1);
        if (R.camY > 0) continue;
        const top = Sim.rockTop(4, GY - 30);
        if (top >= H) continue;
        R.warnings.push({ y: top - 10, t: 0.75, top: top, kind: 'chaser', side: -1 });
      }
    }
  }
  function spawnChaser(top) {
    const spr = L.sprite('ninja');
    G.targets.push({
      type: 'ninja', def: T.ninja, x: -12, y: top - spr.h / 2, baseY: top - spr.h / 2, w: spr.w, h: spr.h, vx: 0, vy: 0, a: 0,
      age: 0, frame: 0, alive: true, doomed: false, flip: false, side: -1, role: 'chaser', groundY: top,
    });
  }
  // A sky flyer at home position (hx, hy) in screen space. o.flyIn: swoop in from off-screen; o.life: leaves after.
  function spawnSky(type, hx, hy, o) {
    o = o || {};
    const def = T[type], spr = L.sprite(def.sprite);
    const cat = G.cat;
    const t = {
      type: type, def: def, x: hx, y: hy, hx: hx, baseY: hy, w: spr.w, h: spr.h, vx: 0, vy: 0, a: 0,
      age: Math.random() * 3, frame: 0, alive: true, doomed: false, flip: hx > cat.x, side: hx > cat.x ? 1 : -1,
      role: 'fly', sky: true, groundY: hy + 6, enter: 0, enterDur: 1, ex: 0, ey: 0,
      rung: !!o.rung, life: o.life, catcher: !!o.catcher,
    };
    if (o.flyIn) {
      t.enter = t.enterDur = RT.flyIn;
      t.ex = (hx >= cat.x ? 1 : -1) * 110; t.ey = -36;
    }
    G.targets.push(t);
    return t;
  }
  R.spawnSky = spawnSky;
  function spawnMeteor(y) {
    const cat = G.cat;
    const t = spawnSky('meteor', W + 16, y, {});
    const tx = cat.x + KC.rand(-30, 30), ty = cat.y - 10 + KC.rand(-10, 50);
    const d = Math.hypot(tx - t.hx, ty - t.baseY) || 1, sp = KC.rand(150, 190);
    t.mvx = (tx - t.hx) / d * sp; t.mvy = (ty - t.baseY) / d * sp;
    t.flip = t.mvx > 0;
  }

  function skyMove(t, dt) {
    const cat = G.cat;
    let ox = 0, oy = 0;
    if (t.enter > 0) {
      t.enter = Math.max(0, t.enter - dt);
      const k = t.enter / t.enterDur;
      ox = t.ex * k * k; oy = t.ey * k * k;
    }
    if (t.life !== undefined && !t.leaving) { t.life -= dt; if (t.life <= 0) { t.leaving = true; t.leaveT = 0; } }
    if (t.leaving) {
      // an unused called flyer flies off up and away (no longer a target)
      t.leaveT += dt;
      t.hx += (t.hx > cat.x ? 1 : -1) * 130 * dt; t.baseY -= 70 * dt;
      if (t.leaveT > 1.4) { t.alive = false; return; }
    }
    const a = t.age;
    switch (t.type) {
      case 'kite': t.x = t.hx + Math.sin(a * 1.6) * 14; t.y = t.baseY + Math.sin(a * 3.1) * 3; t.a = Math.cos(a * 1.6) * 0.22; t.frame = ((a * 3) | 0) % 2; break;
      case 'crane': t.baseY += RT.craneSink * dt; t.x = t.hx + Math.sin(a * 1.3) * 3; t.y = t.baseY; t.frame = ((a * 2.2) | 0) % 2; t.flip = false; break;
      case 'puff': t.x = t.hx; t.y = t.baseY + Math.sin(a * 2) * 3; t.frame = ((a * 1.6) | 0) % 2; break;
      case 'tengu': {
        // hunts the cat: hovers a moment, then flies at it
        const dx = cat.x - t.hx, dy = cat.y - 10 - t.baseY, d = Math.hypot(dx, dy) || 1;
        if (a > 0.7 && !t.leaving) { const sp = 46 + 10 * bandOf(altOf(t.baseY)); t.hx += dx / d * sp * dt; t.baseY += dy / d * sp * dt; }
        t.flip = dx < 0; t.x = t.hx; t.y = t.baseY + Math.sin(a * 6) * 2; t.frame = ((a * 8) | 0) % 2;
        break;
      }
      case 'skymine': t.x = t.hx; t.y = t.baseY + Math.sin(a * 1.5) * 2; t.frame = ((a * 3) | 0) % 2; break;
      case 'meteor':
        t.hx += (t.mvx || -150) * dt; t.baseY += (t.mvy || 80) * dt; t.x = t.hx; t.y = t.baseY; t.frame = ((a * 12) | 0) % 2;
        if (Math.random() < 0.8) Sim.spawn(t.x + KC.rand(2, 7), t.y - KC.rand(0, 5), KC.rand(-20, 30), KC.rand(-30, 10), Math.random() < 0.5 ? KC.hex('#ffb040') : KC.hex('#ff6a2a'), K.ember, KC.rand(0.15, 0.35), Sim.F_SPARK | Sim.F_GLOW | Sim.F_NOCOLL);
        break;
      case 'bolt':
        t.hx += t.mvx * dt; t.baseY += t.mvy * dt; t.x = t.hx; t.y = t.baseY; t.frame = ((a * 14) | 0) % 2;
        t.ttl -= dt; if (t.ttl <= 0) { t.alive = false; return; }
        if (Math.random() < 0.5) Sim.spawn(t.x + KC.rand(-3, 3), t.y + KC.rand(-3, 3), KC.rand(-30, 30), KC.rand(-30, 30), Math.random() < 0.5 ? KC.hex('#ffe060') : KC.hex('#9ff0ff'), K.ember, KC.rand(0.08, 0.2), Sim.F_SPARK | Sim.F_GLOW | Sim.F_NOCOLL);
        break;
      case 'satellite': t.hx -= 6 * dt; t.x = t.hx; t.y = t.baseY + Math.sin(a * 0.9) * 2; t.a = Math.sin(a * 0.5) * 0.3; t.frame = ((a * 2) | 0) % 2; break;
      case 'starjelly': t.x = t.hx + Math.sin(a * 0.8) * 4; t.y = t.baseY + Math.sin(a * 2.4) * 5; t.frame = ((a * 2.4) | 0) % 2; break;
      case 'lantern': t.x = t.hx; t.y = t.baseY + Math.sin(a * 2.1) * 4; t.frame = ((a * 2.5) | 0) % 2; break;
      default: t.x = t.hx + Math.sin(a * 1.1) * 5; t.y = t.baseY + Math.sin(a * 3.2) * 3; t.frame = ((a * 7) | 0) % 2; // crow
    }
    if (t.type === 'meteor') t.flip = (t.mvx || -1) > 0;      // the sprite flies down-left; mirror only if moving right
    else if (t.type !== 'tengu' && t.type !== 'crane') t.flip = t.x > cat.x;
    t.x += ox; t.y += oy;
    t.groundY = t.y + 6;
  }

  function updateTargets(dt) {
    const cat = G.cat;
    for (let i = G.targets.length - 1; i >= 0; i--) {
      const t = G.targets[i];
      const out = t.sky ? (t.hx < -130 || t.hx > W + 150 || t.baseY > H + 330 || t.baseY < -330)
        : (t.x < -40 || t.x > W + 80);
      if (!t.alive || out) { G.targets.splice(i, 1); continue; }
      t.age += dt;
      t.glow = null;
      if (t.doomed) continue;
      if (t.sky) {
        skyMove(t, dt);
        if (!t.alive) { G.targets.splice(i, 1); continue; }
      } else if (t.isle) {
        isleMove(t, dt);
      } else if (t.role === 'fly') {
        if (t.type === 'crow') { t.x -= 10 * dt; t.y = t.baseY + Math.sin(t.age * 3.2) * 3; t.frame = ((t.age * 7) | 0) % 2; }
        else { t.y = t.baseY + Math.sin(t.age * 2.1) * 4; t.frame = ((t.age * 2.5) | 0) % 2; }
      } else if (t.role === 'chaser') {
        t.x += (runSpeed() + 60) * dt; t.frame = ((t.age * 14) | 0) % 4;
      } else if (t.type === 'ninja') {
        const dx = t.x - cat.x;
        if (dx > 0 && dx < 125 && G.state === 'play') { t.x -= 26 * dt; t.frame = ((t.age * 10) | 0) % 4; } else t.frame = 0;
      } else if (t.type === 'slime') {
        const ph = (t.age % 0.7) / 0.7;
        t.y = t.baseY - 9 * Math.sin(ph * Math.PI);
        t.frame = ph < 0.12 || ph > 0.9 ? 1 : 0;
        t.x -= 12 * dt;
      }
      // contact with the cat (in the sky only hazards hurt; passive flyers can be ignored)
      let deadly = !t.sky || t.def.hazard || t.def.explode;
      // island enemies are ground enemies for a cat on (or dropping onto) their island; a cat rising up through the
      // island from below, or under its surface, passes them
      if (t.isle && ((cat.state === 'air' && R.vy < 0) || cat.y > t.groundY + 2)) deadly = false;
      if (deadly && !t.enter && !t.leaving && G.state === 'play' && cat.state !== 'dash' && R.inv <= 0) {
        const ox = Math.abs(t.x - cat.x) < t.w / 2 + 3;
        const oy = (t.y + t.h / 2 - 2) > cat.y - 15 && (t.y - t.h / 2 + 2) < cat.y - 1;
        if (ox && oy) {
          if (t.def.explode) { G.fx.push({ type: 'boom', x: t.x, y: t.y, delay: 0, power: 1 }); t.alive = false; L.die('BOOM'); }
          else L.die('HIT');
        }
      }
    }
  }

  // Which enemy would a press on `side` dash to? (entering = also count flyers still swooping in)
  function pickTarget(side, entering) {
    const cat = G.cat, cy = cat.y - 10;
    const down = catAlt() > 130 ? RT.dashDownSky : RT.dashDown;
    let best = null, bestScore = 1e9;
    for (const t of G.targets) {
      if (!t.alive || t.doomed || t.leaving || t.x < -6 || t.x > W + 6 || t.y < -6 || t.y > H + 6) continue;
      if (t.enter > 0.1 && !entering) continue;
      const dx = (t.x - cat.x) * side, dy = t.y - cy;
      if (dx < 3 || dx > RT.dashRange || dy < -RT.dashUp || dy > down) continue;
      let s = dx + Math.abs(dy) * 0.6;
      if (R.descending && t.type === 'crane') s -= 60;   // following the cranes down: the next crane first
      if (t.isle && cat.state !== 'run') s -= 25;        // in the air, an island enemy in reach comes first (land on its island)
      if (s < bestScore) { bestScore = s; best = t; }
    }
    return best;
  }
  R.pickTarget = pickTarget;

  // ---- Input ----------------------------------------------------------------------------
  R.press = function (side) {
    const cat = G.cat;
    if (cat.state === 'dash' || G.hitstop > 0) { R.buffer = side; R.bufferT = RT.bufferTime; return; }
    // a called flyer is still swooping in on that side: fire as soon as it is in place
    if (!pickTarget(side) && pickTarget(side, true)) { R.buffer = side; R.bufferT = RT.bufferTime; return; }
    doDash(side);
  };

  function doDash(side) {
    const cat = G.cat;
    G.stats.slashes++;
    cat.side = side; cat.swing = -cat.swing || 1;
    const t = pickTarget(side);
    const x0 = cat.x, y0 = cat.y;
    let x1, y1, hits = [];
    if (t) {
      x1 = t.x + side * RT.overshoot;
      y1 = t.y + 9;
      if (t.role !== 'fly') y1 = t.groundY !== undefined ? t.groundY : y1;
      // in the sky only look just above the end point (islands are one-way: the dash may pass through them)
      const sky = altOf(y1) > 100 || catAlt() > 100;
      const gTop = Sim.rockTop(Math.round(x1), Math.round(sky ? y1 - 22 : Math.min(y0, y1) - 20));
      if (y1 > gTop) y1 = gTop;
      // everything near the dash path gets cut too
      for (const o of G.targets) {
        if (!o.alive || o.doomed || o.leaving) continue;
        if (o === t || distToSeg(o.x, o.y, x0, y0 - 10, x1, y1 - 10) < 9) { o.doomed = true; hits.push(o); }
      }
      G.flowActive = true;
      // air juggling calls in the next flyer above, so the climb can go on (cranes lead down instead)
      const fromIsle = R.chain === 0 && cat.state === 'run' && hits.every((h) => h.isle);  // island play is rooftop play
      if (!fromIsle && !hits.some((h) => h.type === 'crane') && (R.chain >= 1 || hits.some((h) => h.sky) || altOf(y1) > RT.bands[0] * 0.5)) {
        callRungs(x1, y1, bounceSpeed(hits, R.chain + 1));
      }
    } else {
      // whiff: a short empty dash, costs flow and breaks the air chain
      x1 = KC.clamp(x0 + side * RT.whiffDist, 6, W - 6); y1 = y0;
      G.flow -= RT.whiffFlow;
      L.comboBreak();
      if (R.chain >= 2) sfx('chainBreak');
      R.chain = 0;
      L.floatText('MISS', x0, y0 - 26, KC.hex('#ff7080'), 1);
      sfx('miss');
      if (G.flow <= 0) { G.flow = 0; L.die('FLOW BROKEN'); return; }
    }
    const dist = Math.hypot(x1 - x0, y1 - y0);
    R.dash = { x0: x0, y0: y0, x1: x1, y1: y1, t: 0, dur: KC.clamp(dist / RT.dashSpeed, RT.dashMin, RT.dashMax), hits: hits, side: side, swing: cat.swing };
    cat.rot = 0;
    cat.state = 'dash'; cat.t = 0; cat.dashAng = Math.atan2(y1 - y0, x1 - x0);
    sfx('dash', 0.6 + L.heat() * 0.4, R.chain);
    sfx('slash', 0.5 + L.heat() * 0.5);
  }
  function distToSeg(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1;
    const u = KC.clamp(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1);
    return Math.hypot(px - ax - vx * u, py - ay - vy * u);
  }
  // upward speed after killing these targets
  function bounceSpeed(hits, chain) {
    if (hits.some((h) => h.def.rocket)) return RT.rocket;
    if (hits.some((h) => h.type === 'crane')) return RT.craneBounce;
    let v = RT.bounce * (1 + Math.min(chain, 6) * 0.03);
    if (hits.some((h) => h.def.spring)) v *= RT.spring;
    return v;
  }

  // Call in the next step of a climb: a flyer above the bounce apex of a kill at (kx, ky), to one side.
  function callRungs(kx, ky, v) {
    const apex = v * v / (2 * RT.gravity);
    const ry = ky - 10 - apex - KC.rand(RT.rungGap[0], RT.rungGap[1]);
    let ready = 0;
    for (const t of G.targets) if (t.alive && !t.doomed && !t.leaving && t.rung && t.baseY < ky - 30 && t.baseY > ry - 70) ready++;
    if (ready >= 2) return;
    const band = bandOf(altOf(ry));
    const two = ready === 0 && Math.random() < 0.25 + band * 0.07;
    let side = Math.random() < RT.rungFwd ? 1 : -1;
    for (let i = 0; i < (two ? 2 : 1); i++) {
      let hx = kx + side * KC.rand(RT.rungSide[0], RT.rungSide[1]);
      if (hx < 16 || hx > W - 16) { side = -side; hx = kx + side * KC.rand(RT.rungSide[0], RT.rungSide[1]); }
      hx = KC.clamp(hx, 16, W - 16);
      let hy = ry + (i ? KC.rand(-14, 14) : 0);
      const blk = isleBlock(hx, hy, 10);
      if (blk) {
        // just above the island's top when that is still in reach (the island becomes a step of the climb: dash
        // through it, and stopping there = a safe drop onto it), else beside it (the nearer end)
        const above = yOf(blk.alt) - KC.rand(26, 34);
        const opt = [blk.x0 - G.worldX - KC.rand(14, 24), blk.x1 - G.worldX + KC.rand(14, 24)].filter((v) => v > 16 && v < W - 16);
        opt.sort((a, b) => Math.abs(a - hx) - Math.abs(b - hx));
        if (hy - above <= 55 || !opt.length) { hy = above; hx = KC.clamp(KC.clamp(hx, blk.x0 - G.worldX + 12, blk.x1 - G.worldX - 12), 16, W - 16); }
        else hx = opt[0];
      }
      const pool = RUNGS[band];
      spawnSky(pool[(Math.random() * pool.length) | 0], hx, hy, { flyIn: true, rung: true, life: RT.rungLife });
      side = -side;
    }
  }

  function arrive() {
    const cat = G.cat, d = R.dash;
    R.dash = null;
    const side = d.side;
    const [c1] = L.tierColor(G.streak);
    G.fx.push({ type: 'trail', x0: d.x0, y0: d.y0 - 10, x1: d.x1, y1: d.y1 - 10, life: 0.26, max: 0.26, c: c1, kill: d.hits.length > 0 });
    if (d.hits.length === 0) {
      cat.state = groundedAt(cat.x, cat.y) ? 'run' : 'air';
      R.vx = runSpeed() * 0.5; R.vy = 40; cat.t = 0;
      return;
    }
    // --- a kill: freeze, cut, bounce ---
    const alt = catAlt();
    const gA = floorAlt(G.worldX + cat.x, alt);
    const nearGround = alt - gA < 170;
    const wasLethal = R.apexAlt - gA > RT.safeFall;
    R.chain++;
    R.bestChain = Math.max(R.bestChain, R.chain);
    R.kills += d.hits.length;
    const chainHot = R.chain >= 2;
    G.hitstop = Math.max(G.hitstop, 0.05 + Math.min(R.chain, 8) * 0.007 + (d.hits.length > 1 ? 0.03 : 0));
    G.shake = Math.max(G.shake, 2.5 + Math.min(R.chain, 6) * 0.5 + L.heat() * 2);
    for (const t of d.hits) if (t.alive) L.strike(t, side, d.swing, chainHot, d.x0, d.y0 - 10);
    const arc = L.addArc(side, d.swing, cat.x - side * 8, cat.y - 11);
    arc.life = arc.max - 0.055;
    // streak, score, flow
    const prev = G.streak;
    G.streak += d.hits.length;
    L.comboAdd(d.hits.length);
    G.stats.hits += d.hits.length;
    const fever = G.flow >= KC.TUNE.fever;
    let pts = 0;
    for (const t of d.hits) pts += t.def.score;
    pts = Math.round(pts * L.flowMult() * (1 + 0.25 * (R.chain - 1)) * (fever ? 2 : 1) * (1 + 0.25 * bandOf(alt)));
    if (KC.Looks) KC.Looks.trailParticles(cat.x - side * 8, cat.y - 11, side, G.flowRank());
    G.score += pts;
    G.flow = Math.min(1, G.flow + RT.flowGain + Math.min(R.chain, 6) * RT.flowChain);
    const tx = d.hits[0].x, ty = d.hits[0].y;
    L.floatText(chainHot ? 'AIR x' + R.chain : '+' + pts, tx, ty - 14, chainHot ? KC.hex('#9ff0ff') : 0xffffffff, 1);
    if (d.hits.length > 1) L.floatText('x' + d.hits.length + ' CUT', tx, ty - 22, KC.hex('#ff9ae0'), 1);
    sfx('combo', G.streak);
    sfx('bounce', R.chain);
    if (chainHot) { sfx('airChain', R.chain); G.flash = Math.max(G.flash, 0.12 + Math.min(R.chain, 6) * 0.03); G.flashColor = c1; }
    if (R.chain === 5 || R.chain === 10) { G.slowmo = 0.25; G.slowScale = 0.3; }
    if (Math.floor(G.streak / 10) > Math.floor(prev / 10)) {
      const lvl = Math.floor(G.streak / 10);
      const [tc] = L.tierColor(G.streak);
      G.slowmo = 0.3; G.slowScale = 0.3; G.flash = 0.5; G.flashColor = tc;
      G.fx.push({ type: 'ring', x: cat.x, y: cat.y - 10, r: 4, vr: 260, life: 0.35, max: 0.35, c: tc });
      L.floatText(lvl * 10 + ' STREAK!', W / 2, 34, tc, 2);
      G.texts[G.texts.length - 1].fixed = true;       // a screen message: does not move with the camera
      sfx('milestone', lvl);
    }
    // a kill close to the ground cancels a deadly fall
    if (wasLethal && nearGround) {
      R.saves++; R.everSaved = true;
      G.score += 400;
      L.floatText('SAVED!', cat.x, cat.y - 32, KC.hex('#7dffb0'), 2);
      G.fx.push({ type: 'ring', x: cat.x, y: cat.y - 10, r: 4, vr: 300, life: 0.3, max: 0.3, c: KC.hex('#7dffb0') });
      G.flash = Math.max(G.flash, 0.3); G.flashColor = KC.hex('#7dffb0');
      sfx('save');
    }
    // bounce into the air: the next press chains from here
    const crane = d.hits.some((h) => h.type === 'crane');
    if (crane) R.descending = true;
    else if (d.hits.some((h) => h.sky || h.role === 'fly')) R.descending = false;
    if (d.hits.some((h) => h.def.rocket)) {
      L.floatText('ROCKET!', cat.x, cat.y - 30, KC.hex('#ffb040'), 2);
      G.shake = Math.max(G.shake, 7);
    } else if (d.hits.some((h) => h.def.spring)) L.floatText('BOING', cat.x, cat.y - 28, KC.hex('#e0dcff'), 1);
    cat.state = 'air'; cat.t = 0;
    R.vy = -bounceSpeed(d.hits, R.chain);
    R.vx = runSpeed() * RT.airDrift;
    R.inv = RT.invuln;
    R.apexAlt = catAlt(); R.danger = false; R.braced = false; R.catcherCalled = false;
    for (let i = 0; i < 10; i++) Sim.spawn(cat.x, cat.y - 4, KC.rand(-60, 60), KC.rand(10, 70), c1, K.ember, KC.rand(0.15, 0.3), Sim.F_SPARK | Sim.F_GLOW | Sim.F_NOCOLL);
  }

  function groundedAt(x, y) {
    if (altOf(y) > 100 && Sim.isRock(Math.round(x), Math.round(y) - 4)) return false;   // inside an island: fall through
    const top = Sim.rockTop(Math.round(x), Math.round(y) - 2);
    return top <= y + 1;
  }

  // ---- Sky systems -------------------------------------------------------------------------
  function bandBanner(b) {
    R.banner = { s: BAND_NAMES[b], c: BAND_COLORS[b], t: 1.8 };
    G.score += 500 * b;
    G.flash = Math.max(G.flash, 0.35); G.flashColor = BAND_COLORS[b];
    sfx('bandUp', b);
  }
  // hazards that come at the cat high up: tengu in the clouds and the storm, meteors in space
  function skyHazards(dt) {
    const cat = G.cat, band = bandOf(catAlt());
    if (band < 2 || cat.state === 'run') return;
    R.hazT -= dt;
    if (R.hazT > 0) return;
    R.hazT = KC.rand(2.2, 3.8) - band * 0.25;
    if (band >= 4) R.warnings.push({ y: KC.clamp(cat.y - KC.rand(40, 90), 14, H - 30), t: 0.6, kind: 'meteor', side: 1 });
    else {
      const s = Math.random() < 0.6 ? 1 : -1;
      spawnSky('tengu', s > 0 ? W + 24 : -24, cat.y - KC.rand(10, 50), { life: 9 });
    }
  }
  // descending flights of paper cranes: a staircase ahead and below the cat, all the way down to a roof
  function startFlight() {
    const cat = G.cat;
    R.flightT = 0;
    R.flight = { wx: G.worldX + cat.x + KC.rand(50, 70), alt: catAlt() - KC.rand(15, 35), n: 0, last: false };
    if (!R.craneHint) { R.craneHint = true; R.banner = { s: 'CRANES LEAD DOWN', c: KC.hex('#9ff0ff'), t: 1.6, small: true }; }
  }
  function updateFlights(dt) {
    const cat = G.cat, alt = catAlt();
    if (!R.flight) {
      if (alt > RT.craneMinAlt && cat.state !== 'run' && !R.descending) R.flightT += dt;
      if (R.flightT >= RT.craneEvery) startFlight();
      return;
    }
    const f = R.flight;
    if (yOf(f.alt) > H + 500) { R.flight = null; return; }   // the cat climbed away from it
    let guard = 0;
    while (R.flight && yOf(f.alt) < H + 60 && guard++ < 4) {
      // never inside or just above an island: the cranes lead down to the roofs, past the islands
      for (let k = 0, blk; k < 3 && (blk = isleAtW(f.wx, f.alt, 12, 40)); k++) { f.wx = blk.x1 + 16; while (R.mapEnd < f.wx + 200) appendChunk(); }
      spawnSky('crane', f.wx - G.worldX, yOf(f.alt), { flyIn: f.n === 0 });
      f.n++;
      if (f.last) { R.flight = null; break; }
      const nwx = f.wx + KC.rand(RT.craneDx[0], RT.craneDx[1]);
      while (R.mapEnd < nwx + 200) appendChunk();
      const gA = groundAltAt(nwx);
      const floor = (gA === null ? 0 : gA) + 60;
      let na = f.alt - KC.rand(RT.craneStep[0], RT.craneStep[1]);
      if (na <= floor) { na = floor; if (gA !== null) f.last = true; }  // over a pit: stay level until a roof is below
      f.wx = nwx; f.alt = na;
    }
  }
  // a deadly fall: call a flyer in ahead-below the cat near the ground, then a slow-mo moment to strike it
  function fallDanger() {
    const cat = G.cat;
    const gAlt = floorAlt(G.worldX + cat.x, catAlt());
    R.danger = cat.state === 'air' && R.vy > 0 && R.apexAlt - gAlt > RT.safeFall;
    if (!R.danger) return;
    const dist = catAlt() - gAlt;
    if (dist < RT.catchDist && !R.catcherCalled) {
      R.catcherCalled = true;
      let near = false;
      for (const t of G.targets) {
        if (!t.alive || t.doomed || t.leaving) continue;
        const ta = altOf(t.y) - gAlt;
        if (t.role === 'fly' && ta > 20 && ta < 160 && t.x > cat.x + 10 && t.x < cat.x + 140) near = true;
      }
      if (!near) {
        // ahead of where the cat will be when it reaches the catcher's height, above solid roof (not a pit)
        const tf = Math.max(0, dist - 88) / Math.max(R.vy, 250);
        let cx = cat.x + R.vx * tf + KC.rand(40, 60), gC = floorAltN(G.worldX + cx, catAlt());
        for (let k = 0; k < 8 && gC === null; k++) { cx += 20; gC = floorAltN(G.worldX + cx, catAlt()); }
        const ca = (gC === null ? gAlt : gC) + KC.rand(75, 100);
        const type = bandOf(ca) === 0 ? (Math.random() < 0.5 ? 'crow' : 'lantern') : 'kite';
        spawnSky(type, KC.clamp(cx, 20, W - 16), yOf(ca), { flyIn: true, life: 3.5, catcher: true });
      }
    }
    if (dist < RT.braceDist && !R.braced && (pickTarget(1) || pickTarget(-1))) {
      R.braced = true;
      G.slowmo = Math.max(G.slowmo, 0.5); G.slowScale = 0.4;
      L.floatText('STRIKE!', cat.x, cat.y - 30, KC.hex('#ff5060'), 2);
      sfx('heartbeat');
    }
  }
  function splat() {
    const cat = G.cat;
    R.splatted = true;
    Sim.explode(cat.x, cat.y + 1, 9, 160);
    for (let i = 0; i < 40; i++) Sim.spawn(cat.x + KC.rand(-6, 6), cat.y - 1, KC.rand(-140, 140), -KC.rand(30, 200), KC.hex('#8a80aa'), K.stone, KC.rand(0.3, 0.7), Sim.F_SPARK | Sim.F_NOCOLL);
    G.fx.push({ type: 'ring', x: cat.x, y: cat.y - 2, r: 3, vr: 260, life: 0.3, max: 0.3, c: KC.hex('#ff5060') });
    sfx('splat');
    L.die('SPLAT');
    G.shake = 10;
  }

  // ---- Update --------------------------------------------------------------------------
  R.update = function (dt) {
    const cat = G.cat;
    if (R.inv > 0) R.inv -= dt;
    if (R.bufferT > 0) R.bufferT -= dt; else R.buffer = 0;
    if (R.banner) { R.banner.t -= dt; if (R.banner.t <= 0) R.banner = null; }
    if (G.state === 'play') {
      G.runTime += dt;
      R.deadInit = false;
      updateCat(dt);
      if (G.state === 'play' && R.buffer && cat.state !== 'dash' && G.hitstop <= 0) {
        const s = R.buffer;
        if (!pickTarget(s) && pickTarget(s, true)) R.bufferT = Math.max(R.bufferT, 0.05);  // wait for the flyer
        else { R.buffer = 0; doDash(s); }
      }
      const alt = catAlt();
      R.altV += ((alt - R.lastAlt) / Math.max(dt, 1e-4) - R.altV) * Math.min(1, dt * 3);
      R.lastAlt = alt;
      const wxc = G.worldX + cat.x;
      R.wxV += ((wxc - R.lastWx) / Math.max(dt, 1e-4) - R.wxV) * Math.min(1, dt * 2);
      R.lastWx = wxc;
      // flow (drains slower up in the sky: the sky is about the climb and the landing)
      if (G.flowActive && G.state === 'play' && !(KC.Specials && KC.Specials.hold())) {
        G.flow -= KC.lerp(RT.flowDrain[0], RT.flowDrain[1], difficulty()) * dt * (alt > RT.bands[0] ? RT.skyDrain : 1);
        if (G.flow <= 0) { G.flow = 0; L.die('FLOW BROKEN'); }
        else if (G.flow < 0.28) { G.heartT -= dt; if (G.heartT <= 0) { G.heartT = 0.55; sfx('heartbeat'); } }
      }
      sfx('setIntensity', Math.max(L.heat(), G.flowActive ? 0.16 : 0));
      const falling = cat.state === 'air' && alt > 120 ? KC.clamp((R.vy - 150) / (RT.maxFall - 150), 0, 1) : 0;
      sfx('setSky', KC.clamp(alt / RT.bands[3], 0, 1), falling);
      if (alt > R.peak) R.peak = alt;
      const b = bandOf(alt);
      if (b > R.band) { R.band = b; bandBanner(b); }
      camera(dt);
      cameraV(dt);
      while (R.mapEnd < G.worldX + W + 400) appendChunk();
      while (R.segs.length > 2 && R.segs[0].x1 < G.worldX - 60) R.segs.shift();
      spawnPlans();
      skyHazards(dt);
      updateFlights(dt);
      updateIsles(dt);
      if (G.state === 'play') fallDanger();
      for (let i = R.warnings.length - 1; i >= 0; i--) {
        const w = R.warnings[i];
        w.t -= dt;
        if (w.t <= 0) {
          R.warnings.splice(i, 1);
          if (w.kind === 'meteor') spawnMeteor(w.y); else spawnChaser(w.top);
        }
      }
      // aim hints: the enemy each arrow would dash to glows
      const r = pickTarget(1), l = pickTarget(-1);
      if (r) r.glow = 'gold';
      if (l) l.glow = 'white';
    } else {
      // dead: the cat tumbles (or lies flat after a SPLAT)
      if (!R.deadInit) {
        R.deadInit = true; R.dash = null; cat.frame = 5; cat.rot = 0;
        if (G.deathCause === 'SPLAT') { R.vy = 0; R.vx = 0; }
        else if (G.deathCause !== 'FELL') { R.vy = -140; R.vx = -40; }
        R.danger = false;
        sfx('stopSky');
        if (R.peak > R.bestPeak) {
          R.newPeak = R.peak > 240;
          R.bestPeak = R.peak;
          try { if (typeof localStorage !== 'undefined') localStorage.setItem('kc_peak', String(Math.round(R.peak))); } catch (e) { /* ignore */ }
        } else R.newPeak = false;
      }
      if (G.deathCause !== 'SPLAT' && cat.y < H + 40) { R.vy += RT.gravity * dt; cat.y += R.vy * dt; cat.x += R.vx * dt * 0.3; }
    }
    updateTargets(dt);
    // set glow again (updateTargets cleared it) for aimed targets
    if (G.state === 'play') { const r = pickTarget(1), l = pickTarget(-1); if (r) r.glow = 'gold'; if (l && l !== r) l.glow = 'white'; }
  };

  function updateCat(dt) {
    const cat = G.cat;
    cat.t += dt;
    const run = runSpeed();
    if (cat.state === 'dash') {
      const d = R.dash;
      d.t += dt;
      const p = Math.min(1, d.t / d.dur);
      const e = 1 - (1 - p) * (1 - p);
      const px = cat.x, py = cat.y;
      cat.x = KC.lerp(d.x0, d.x1, e); cat.y = KC.lerp(d.y0, d.y1, e);
      cat.frame = 3;
      R.apexAlt = Math.max(R.apexAlt, catAlt());
      // afterimages along the path
      const steps = Math.round(Math.hypot(cat.x - px, cat.y - py) / 13);
      for (let s = 1; s <= steps; s++) {
        G.ghosts.push({ x: KC.lerp(px, cat.x, s / steps), y: KC.lerp(py, cat.y, s / steps), side: d.side, frame: 3, life: 0.11, max: 0.11 });
      }
      if (p >= 1) arrive();
      return;
    }
    if (cat.state === 'run') {
      if (catAlt() > 100 && Sim.isRock(Math.round(cat.x), Math.round(cat.y) - 4)) { cat.state = 'air'; cat.t = 0; R.vx = 0; R.vy = 30; return; }
      const nx = cat.x + run * dt;
      const top = Sim.rockTop(Math.round(nx), Math.round(cat.y) - RT.stepUp);
      if (top <= Math.round(cat.y) - RT.stepUp) {
        // wall taller than a step: stop
      } else if (top <= cat.y + 1) { cat.x = nx; cat.y = top; }
      else { cat.x = nx; cat.state = 'air'; cat.t = 0; R.vx = run; R.vy = 0; }
      cat.side = 1;
      cat.frame = R.duelLock ? 0 : ((G.time * 9) | 0) % 2;   // standing still in an execution duel
      R.apexAlt = catAlt();
      R.stepT -= R.duelLock ? 0 : dt;
      if (R.stepT <= 0 && cat.state === 'run') {
        R.stepT = 0.17;
        sfx('footstep');
        for (let i = 0; i < 2; i++) Sim.spawn(cat.x - 3, cat.y - 1, -KC.rand(10, 40), -KC.rand(10, 35), KC.hex('#8a80aa'), K.stone, KC.rand(0.15, 0.3), Sim.F_SPARK | Sim.F_NOCOLL);
      }
      return;
    }
    if (cat.state === 'air') {
      const py = cat.y;
      R.vy = Math.min(RT.maxFall, R.vy + RT.gravity * dt);
      let nx = cat.x + R.vx * dt;
      // walls
      const wallTop = Sim.rockTop(Math.round(nx + Math.sign(R.vx) * 4), Math.round(cat.y) - 8);
      if (wallTop < cat.y - 2) { nx = cat.x; R.vx = 0; }
      cat.x = nx;
      cat.y += R.vy * dt;
      cat.frame = R.vy < 0 ? 4 : 2;
      R.apexAlt = Math.max(R.apexAlt, catAlt());
      // forward flip right after a kill bounce
      const fp = cat.t / 0.34;
      cat.rot = R.chain > 0 && fp < 1 ? (cat.side || 1) * L.easeOut(fp) * Math.PI * 2 : 0;
      if (R.vy > 0) {
        const cx = Math.round(cat.x);
        // one-way islands: no landing while the feet are still inside island rock (rising through it, then falling back)
        const inside = catAlt() > 100 && Sim.isRock(cx, Math.round(py) - 2);
        const top = inside ? H : Sim.rockTop(cx, Math.round(py) - 1);
        if (top < H && cat.y >= top) {
          const fallH = R.apexAlt - altOf(top);
          cat.y = top; cat.state = 'run'; cat.t = 0; cat.rot = 0;
          if (fallH > RT.safeFall) { splat(); return; }
          if (altOf(top) > RT.isleMinAlt - 40) {
            R.isleLands++;
            if (R.isleLands === 1) { R.banner = { s: 'SKY ISLAND', c: KC.hex('#a8f08a'), t: 1.4, small: true }; G.score += 250; }
          }
          sfx('landing', Math.min(1, R.vy / 400));
          for (let i = 0; i < 8; i++) Sim.spawn(cat.x + KC.rand(-4, 4), top - 1, KC.rand(-70, 70), -KC.rand(10, 60), KC.hex('#8a80aa'), K.stone, KC.rand(0.2, 0.4), Sim.F_SPARK | Sim.F_NOCOLL);
          if (R.chain >= 3) {
            const bonus = R.chain * 100;
            G.score += bonus;
            L.floatText('CHAIN ' + R.chain + '! +' + bonus, cat.x, cat.y - 30, KC.hex('#9ff0ff'), 1);
          }
          R.chain = 0;
          R.descending = false; R.danger = false; R.braced = false; R.catcherCalled = false;
          R.apexAlt = catAlt();
          // the called flyers leave once the cat is back on the roofs
          for (const t of G.targets) if (t.rung && !t.doomed && !t.leaving) t.life = Math.min(t.life || 0, 0.25);
        }
      }
      if (cat.y > H - 6 && R.camY === 0 && !R.fallSnd) { R.fallSnd = true; sfx('fall'); }
      if (cat.y > H + 14 && R.camY === 0) { R.fallSnd = false; L.die('FELL'); }
      return;
    }
  }

  // Camera: keep the cat near RT.camX by scrolling the whole simulation in whole pixels.
  function camera(dt) {
    const cat = G.cat;
    const want = cat.x - RT.camX;
    if (want <= 0) return;
    const k = cat.x > W - 60 ? 1 : Math.min(1, dt * 7);
    R.scrollAcc += want * k;
    const n = Math.floor(R.scrollAcc);
    if (n <= 0) return;
    R.scrollAcc -= n;
    G.worldX += n;
    Sim.scroll(n, fillColumnAll);
    cat.x -= n;
    if (R.dash) { R.dash.x0 -= n; R.dash.x1 -= n; }
    for (const t of G.targets) { t.x -= n; if (t.hx !== undefined) t.hx -= n; }
    for (const g of G.ghosts) g.x -= n;
    for (const t of G.texts) if (!t.fixed) t.x -= n;
    for (const f of G.fx) {
      if (f.x !== undefined) f.x -= n;
      if (f.x0 !== undefined) { f.x0 -= n; f.x1 -= n; }
    }
  }
  // Vertical camera: idle on the roofs; above them it follows the cat (low on screen while rising, high while
  // falling so the ground and the catchers come into view), with a velocity lead so it never lags behind.
  function cameraV(dt) {
    const cat = G.cat;
    let target = R.camYf;
    // idle on the roofs; once the cat leaves the rooftop frame the camera follows it: cat low on screen while rising
    // (the next flyer above is in view), high while falling (the ground and the catchers come into view)
    if (R.camY > 0 || cat.y < RT.camFree) {
      const fallingDash = cat.state === 'dash' && R.dash && R.dash.y1 > R.dash.y0 + 20;
      const falling = (cat.state === 'air' && R.vy > 60) || fallingDash;
      const lead = cat.state === 'air' ? R.vy / RT.camRate : 0;
      // not clamped at 0 here: the camera keeps the cat's speed all the way down and stops hard at the roofs
      target = R.camY + ((falling ? RT.camFall : RT.camRise) - (cat.y + lead));
    }
    R.camYf += (target - R.camYf) * Math.min(1, dt * RT.camRate);
    const lo = R.camY + (26 - cat.y), hi = R.camY + (150 - cat.y);
    if (R.camYf < lo) R.camYf = lo;
    if (R.camYf > hi) R.camYf = hi;
    if (R.camYf < 0) R.camYf = 0;
    const n = Math.round(R.camYf) - R.camY;
    if (n !== 0) shiftY(n);
  }
  function shiftY(n) {
    const cat = G.cat;
    R.camY += n;                 // first: fillRow reads the new camera height
    Sim.scrollV(n, fillRow);
    cat.y += n;
    if (R.dash) { R.dash.y0 += n; R.dash.y1 += n; }
    for (const t of G.targets) { t.y += n; if (t.baseY !== undefined) t.baseY += n; if (t.groundY !== undefined) t.groundY += n; }
    for (const g of G.ghosts) g.y += n;
    for (const t of G.texts) if (!t.fixed) t.y += n;
    for (const f of G.fx) {
      if (f.y !== undefined) f.y += n;
      if (f.y0 !== undefined) { f.y0 += n; f.y1 += n; }
    }
    for (const w of R.warnings) { w.y += n; if (w.top !== undefined) w.top += n; }
  }
  R.shiftY = shiftY;

  // ---- Rendering -------------------------------------------------------------------------
  R.renderBack = function (fb) {
    if (G.mode !== 'runner') return;
    drawIsleDecor(fb);
    // wind streaks rushing past while free-falling high up
    const cat = G.cat;
    if (cat.state !== 'air' || R.vy < 260 || catAlt() < 150) return;
    const k = KC.clamp((R.vy - 260) / 200, 0, 1);
    for (let i = 0; i < 10; i++) {
      const x = (Math.random() * W) | 0, y = (Math.random() * H) | 0, l = KC.rand(8, 26) * (0.5 + k);
      for (let s = 0; s < l; s++) KC.pblend(fb, x, y - s, 0xffffffff, 0.22 * k * (1 - s / l));
    }
  };
  // non-solid island details: grass tufts and hanging roots (sky), fluff (clouds), crystal shards (storm)
  function drawIsleDecor(fb) {
    for (const is of R.isles) {
      const xa = Math.max(0, is.x0 - G.worldX), xb = Math.min(W, is.x1 - G.worldX);
      const t0 = GY - is.alt + R.camY;
      if (xb <= xa || t0 > H + 4 || t0 + is.depth + 30 < 0) continue;
      for (let x = xa; x < xb; x++) {
        const wx = G.worldX + x, top = t0 + isleTopOff(is, wx), h = hash(wx, is.seed + 3);
        if (is.theme === 1) {
          if (h > 0.6) {
            const len = 1 + ((h - 0.6) * 7.5 | 0), sway = Math.sin(G.realTime * 2 + wx * 0.3) > 0.6 ? 1 : 0;
            for (let s = 0; s < len; s++) KC.pset(fb, x + (s === len - 1 ? sway : 0), top - 1 - s, s ? IC.grassHi : IC.grass);
          }
          if (h < 0.08) {
            const b = top + isleDepth(is, wx), len = 3 + (hash(wx, is.seed + 5) * 10 | 0);
            for (let s = 0; s < len; s++) KC.pset(fb, x + (s > len * 0.6 && h < 0.04 ? 1 : 0), b + s, s % 4 === 3 ? IC.root2 : IC.root);
          }
        } else if (is.theme === 2) {
          if (h > 0.82) KC.pblend(fb, x, top - 1, IC.cloudTop, 0.45);
        } else if (is.theme === 3) {
          if (h > 0.94) {
            const len = 2 + (hash(wx, is.seed + 6) * 3 | 0), glow = 0.6 + 0.4 * Math.sin(G.realTime * 4 + wx);
            for (let s = 0; s < len; s++) KC.pblend(fb, x, top - 1 - s, s === len - 1 ? IC.crystal2 : IC.crystal, glow);
          }
        }
      }
    }
  }
  R.renderFront = function (fb) {
    // dash trails: the cut line left behind the cat
    for (const f of G.fx) {
      if (f.type !== 'trail') continue;
      const k = f.life / f.max;
      const len = Math.hypot(f.x1 - f.x0, f.y1 - f.y0), n = Math.max(1, Math.ceil(len));
      const nx = -(f.y1 - f.y0) / (len || 1), ny = (f.x1 - f.x0) / (len || 1);
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        if (u < (1 - k) * 0.9) continue;                     // the tail is eaten first
        const x = f.x0 + (f.x1 - f.x0) * u, y = f.y0 + (f.y1 - f.y0) * u;
        const core = k > 0.55 ? 0xffffffff : f.c;
        KC.pset(fb, x, y, core);
        if (f.kill && k > 0.3) { KC.pblend(fb, x + nx, y + ny, f.c, 0.8 * k); KC.pblend(fb, x - nx, y - ny, f.c, 0.5 * k); }
      }
    }
    // speed lines while dashing
    const cat = G.cat;
    if (cat.state === 'dash' && R.dash) {
      const d = R.dash, ang = Math.atan2(d.y1 - d.y0, d.x1 - d.x0), ca = Math.cos(ang), sa = Math.sin(ang);
      for (let i = 0; i < 9; i++) {
        const u = Math.random();
        const bx = KC.lerp(d.x0, d.x1, u) + KC.rand(-20, 20) * -sa, by = KC.lerp(d.y0, d.y1, u) - 10 + KC.rand(-20, 20) * ca;
        const l = KC.rand(8, 24);
        for (let s = 0; s < l; s++) KC.pblend(fb, bx - ca * s, by - sa * s, 0xffffffff, 0.45 * (1 - s / l));
      }
    }
    // incoming warnings on the screen edges (chaser from behind, meteor from the right)
    for (const w of R.warnings) {
      if (((G.realTime * 10) | 0) % 2) continue;
      const red = KC.hex(w.kind === 'meteor' ? '#ffb040' : '#ff5060');
      if (w.side > 0) {
        KC.text(fb, '!', W - 10, w.y - 4, red, 2, 'left', KC.hex('#140c20'));
        KC.text(fb, '>', W - 18, w.y - 2, red, 1, 'left', null);
      } else {
        KC.text(fb, '!', 4, w.y - 4, red, 2, 'left', KC.hex('#140c20'));
        KC.text(fb, '<', 12, w.y - 2, red, 1, 'left', null);
      }
    }
    // deadly fall: blinking mark over the cat
    if (R.danger && G.state === 'play' && ((G.realTime * 8) | 0) % 2) KC.text(fb, '!', cat.x, cat.y - 34, KC.hex('#ff5060'), 2, 'center', KC.hex('#3a0a18'));
  };
  function drawAltimeter(fb, alt) {
    const x = W - 5, y0 = 28, y1 = 148, top = 3000;
    const yAt = (a) => Math.round(y1 - KC.clamp(a / top, 0, 1) * (y1 - y0));
    const edges = [0].concat(RT.bands, [top]);
    for (let b = 0; b < edges.length - 1; b++) {
      const ya = yAt(edges[b]), yb = yAt(edges[b + 1]);
      for (let y = yb; y <= ya; y++) { KC.pset(fb, x, y, BAND_COLORS[b]); KC.pblend(fb, x + 1, y, 0xff000000, 0.6); }
      KC.pset(fb, x - 1, ya, BAND_COLORS[b]);
    }
    if (R.bestPeak > 0) { const yp = yAt(R.bestPeak); KC.pset(fb, x - 2, yp, KC.hex('#ff9ae0')); KC.pset(fb, x - 1, yp, KC.hex('#ff9ae0')); }
    const yp = yAt(R.peak); KC.pset(fb, x - 2, yp, KC.hex('#ffd84a')); KC.pset(fb, x - 1, yp, KC.hex('#ffd84a'));
    const yc = yAt(alt), c = R.danger ? KC.hex('#ff5060') : 0xffffffff;
    KC.pset(fb, x - 2, yc, c); KC.pset(fb, x - 3, yc - 1, c); KC.pset(fb, x - 3, yc, c); KC.pset(fb, x - 3, yc + 1, c); KC.pset(fb, x - 4, yc, c);
  }
  R.drawHUD = function (fb) {
    const shadow = KC.hex('#140c20');
    KC.text(fb, Math.floor(G.worldX / 10) + 'M', 4, 12, KC.hex('#cfc4ff'), 1, 'left', shadow);
    if (R.chain >= 2 && G.state === 'play') KC.text(fb, 'AIR x' + R.chain, W / 2 + 22, 17, KC.hex('#9ff0ff'), 1, 'left', shadow);
    if (G.state === 'title') return;
    const alt = catAlt();
    if (R.peak > 150 || alt > 60) {
      drawAltimeter(fb, alt);
      KC.text(fb, 'ALT ' + km(alt), 4, 20, BAND_COLORS[bandOf(alt)], 1, 'left', shadow);
    }
    if (R.danger && G.state === 'play') {
      const gA = floorAlt(G.worldX + G.cat.x, alt);
      if (((G.realTime * 6) | 0) % 2) KC.text(fb, 'DEADLY FALL ' + km(alt - gA), W / 2, H - 10, KC.hex('#ff5060'), 1, 'center', shadow);
      if (!R.everSaved) KC.text(fb, 'CUT AN ENEMY NEAR THE GROUND TO LAND', W / 2, H - 18, KC.hex('#ffd0d8'), 1, 'center', shadow);
    }
    if (R.banner && G.state === 'play' && !(KC.Specials && KC.Specials.phase === 'fight')) {
      const b = R.banner, k = Math.min(1, b.t / 0.3);
      if (k > 0.25 || ((G.realTime * 20) | 0) % 2) KC.text(fb, b.s, W / 2, b.small ? 50 : 44, b.c, b.small ? 1 : 2, 'center', shadow);
    }
    if (G.state === 'over' && G.overT > 0.35 && R.peak > 240) {
      KC.text(fb, 'PEAK ' + km(R.peak) + (R.newPeak ? '  NEW!' : ''), W / 2, 104, KC.hex('#9ff0ff'), 1, 'center', shadow);
    }
    if (G.state === 'play' && R.kills === 0 && G.worldX < 260 && ((G.realTime * 2) | 0) % 2) KC.text(fb, 'ARROWS DASH TO THE GLOWING ENEMY', W / 2, 60, 0xffffffff, 1, 'center', shadow);
  };
})();
