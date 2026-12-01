// Katana Cat - missions: 3 active missions, daily missions, the Daily Dojo Challenge (same for every player on the
// same date: seeded by the date), weekly objectives. Progress persists in KC.Save; rewards are claimed in the menu.
// Missing a day is never punished: there are no streaks, a new day simply brings new goals.
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const Save = KC.Save;
  const D = () => Save.data;
  const km = (a) => (a * 0.04).toFixed(a * 0.04 < 10 ? 1 : 0) + ' KM';
  const FLOWN = ['C', 'B', 'A', 'S'];

  // kind: 'sum' = adds up over runs · 'best' = must be reached inside ONE run · 'event' = special counters
  // n: target per tier (tier = player rank), r: coin reward
  const TYPES = {
    cuts: { kind: 'sum', v: (r) => r.cuts, n: [50, 80, 120, 200, 300, 400], r: 100, text: (n) => 'CUT ' + n + ' OBJECTS' },
    enemies: { kind: 'sum', v: (r) => r.enemies, n: [25, 40, 60, 100, 150, 200], r: 100, text: (n) => 'DEFEAT ' + n + ' ENEMIES' },
    combo: { kind: 'best', v: (r) => r.bestCombo, n: [15, 20, 30, 40, 50, 60], r: 150, text: (n) => 'CUT ' + n + ' IN A ROW WITHOUT A MISS' },
    survive: { kind: 'best', v: (r) => Math.floor(r.time), n: [30, 45, 60, 75, 90, 120], r: 150, text: (n) => 'SURVIVE ' + n + ' SECONDS IN ONE RUN' },
    perfects: { kind: 'sum', v: (r) => r.perfects, n: [10, 20, 40, 60, 90, 120], r: 120, text: (n) => 'LAND ' + n + ' PERFECT CUTS' },
    runs: { kind: 'sum', v: () => 1, end: true, n: [3, 3, 4, 5, 5, 5], r: 80, text: (n) => 'PLAY ' + n + ' RUNS' },
    bombs: { kind: 'sum', v: (r) => r.bombs, n: [3, 5, 8, 10, 12, 15], r: 120, text: (n) => 'CUT ' + n + ' BOMBS' },
    golden: { kind: 'sum', v: (r) => r.golden, n: [1, 2, 3, 4, 5, 6], r: 150, text: (n) => 'CUT ' + n + ' GOLDEN TARGET' + (n > 1 ? 'S' : '') },
    flow: { kind: 'best', v: (r) => r.bestFlow, n: [1, 1, 2, 2, 3, 3], r: 150, text: (n) => 'REACH FLOW RANK ' + FLOWN[n] },
    exec: { kind: 'sum', v: (r) => r.executions, n: [1, 1, 2, 2, 3, 3], r: 200, text: (n) => 'WIN ' + n + ' EXECUTION DUEL' + (n > 1 ? 'S' : '') },
    record: { kind: 'sum', v: (r) => (r.recordBeaten ? 1 : 0), end: true, n: [1, 1, 1, 1, 1, 1], r: 250, text: () => 'BEAT YOUR PERSONAL RECORD', minRuns: 2 },
    distance: { kind: 'sum', v: (r) => Math.floor(r.distance / 10), n: [300, 500, 800, 1200, 1500, 2000], r: 120, text: (n) => 'RUN ' + n + ' M IN RUNNER' },
    climb: { kind: 'best', v: (r) => Math.floor(r.peak), n: [240, 400, 900, 1200, 1600, 2500], r: 150, text: (n) => 'CLIMB TO ' + km(n) + ' IN RUNNER' },
  };
  // weekly-only counters (fed by events, not by run numbers)
  const WEEKLY = {
    w_tasks: { n: 8, r: 400, text: (n) => 'COMPLETE ' + n + ' DAILY TASKS' },
    w_score: { n: 150000, r: 400, text: (n) => 'SCORE ' + fmt(n) + ' IN TOTAL', v: (r) => r.score },
    w_coins: { n: 2000, r: 300, text: (n) => 'EARN ' + fmt(n) + ' COINS' },
    w_unlock: { n: 1, r: 300, text: () => 'UNLOCK A NEW ITEM' },
    w_cuts: { n: 1000, r: 400, text: (n) => 'CUT ' + fmt(n) + ' OBJECTS', v: (r) => r.cuts },
    w_runs: { n: 15, r: 300, text: (n) => 'PLAY ' + n + ' RUNS', v: () => 1, end: true },
  };
  const GENERAL_POOL = ['cuts', 'enemies', 'combo', 'survive', 'perfects', 'runs', 'bombs', 'golden', 'flow', 'exec', 'record', 'distance', 'climb'];
  const DAILY_POOL = ['cuts', 'enemies', 'perfects', 'runs', 'bombs', 'distance'];
  const CHALLENGES = [
    { name: 'THE GOLDEN TEST', goals: [['combo', 30], ['bombs', 5], ['survive', 45]] },
    { name: 'THE IRON WILL', goals: [['survive', 60], ['enemies', 40], ['exec', 1]] },
    { name: 'STORM OF BLADES', goals: [['cuts', 100], ['perfects', 25], ['flow', 2]] },
    { name: 'THE QUIET MIND', goals: [['combo', 25], ['perfects', 20], ['runs', 3]] },
    { name: 'PAPER TIGER', goals: [['enemies', 50], ['golden', 2], ['combo', 20]] },
    { name: 'MOON TRIAL', goals: [['climb', 400], ['distance', 400], ['cuts', 80]] },
    { name: 'THE LONG ROAD', goals: [['distance', 600], ['survive', 45], ['bombs', 4]] },
    { name: 'FIRE AND STEEL', goals: [['bombs', 6], ['exec', 1], ['perfects', 30]] },
  ];
  const CH_REWARD = { coins: 300, xp: 40 };
  const DAILY_REWARD = 100;

  function fmt(n) { return KC.P ? KC.P.fmtNum(n) : String(n); }
  // small deterministic RNG from a string (same date -> same challenge for every player)
  function seeded(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
  }

  const M = KC.Missions = { TYPES: TYPES, WEEKLY: WEEKLY, CHALLENGES: CHALLENGES, CH_REWARD: CH_REWARD, toasts: [], _live: {} };

  function tier() { return KC.P ? Math.min(5, KC.P.rank()) : 0; }
  function make(id, target, reward) { return { id: id, target: target, base: 0, prog: 0, reward: reward, done: false, claimed: false, n: 0 }; }
  function newGeneral(exclude) {
    const d = D();
    const pool = GENERAL_POOL.filter((id) => !exclude.includes(id) && !(TYPES[id].minRuns && d.stats.runs < TYPES[id].minRuns));
    // runner missions only for players who have tried runner
    const p2 = pool.filter((id) => (id !== 'distance' && id !== 'climb') || d.stats.runsRunner > 0);
    const list = p2.length ? p2 : pool;
    d.missions.seq++;
    const id = list[(d.missions.seq * 7 + Math.floor(Math.random() * list.length)) % list.length];
    const t = tier(), ty = TYPES[id];
    return make(id, ty.n[t], ty.r + t * 25);
  }

  // Fill empty mission slots, roll a new day / week when the date changed.
  M.refresh = function () {
    const d = D();
    let changed = false;
    while (d.missions.slots.length < 3) { d.missions.slots.push(newGeneral(d.missions.slots.map((s) => s.id))); changed = true; }
    const day = Save.dayKey();
    if (d.daily.day !== day) {
      const rnd = seeded('kc-day-' + day);
      const ch = CHALLENGES[Math.floor(rnd() * CHALLENGES.length)];
      d.daily.day = day;
      d.daily.challenge = { name: ch.name, claimed: false, goals: ch.goals.map(([id, n]) => make(id, n, 0)) };
      const used = ch.goals.map((g) => g[0]);
      d.daily.list = [];
      const pool = DAILY_POOL.filter((id) => !used.includes(id));
      for (let i = 0; i < 2; i++) {
        const id = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
        d.daily.list.push(make(id, Math.round(TYPES[id].n[1] * 1.2), DAILY_REWARD));
      }
      changed = true;
    }
    const week = Save.weekKey();
    if (d.weekly.week !== week) {
      const rnd = seeded('kc-week-' + week);
      const ids = Object.keys(WEEKLY);
      const pick = ['w_tasks'];
      while (pick.length < 3) { const id = ids[Math.floor(rnd() * ids.length)]; if (!pick.includes(id)) pick.push(id); }
      d.weekly.week = week;
      d.weekly.list = pick.map((id) => make(id, WEEKLY[id].n, WEEKLY[id].r));
      d.weekly.bonus = false;
      changed = true;
    }
    if (changed) Save.write();
    return changed;
  };

  // every mission object that is currently active, with its definition
  function allActive() {
    const d = D(), out = [];
    for (const m of d.missions.slots) out.push({ m: m, def: TYPES[m.id], group: 'general' });
    for (const m of d.daily.list) out.push({ m: m, def: TYPES[m.id], group: 'daily' });
    if (d.daily.challenge) for (const m of d.daily.challenge.goals) out.push({ m: m, def: TYPES[m.id], group: 'challenge' });
    for (const m of d.weekly.list) out.push({ m: m, def: WEEKLY[m.id], group: 'weekly' });
    return out;
  }
  M.active = allActive;
  M.text = function (m) { const def = TYPES[m.id] || WEEKLY[m.id]; return def ? def.text(m.target) : m.id; };

  // value this run would add / reach for a mission
  function runValue(e, run, atEnd) {
    const def = e.def;
    if (!def || !def.v) return 0;
    if (def.end && !atEnd) return 0;
    return def.v(run) || 0;
  }
  // progress including the run in progress (for the HUD and the results screen)
  M.progressWith = function (e, run, atEnd) {
    const m = e.m;
    if (m.done) return m.target;
    if (!run) return m.prog;
    const v = runValue(e, run, atEnd);
    return Math.min(m.target, e.def && e.def.kind === 'best' ? Math.max(m.prog, v) : m.prog + v);
  };

  M.runStart = function () { M.refresh(); M._live = {}; M.toasts.length = 0; };
  // live check during a run: announce missions that just got completed
  M.live = function (run) {
    for (const e of allActive()) {
      if (e.m.done || !e.def || !e.def.v) continue;
      const key = e.group + ':' + e.m.id;
      if (M._live[key]) continue;
      if (M.progressWith(e, run, false) >= e.m.target) {
        M._live[key] = 1;
        M.toasts.push({ s: e.group === 'challenge' ? 'CHALLENGE GOAL DONE!' : 'MISSION DONE!', sub: M.text(e.m), t: 2.2 });
        if (KC.Audio && KC.Audio.unlock) { try { KC.Audio.unlock(); } catch (er) { /* ignore */ } }
      }
    }
  };

  // non-run events (weekly counters): 'task' = a daily task got done, 'coins' = coins earned, 'unlock' = item unlocked
  M.event = function (what, n) {
    const d = D();
    if (!d || !d.weekly) return;
    const id = what === 'task' ? 'w_tasks' : what === 'coins' ? 'w_coins' : what === 'unlock' ? 'w_unlock' : null;
    if (!id) return;
    for (const m of d.weekly.list) if (m.id === id && !m.done) { m.prog = Math.min(m.target, m.prog + n); if (m.prog >= m.target) m.done = true; }
  };

  // Commit a finished run; returns { done: [entries completed by this run], shown: [entries to display] }
  M.runEnd = function (run) {
    M.refresh();
    const d = D();
    run.recordBeaten = run._prevBest > 0 && run.score > run._prevBest;
    const done = [], shown = [];
    let tasks = 0;
    for (const e of allActive()) {
      const m = e.m;
      if (m.done) { if (!m.claimed && e.group !== 'challenge') { e.old = true; shown.push(e); } continue; }
      if (!e.def || !e.def.v) { shown.push(e); continue; }
      const before = m.prog;
      m.prog = M.progressWith(e, run, true);
      if (m.prog > before) e.now = true;
      if (m.prog >= m.target) {
        m.done = true; done.push(e);
        if (e.group === 'general') d.stats.missionsDone++;
        if (e.group === 'daily' || e.group === 'challenge') tasks++;
      }
      if (m.prog !== before || m.done) shown.push(e);
    }
    // challenge complete = all three goals
    const ch = d.daily.challenge;
    if (ch && !ch.counted && ch.goals.every((g) => g.done)) { ch.counted = true; d.stats.dailyDone++; }
    if (tasks) M.event('task', tasks);
    // coins earned this run count for the weekly "earn coins" goal
    if (KC.P && KC.P.calcRewards) M.event('coins', KC.P.calcRewards(run).coins);
    // this run's progress first (completed ones on top), reminders of unclaimed rewards last
    const rank = (e) => (e.now && e.m.done ? 0 : e.now ? 1 : e.old ? 3 : 2);
    shown.sort((a, b) => rank(a) - rank(b));
    return { done: done, shown: shown };
  };

  // ---- Claiming ------------------------------------------------------------------------------
  M.claimable = function () {
    const d = D();
    let n = 0;
    for (const m of d.missions.slots) if (m.done && !m.claimed) n++;
    for (const m of d.daily.list) if (m.done && !m.claimed) n++;
    for (const m of d.weekly.list) if (m.done && !m.claimed) n++;
    if (M.challengeDone() && !d.daily.challenge.claimed) n++;
    if (M.weeklyAllDone() && !d.weekly.bonus) n++;
    return n;
  };
  M.challengeDone = function () { const ch = D().daily.challenge; return !!ch && ch.goals.every((g) => g.done); };
  M.weeklyAllDone = function () { const w = D().weekly.list; return w.length > 0 && w.every((m) => m.done); };
  // group: 'general' | 'daily' | 'weekly' ; returns the coins given (0 = nothing to claim)
  M.claim = function (group, index) {
    const d = D();
    const list = group === 'general' ? d.missions.slots : group === 'daily' ? d.daily.list : d.weekly.list;
    const m = list[index];
    if (!m || !m.done || m.claimed) return 0;
    m.claimed = true;
    const c = KC.P.addCoins(m.reward);
    if (group === 'general') list[index] = newGeneral(list.map((s) => s.id));
    Save.write();
    return c;
  };
  M.claimChallenge = function () {
    const d = D(), ch = d.daily.challenge;
    if (!ch || ch.claimed || !M.challengeDone()) return null;
    ch.claimed = true;
    const c = KC.P.addCoins(CH_REWARD.coins), x = KC.P.addXP(CH_REWARD.xp);
    const out = [];
    KC.P.checkUnlocks();
    Save.write();
    return { coins: c, xp: x, unlocks: out };
  };
  // finishing all three weekly goals: 2 random shards; the first time ever also the LUCKY GOLD fur
  M.claimWeeklyBonus = function () {
    const d = D();
    if (d.weekly.bonus || !M.weeklyAllDone()) return null;
    d.weekly.bonus = true;
    d.stats.weeklyDone++;
    const sh = KC.P.SHARDS;
    const got = [];
    for (let i = 0; i < 2; i++) { const s = sh[Math.floor(Math.random() * sh.length)]; d.shards[s.id] = (d.shards[s.id] || 0) + 1; got.push(s.id); }
    let item = null;
    if (!d.owned.lucky) { KC.P.grant('lucky'); item = 'lucky'; }
    Save.write();
    return { shards: got, item: item };
  };
  M.timeLeft = function () {
    const now = Save.now();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const h = Math.max(0, Math.floor((end - now) / 3600000)), mi = Math.max(0, Math.floor(((end - now) % 3600000) / 60000));
    return h + 'H ' + String(mi).padStart(2, '0') + 'M';
  };
})();
