// Katana Cat - progression: catalog (ranks, items, shards), run statistics, Dojo XP, coins, ranks, independent
// unlock tracks, shop, special-katana forging, milestones, collection rewards, post-run results.
// Gameplay reports events through the small KC.P.* calls below (all optional: the game runs without this file).
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const Save = KC.Save;
  const sfx = (name, ...a) => { const A = KC.Audio; if (A && A[name]) { try { A[name](...a); } catch (e) { /* never break */ } } };

  // ---- Ranks (Dojo XP, cumulative) -------------------------------------------------
  const RANKS = [
    { id: 'beginner', name: 'BEGINNER', xp: 0, color: '#a89a80', title: 'A STRAY WITH A STICK' },
    { id: 'apprentice', name: 'APPRENTICE', xp: 200, color: '#c8a070', title: 'FIRST REAL TRAINING' },
    { id: 'disciple', name: 'DISCIPLE', xp: 1000, color: '#e05050', title: 'THE RED SCARF' },
    { id: 'samurai', name: 'SAMURAI', xp: 3000, color: '#9ab0d0', title: 'STEEL AND ARMOUR' },
    { id: 'master', name: 'MASTER', xp: 7000, color: '#ffd84a', title: 'GOLDEN SHOGUN' },
    { id: 'grandmaster', name: 'GRANDMASTER', xp: 14000, color: '#ff9ae0', title: 'LEGEND OF THE BLADE' },
  ];
  const GM = 5;

  // ---- Stats shown on progress bars --------------------------------------------------
  const STAT_LABEL = {
    time: 'SECONDS SURVIVED', cuts: 'SUCCESSFUL CUTS', perfects: 'PERFECT CUTS', specials: 'SPECIAL TARGETS',
    executions: 'EXECUTIONS', enemies: 'ENEMIES DEFEATED', runs: 'RUNS',
  };

  // ---- Shards (special-katana materials) -----------------------------------------------
  const SHARDS = [
    { id: 'red', name: 'RED SHARD', color: '#ff4050', price: 150, where: 'RUNNER: ROOFTOP + SKY ENEMIES' },
    { id: 'shadow', name: 'SHADOW ORB', color: '#9a6aff', price: 250, where: 'RUNNER: SPACE ENEMIES' },
    { id: 'ice', name: 'ICE SHARD', color: '#9ff0ff', price: 150, where: 'RUNNER: SKY + CLOUD ENEMIES' },
    { id: 'flame', name: 'FLAME SHARD', color: '#ff8a2a', price: 200, where: 'RUNNER: BOMBS AND SKY MINES' },
    { id: 'neon', name: 'NEON SHARD', color: '#5affc8', price: 200, where: 'RUNNER: STORM ENEMIES' },
    { id: 'gold', name: 'GOLDEN SHARD', color: '#ffd84a', price: 300, where: 'RUNNER: GOLDEN TARGETS' },
    { id: 'dragon', name: 'DRAGON SHARD', color: '#4aff6a', price: 400, where: 'RUNNER: EXECUTIONS' },
  ];
  const SHARD = {}; for (const s of SHARDS) SHARD[s.id] = s;

  // ---- Items ----------------------------------------------------------------------------
  // rank: gate (the rank needed before this item can progress / be bought)
  // track: { stat, need } = independent progress bar (lifetime stat), unlocked automatically when full
  // price: coins in the shop · shard: { id, need } = forged from shards · reward: given by a milestone / collection
  const CATS = [
    { id: 'outfit', name: 'OUTFIT', hint: 'CLOTHES GROW WITH TIME SURVIVED' },
    { id: 'katana', name: 'KATANA', hint: 'BLADES GROW WITH SUCCESSFUL CUTS' },
    { id: 'trail', name: 'TRAIL', hint: 'TRAILS GROW WITH PERFECT CUTS' },
    { id: 'effect', name: 'FINISH FX', hint: 'EFFECTS GROW WITH SPECIAL TARGETS' },
    { id: 'head', name: 'HEADWEAR', hint: 'BUY IN THE SHOP OR EARN' },
    { id: 'fur', name: 'FUR', hint: 'BUY IN THE SHOP OR EARN' },
    { id: 'eyes', name: 'EYES', hint: 'BUY IN THE SHOP OR EARN' },
    { id: 'legend', name: 'LEGENDARY', hint: 'FORGED FROM SHARDS AT GRANDMASTER' },
    { id: 'dojo', name: 'DOJO', hint: 'NEW DOJOS OPEN WITH EVERY RANK' },
  ];
  const I = (cat, id, name, o) => Object.assign({ cat: cat, id: id, name: name, rank: 0 }, o || {});
  const ITEMS = [
    // outfits: survival time (seconds)
    I('outfit', 'rags', 'TORN RAGS', { def: true, desc: 'DIRTY CLOTH FULL OF HOLES' }),
    I('outfit', 'gi', 'TRAINING GI', { rank: 1, track: { stat: 'time', need: 180 }, desc: 'CLEAN WHITE TRAINING CLOTHES' }),
    I('outfit', 'scarf', 'RED SCARF', { rank: 2, track: { stat: 'time', need: 720 }, desc: 'THE SCARF OF A TRUE DISCIPLE' }),
    I('outfit', 'armor', 'LIGHT ARMOUR', { rank: 3, track: { stat: 'time', need: 1800 }, desc: 'IRON SHOULDER PLATES' }),
    I('outfit', 'shogun', 'SHOGUN ARMOUR', { rank: 4, track: { stat: 'time', need: 3600 }, desc: 'GOLDEN ARMOUR OF A LORD' }),
    I('outfit', 'kensei', 'KENSEI ROBE', { rank: 5, track: { stat: 'time', need: 6000 }, desc: 'ROBE OF THE SWORD SAINT' }),
    // standard katanas: successful cuts
    I('katana', 'stick', 'OLD STICK', { def: true, desc: 'FOUND IN THE GUTTER' }),
    I('katana', 'bokken', 'WOODEN KATANA', { rank: 1, track: { stat: 'cuts', need: 60 }, desc: 'A PROPER TRAINING SWORD' }),
    I('katana', 'copper', 'COPPER KATANA', { rank: 2, track: { stat: 'cuts', need: 600 }, desc: 'WARM COPPER BLADE' }),
    I('katana', 'steel', 'STEEL KATANA', { rank: 3, track: { stat: 'cuts', need: 1800 }, desc: 'FOLDED STEEL, RAZOR EDGE' }),
    I('katana', 'tachi', 'SHOGUN TACHI', { rank: 4, track: { stat: 'cuts', need: 4500 }, desc: 'BLACK BLADE, GOLDEN GUARD' }),
    I('katana', 'moon', 'MOONLIGHT BLADE', { rank: 5, track: { stat: 'cuts', need: 8000 }, desc: 'IT GLOWS LIKE THE MOON' }),
    // trails: perfect cuts (flow)
    I('trail', 'none', 'NO TRAIL', { def: true, desc: 'A PLAIN SWISH' }),
    I('trail', 'wind', 'WIND TRAIL', { rank: 1, track: { stat: 'perfects', need: 20 }, desc: 'A COOL BREEZE' }),
    I('trail', 'spirit', 'SPIRIT TRAIL', { rank: 2, track: { stat: 'perfects', need: 150 }, desc: 'CHANGES COLOUR WITH FLOW' }),
    I('trail', 'ember', 'EMBER TRAIL', { rank: 3, track: { stat: 'perfects', need: 450 }, desc: 'BURNING SPARKS' }),
    I('trail', 'sakura', 'SAKURA TRAIL', { rank: 4, track: { stat: 'perfects', need: 900 }, desc: 'CHERRY BLOSSOM PETALS' }),
    I('trail', 'celestial', 'CELESTIAL TRAIL', { rank: 5, track: { stat: 'perfects', need: 1600 }, desc: 'STARS FOLLOW THE BLADE' }),
    I('trail', 'rainbow', 'RAINBOW TRAIL', { reward: 'COMPLETE THE STYLE COLLECTION', desc: 'EVERY COLOUR AT ONCE' }),
    // finishing effects: special targets
    I('effect', 'sparks', 'SPARKS', { def: true, desc: 'SIMPLE HIT SPARKS' }),
    I('effect', 'ink', 'INK BURST', { rank: 2, track: { stat: 'specials', need: 5 }, desc: 'BRUSH-STROKE INK SPLASH' }),
    I('effect', 'thunder', 'THUNDER', { rank: 3, track: { stat: 'specials', need: 20 }, desc: 'A LIGHTNING CRACK' }),
    I('effect', 'petals', 'PETAL STORM', { rank: 4, track: { stat: 'specials', need: 50 }, desc: 'A BURST OF PETALS' }),
    I('effect', 'void', 'VOID SLASH', { rank: 5, track: { stat: 'specials', need: 90 }, desc: 'THE SCREEN SPLITS IN TWO' }),
    // headwear
    I('head', 'nohat', 'NOTHING', { def: true, desc: 'JUST EARS' }),
    I('head', 'band', 'HEADBAND', { price: 250, desc: 'A RED TRAINING HEADBAND' }),
    I('head', 'straw', 'STRAW HAT', { rank: 1, price: 600, desc: 'A WANDERER\'S HAT' }),
    I('head', 'hood', 'NINJA HOOD', { reward: 'MILESTONE: 1000 LIFETIME CUTS', desc: 'SILENT AND DARK' }),
    I('head', 'helmet', 'SAMURAI HELMET', { rank: 3, price: 1800, desc: 'WITH A GOLDEN CRESCENT' }),
    I('head', 'mask', 'DEMON MASK', { reward: 'MILESTONE: 10 EXECUTIONS', desc: 'A RED ONI MASK' }),
    // fur
    I('fur', 'midnight', 'MIDNIGHT', { def: true, desc: 'A BLACK ALLEY CAT' }),
    I('fur', 'ginger', 'GINGER', { price: 450, desc: 'ORANGE TABBY' }),
    I('fur', 'white', 'SNOW WHITE', { price: 450, desc: 'WHITE AS SNOW' }),
    I('fur', 'ash', 'ASH GREY', { rank: 2, price: 700, desc: 'SMOKY GREY' }),
    I('fur', 'lucky', 'LUCKY GOLD', { reward: 'FINISH EVERY WEEKLY GOAL ONCE', desc: 'A GOLDEN LUCKY CAT' }),
    // eyes
    I('eyes', 'gold', 'GOLD EYES', { def: true, desc: 'SHARP AND YELLOW' }),
    I('eyes', 'jade', 'JADE EYES', { price: 300, desc: 'GREEN LIKE BAMBOO' }),
    I('eyes', 'ice', 'ICE EYES', { rank: 1, price: 300, desc: 'COLD BLUE' }),
    I('eyes', 'ruby', 'RUBY GLOW', { reward: 'MILESTONE: FIRST S FLOW RANK', desc: 'GLOWING RED EYES' }),
    // legendary katanas: shards, Grandmaster only
    I('legend', 'k_red', 'RED KATANA', { rank: GM, shard: { id: 'red', need: 20 }, desc: 'A BLADE OF RED CRYSTAL' }),
    I('legend', 'k_shadow', 'SHADOW KATANA', { rank: GM, shard: { id: 'shadow', need: 30 }, desc: 'IT DRINKS THE LIGHT' }),
    I('legend', 'k_ice', 'ICE KATANA', { rank: GM, shard: { id: 'ice', need: 30 }, desc: 'FROST ON EVERY CUT' }),
    I('legend', 'k_flame', 'FLAME KATANA', { rank: GM, shard: { id: 'flame', need: 40 }, desc: 'A BURNING EDGE' }),
    I('legend', 'k_neon', 'NEON KATANA', { rank: GM, shard: { id: 'neon', need: 40 }, desc: 'BUZZING LIGHT BLADE' }),
    I('legend', 'k_gold', 'GOLDEN KATANA', { rank: GM, shard: { id: 'gold', need: 60 }, desc: 'PURE GOLD, PURE SKILL' }),
    I('legend', 'k_dragon', 'DRAGON KATANA', { rank: GM, shard: { id: 'dragon', need: 80 }, desc: 'A DRAGON SLEEPS INSIDE' }),
    // dojos: open with the ranks (cosmetic backdrop of the home screen and of classic mode)
    I('dojo', 'yard', 'ABANDONED YARD', { def: true, desc: 'WHERE IT ALL BEGINS' }),
    I('dojo', 'temple', 'TEMPLE COURTYARD', { rank: 1, desc: 'A REAL TRAINING GROUND' }),
    I('dojo', 'snow', 'SNOW DOJO', { rank: 2, desc: 'FALLING SNOW, FROZEN POND' }),
    I('dojo', 'lava', 'LAVA DOJO', { rank: 3, desc: 'GLOWING LAVA AND EMBERS' }),
    I('dojo', 'space', 'SPACE DOJO', { rank: 4, desc: 'STARS AND DISTANT PLANETS' }),
    I('dojo', 'golden', 'CELESTIAL DOJO', { reward: 'ALL STANDARD KATANAS', desc: 'A GOLDEN HALL ABOVE THE CLOUDS' }),
  ];
  const ITEM = {}; for (const it of ITEMS) ITEM[it.id] = it;
  // legendary katanas are equipped in the katana slot
  const slotOf = (it) => (it.cat === 'legend' ? 'katana' : it.cat);

  // ---- Collections that give a reward when complete -----------------------------------
  const COLLECTIONS = [
    { id: 'col_katana', name: 'STANDARD KATANAS', items: ['stick', 'bokken', 'copper', 'steel', 'tachi', 'moon'], reward: 'golden' },
    { id: 'col_style', name: 'STYLE COLLECTION', items: ['band', 'straw', 'helmet', 'ginger', 'white', 'ash', 'jade', 'ice'], reward: 'rainbow' },
  ];

  // ---- Milestones (one-time, small rewards) ---------------------------------------------
  const MILESTONES = [
    { id: 'm_cuts100', name: 'FIRST 100 CUTS', stat: 'cuts', need: 100, coins: 50 },
    { id: 'm_cuts500', name: '500 CUTS', stat: 'cuts', need: 500, coins: 100 },
    { id: 'm_cuts1000', name: '1,000 LIFETIME CUTS', stat: 'cuts', need: 1000, coins: 150, item: 'hood' },
    { id: 'm_cuts5000', name: '5,000 LIFETIME CUTS', stat: 'cuts', need: 5000, coins: 500 },
    { id: 'm_cuts10000', name: '10,000 LIFETIME CUTS', stat: 'cuts', need: 10000, coins: 1000 },
    { id: 'm_runs10', name: '10 RUNS', stat: 'runs', need: 10, coins: 80 },
    { id: 'm_runs50', name: '50 RUNS', stat: 'runs', need: 50, coins: 250 },
    { id: 'm_runs100', name: '100 RUNS', stat: 'runs', need: 100, coins: 500 },
    { id: 'm_survive60', name: 'SURVIVE 60 SECONDS IN ONE RUN', run: 'time', need: 60, coins: 100 },
    { id: 'm_combo50', name: '50 COMBO IN ONE RUN', run: 'bestCombo', need: 50, coins: 150 },
    { id: 'm_flowS', name: 'FIRST S FLOW RANK', run: 'bestFlow', need: 3, coins: 100, item: 'ruby' },
    { id: 'm_exec1', name: 'FIRST EXECUTION', stat: 'executions', need: 1, coins: 100 },
    { id: 'm_exec10', name: '10 EXECUTIONS', stat: 'executions', need: 10, coins: 200, item: 'mask' },
    { id: 'm_record', name: 'BEAT A PERSONAL RECORD', stat: 'records', need: 1, coins: 50 },
    { id: 'm_space', name: 'REACH SPACE IN RUNNER', run: 'peak', need: 2500, coins: 200 },
    { id: 'm_isle', name: 'LAND ON A SKY ISLAND', run: 'islands', need: 1, coins: 50 },
    { id: 'm_golden', name: 'CUT 10 GOLDEN TARGETS', stat: 'golden', need: 10, coins: 120 },
  ];

  // ---- Flow rank (C B A S) by consecutive successful cuts ---------------------------------
  const FLOW = [
    { id: 'C', at: 0, mult: 1, color: '#9aa8c8' },
    { id: 'B', at: 10, mult: 2, color: '#9ff0ff' },
    { id: 'A', at: 25, mult: 3, color: '#ffb040' },
    { id: 'S', at: 50, mult: 4, color: '#ff6ae0' },
  ];
  function flowRankOf(combo) { let r = 0; while (r < 3 && combo >= FLOW[r + 1].at) r++; return r; }

  // Which target sprites count as living ENEMIES (the rest are objects: crates, pots, bombs, stars ...)
  const ENEMY = new Set(['ninja', 'slime', 'crow', 'lantern', 'puff', 'tengu', 'starjelly', 'kasa', 'komainu', 'oni', 'usagi', 'ironsam', 'armorninja']);

  const P = KC.P = {
    RANKS: RANKS, ITEMS: ITEMS, ITEM: ITEM, CATS: CATS, SHARDS: SHARDS, SHARD: SHARD, COLLECTIONS: COLLECTIONS,
    MILESTONES: MILESTONES, FLOW: FLOW, STAT_LABEL: STAT_LABEL, GM: GM, flowRankOf: flowRankOf, ENEMY: ENEMY,
    run: null, last: null, toasts: [],
  };
  const D = () => Save.data;

  // ---- Save bootstrap ----------------------------------------------------------------
  P.init = function () {
    if (!Save.data) Save.load();
    const d = D();
    for (const it of ITEMS) if (it.def) d.owned[it.id] = 1;
    for (const c of CATS) {
      if (c.id === 'legend') continue;
      const cur = ITEM[d.equip[c.id]];
      if (!cur || !d.owned[cur.id] || slotOf(cur) !== c.id) d.equip[c.id] = ITEMS.find((it) => it.cat === c.id && it.def).id;
    }
    for (const s of SHARDS) if (!(s.id in d.shards)) d.shards[s.id] = 0;
    // dojos open with the ranks (also after loading an older save)
    checkUnlocks([]);
    if (KC.Missions) KC.Missions.refresh();
    Save.write();
    return d;
  };

  // ---- Ranks ---------------------------------------------------------------------------
  P.rankOf = function (xp) { let r = 0; while (r < RANKS.length - 1 && xp >= RANKS[r + 1].xp) r++; return r; };
  P.rank = function () { return P.rankOf(D().xp); };
  // progress inside the current rank: { r, cur, need, frac } (need = 0 at the top rank)
  P.rankProgress = function (xp) {
    if (xp === undefined) xp = D().xp;
    const r = P.rankOf(xp);
    if (r >= RANKS.length - 1) return { r: r, cur: xp - RANKS[r].xp, need: 0, frac: 1 };
    const a = RANKS[r].xp, b = RANKS[r + 1].xp;
    return { r: r, cur: xp - a, need: b - a, frac: (xp - a) / (b - a) };
  };

  // ---- Item state for the UI --------------------------------------------------------------
  // { owned, equipped, gateOk, kind: 'track'|'shop'|'forge'|'reward'|'rank'|'default', prog, need, frac, line }
  P.itemState = function (it) {
    if (typeof it === 'string') it = ITEM[it];
    const d = D(), r = P.rank();
    const st = { it: it, owned: !!d.owned[it.id], equipped: d.equip[slotOf(it)] === it.id, gateOk: r >= it.rank, prog: 0, need: 0, frac: 0, line: '', kind: 'default' };
    if (it.def) { st.kind = 'default'; st.line = 'STARTER'; }
    else if (it.track) {
      st.kind = 'track'; st.need = it.track.need; st.prog = Math.min(st.need, Math.floor(d.stats[it.track.stat] || 0));
      st.frac = st.prog / st.need;
      const lbl = STAT_LABEL[it.track.stat] || it.track.stat.toUpperCase();
      st.line = it.track.stat === 'time' ? fmtTime(st.prog) + ' / ' + fmtTime(st.need) + ' SURVIVED' : fmtNum(st.prog) + ' / ' + fmtNum(st.need) + ' ' + lbl;
    } else if (it.shard) {
      st.kind = 'forge'; st.need = it.shard.need; st.prog = Math.min(st.need, d.shards[it.shard.id] || 0); st.frac = st.prog / st.need;
      st.line = SHARD[it.shard.id].name + 'S: ' + st.prog + ' / ' + st.need;
    } else if (it.price) {
      st.kind = 'shop'; st.need = it.price; st.prog = Math.min(it.price, d.coins); st.frac = st.prog / st.need;
      st.line = 'SHOP: ' + fmtNum(it.price) + ' COINS';
    } else if (it.reward) { st.kind = 'reward'; st.line = it.reward; }
    else { st.kind = 'rank'; st.line = 'REACH ' + RANKS[it.rank].name; st.frac = st.gateOk ? 1 : 0; }
    if (!st.gateOk && it.rank > 0) st.lock = 'REACH ' + RANKS[it.rank].name;
    if (st.owned) st.frac = 1;
    return st;
  };
  P.items = function (cat) { return ITEMS.filter((it) => it.cat === cat); };
  P.isNew = function (id) { const d = D(); return !!d.owned[id] && !d.seen[id] && !ITEM[id].def; };
  P.markSeen = function (id) { const d = D(); if (d.owned[id] && !d.seen[id]) { d.seen[id] = 1; Save.write(); } };
  P.newCount = function (cat) { let n = 0; for (const it of ITEMS) if ((!cat || it.cat === cat) && P.isNew(it.id)) n++; return n; };

  P.equip = function (id) {
    const it = ITEM[id], d = D();
    if (!it || !d.owned[id]) return false;
    d.equip[slotOf(it)] = id; d.seen[id] = 1;
    Save.write();
    if (KC.Looks) KC.Looks.invalidate();
    return true;
  };
  P.equipped = function (slot) { return D().equip[slot]; };

  // ---- Shop ------------------------------------------------------------------------------
  // returns '' on success or the reason it failed
  P.buy = function (id) {
    const it = ITEM[id], d = D();
    if (!it || !it.price) return 'NOT FOR SALE';
    if (d.owned[id]) return 'ALREADY OWNED';
    if (P.rank() < it.rank) return 'REACH ' + RANKS[it.rank].name;
    if (d.coins < it.price) return 'NEED ' + fmtNum(it.price - d.coins) + ' MORE COINS';
    d.coins -= it.price;
    grant(id, []);
    Save.write();
    sfx('unlock');
    return '';
  };
  P.shardShopOpen = function () { return P.rank() >= GM; };
  P.buyShard = function (sid) {
    const s = SHARD[sid], d = D();
    if (!s) return 'UNKNOWN';
    if (!P.shardShopOpen()) return 'OPENS AT GRANDMASTER';
    if (d.coins < s.price) return 'NEED ' + fmtNum(s.price - d.coins) + ' MORE COINS';
    d.coins -= s.price; d.shards[sid] = (d.shards[sid] || 0) + 1;
    Save.write(); sfx('coin', 6);
    return '';
  };
  P.forge = function (id) {
    const it = ITEM[id], d = D();
    if (!it || !it.shard) return 'CANNOT FORGE';
    if (d.owned[id]) return 'ALREADY FORGED';
    if (P.rank() < GM) return 'REACH GRANDMASTER';
    const have = d.shards[it.shard.id] || 0;
    if (have < it.shard.need) return 'NEED ' + (it.shard.need - have) + ' MORE ' + SHARD[it.shard.id].name + 'S';
    d.shards[it.shard.id] = have - it.shard.need;
    grant(id, []);
    Save.write(); sfx('unlock');
    return '';
  };
  P.addCoins = function (n) { const d = D(); n = Math.max(0, Math.floor(n)); d.coins += n; d.stats.coinsEarned += n; return n; };
  P.addXP = function (n) { const d = D(); n = Math.max(0, Math.floor(n)); d.xp += n; d.stats.xpEarned += n; return n; };

  // Give an item; standard gear with a progress track is put on at once (it is the upgrade the player worked for).
  function grant(id, out) {
    const d = D(), it = ITEM[id];
    if (!it || d.owned[id]) return false;
    d.owned[id] = 1; d.stats.unlocks++;
    if (it.track || it.shard) d.equip[slotOf(it)] = id;
    if (KC.Looks) KC.Looks.invalidate();
    out.push(id);
    if (KC.Missions) KC.Missions.event('unlock', 1);
    return true;
  }
  P.grant = (id) => grant(id, []);

  // Unlock everything whose condition is met; returns the new item ids (pushed into `out`).
  function checkUnlocks(out) {
    const d = D(), r = P.rank();
    for (let pass = 0; pass < 2; pass++) {
      for (const it of ITEMS) {
        if (d.owned[it.id] || it.def) continue;
        if (it.track && r >= it.rank && (d.stats[it.track.stat] || 0) >= it.track.need) grant(it.id, out);
        else if (it.cat === 'dojo' && !it.reward && !it.price && r >= it.rank) grant(it.id, out);
      }
      for (const c of COLLECTIONS) if (!d.owned[c.reward] && c.items.every((id) => d.owned[id])) grant(c.reward, out);
    }
    return out;
  }
  P.checkUnlocks = () => checkUnlocks([]);

  // ---- Milestones ---------------------------------------------------------------------------
  function checkMilestones(run, out) {
    const d = D();
    for (const m of MILESTONES) {
      if (d.milestones[m.id]) continue;
      const v = m.stat ? (d.stats[m.stat] || 0) : (run ? (run[m.run] || 0) : 0);
      if (v < m.need) continue;
      d.milestones[m.id] = 1;
      if (m.coins) P.addCoins(m.coins);
      const items = [];
      if (m.item) grant(m.item, items);
      out.push({ m: m, items: items });
    }
    return out;
  }
  P.milestoneProgress = function (m) {
    const d = D();
    if (d.milestones[m.id]) return 1;
    const v = m.stat ? (d.stats[m.stat] || 0) : (m.run === 'peak' ? d.stats.peak : m.run === 'bestCombo' ? d.stats.bestCombo : m.run === 'bestFlow' ? d.stats.bestFlow : m.run === 'islands' ? Math.min(1, d.stats.islands) : 0);
    return KC.clamp(v / m.need, 0, 1);
  };

  // ---- Run tracking (called by the gameplay code) ----------------------------------------
  P.runStart = function (mode) {
    if (!D()) P.init();
    P.run = {
      mode: mode, time: 0, cuts: 0, enemies: 0, perfects: 0, specials: 0, executions: 0, golden: 0, bombs: 0,
      combo: 0, bestCombo: 0, flow: 0, bestFlow: 0, coinBonus: 0, shards: {}, peak: 0, distance: 0, islands: 0, score: 0,
      ended: false,
    };
    if (KC.Missions) KC.Missions.runStart(P.run);
  };
  P.tick = function (dt) { const r = P.run; if (r && !r.ended) r.time += dt; };
  // every successful cut (t = target, perfect = PERFECT in classic / air-chain cut in runner)
  P.cut = function (t, perfect) {
    const r = P.run; if (!r || r.ended) return;
    const def = t && t.def ? t.def : {};
    r.cuts++;
    if (ENEMY.has(def.sprite)) r.enemies++;
    if (perfect) r.perfects++;
    if (def.explode) r.bombs++;
    if (def.golden) { r.golden++; r.specials++; r.coinBonus += 10; }
    else if (def.special) r.specials++;
    if (KC.Missions) KC.Missions.live(r);
  };
  // the consecutive-cut combo changed (it drives the flow rank)
  P.combo = function (n) {
    const r = P.run; if (!r || r.ended) return 0;
    r.combo = n;
    if (n > r.bestCombo) r.bestCombo = n;
    const f = flowRankOf(n);
    const up = f > r.flow;
    r.flow = f;
    if (f > r.bestFlow) r.bestFlow = f;
    return up ? f : 0;
  };
  P.execution = function () { const r = P.run; if (!r || r.ended) return; r.executions++; r.specials++; r.coinBonus += 25; };
  P.shard = function (sid) { const r = P.run; if (!r || r.ended || !SHARD[sid]) return; r.shards[sid] = (r.shards[sid] || 0) + 1; };
  P.runnerInfo = function (peak, distance, islands) { const r = P.run; if (!r) return; r.peak = peak; r.distance = distance; r.islands = islands; };

  // Rewards of a finished run (pure function of the run numbers: shown on the results screen and tested).
  P.calcRewards = function (r) {
    const xp = 10 + r.cuts + r.enemies + Math.floor(r.perfects / 2) + Math.floor(r.time / 2) + r.specials * 15 + Math.floor(r.bestCombo / 2);
    const coins = r.cuts + Math.floor(r.enemies / 2) + Math.floor(r.time / 5) + r.coinBonus + Math.floor(r.bestCombo / 10) * 5;
    return { xp: xp, coins: coins };
  };

  // The run is over: bank everything, check ranks / unlocks / missions / milestones, build the results.
  P.runEnd = function (score, streak) {
    const r = P.run;
    if (!r || r.ended) return P.last;
    r.ended = true;
    r.score = Math.floor(score || 0);
    const d = D(), s = d.stats, mode = r.mode === 'runner' ? 'runner' : 'classic';
    const rankBefore = P.rank(), xpBefore = d.xp, coinsBefore = d.coins;
    // personal record (per mode)
    const prevBest = d.best[mode];
    const newRecord = r.score > prevBest && r.score > 0;
    r._prevBest = prevBest;
    if (newRecord) { d.best[mode] = r.score; if (prevBest > 0) s.records++; }
    if (streak > d.bestStreak[mode]) d.bestStreak[mode] = streak;
    // lifetime stats
    s.runs++; if (mode === 'runner') s.runsRunner++; else s.runsClassic++;
    s.cuts += r.cuts; s.enemies += r.enemies; s.perfects += r.perfects; s.specials += r.specials; s.executions += r.executions;
    s.golden += r.golden; s.bombs += r.bombs; s.time += r.time; s.totalScore += r.score;
    s.bestCombo = Math.max(s.bestCombo, r.bestCombo); s.bestFlow = Math.max(s.bestFlow, r.bestFlow);
    s.peak = Math.max(s.peak, r.peak); s.distance += r.distance; s.islands += r.islands;
    let shardN = 0;
    for (const k in r.shards) { d.shards[k] = (d.shards[k] || 0) + r.shards[k]; shardN += r.shards[k]; }
    s.shardsFound += shardN;
    // rewards
    const rw = P.calcRewards(r);
    const xp = P.addXP(rw.xp + (newRecord && prevBest > 0 ? 25 : 0));
    const coins = P.addCoins(rw.coins);
    // missions, daily, weekly (they may add coins)
    const missions = KC.Missions ? KC.Missions.runEnd(r) : { done: [], shown: [] };
    // ranks, unlocks, milestones
    const rankAfter = P.rank();
    const unlocks = [];
    const miles = [];
    for (let k = 0; k < 3; k++) {          // milestones can give items that complete a collection: repeat
      checkUnlocks(unlocks);
      checkMilestones(r, miles);
    }
    if (rankAfter > d.rankSeen) d.rankSeen = rankAfter;
    Save.write();
    P.last = {
      mode: mode, run: r, score: r.score, best: d.best[mode], prevBest: prevBest, newRecord: newRecord,
      xp: xp, coins: coins, coinsTotal: d.coins, coinsBefore: coinsBefore, xpBefore: xpBefore, xpAfter: d.xp,
      rankBefore: rankBefore, rankAfter: rankAfter, unlocks: unlocks, milestones: miles, missions: missions,
      shards: r.shards, next: P.nextUnlocks(3),
    };
    return P.last;
  };

  // The closest locked items with a visible progress bar (for "NEXT UNLOCK")
  P.nextUnlocks = function (n) {
    const out = [];
    for (const it of ITEMS) {
      if (D().owned[it.id] || it.def) continue;
      const st = P.itemState(it);
      if (st.kind === 'track' && st.gateOk) out.push(st);
      else if (st.kind === 'forge' && st.gateOk) out.push(st);
      else if (st.kind === 'shop' && st.gateOk) out.push(st);
    }
    out.sort((a, b) => b.frac - a.frac);
    // when nothing is in progress yet, show what the next rank opens
    if (!out.length) {
      const r = P.rank();
      for (const it of ITEMS) if (it.rank === r + 1 && it.track) { out.push(P.itemState(it)); break; }
    }
    return out.slice(0, n || 3);
  };

  // ---- Settings ----------------------------------------------------------------------------
  P.applySettings = function () {
    const st = D().settings;
    if (KC.Audio && KC.Audio.setVolume) { try { KC.Audio.setVolume(st.volume); } catch (e) { /* ignore */ } }
  };

  // ---- Formatting helpers (shared by the menus) --------------------------------------------
  function fmtNum(n) { n = Math.floor(n); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtTime(s) { s = Math.floor(s); const m = Math.floor(s / 60); return m > 0 ? m + 'M ' + String(s % 60).padStart(2, '0') + 'S' : s + 'S'; }
  P.fmtNum = fmtNum; P.fmtTime = fmtTime;
})();
