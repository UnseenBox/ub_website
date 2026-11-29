// Katana Cat - persistent save data. ONE versioned JSON blob in localStorage ('kc_save').
// Safe defaults, validation of every loaded value, migration from the older loose keys (kc_best_*, kc_peak),
// graceful handling of missing / corrupted data. Progress is LOCAL to this browser (no cloud sync).
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const KEY = 'kc_save';
  const VERSION = 1;

  // localStorage may be missing (node tests) or throw (private mode, blocked storage): fall back to memory.
  const mem = {};
  function store() {
    try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) { /* blocked */ }
    return { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  }
  function getItem(k) { try { return store().getItem(k); } catch (e) { return null; } }
  function setItem(k, v) { try { store().setItem(k, v); return true; } catch (e) { return false; } }

  const STAT_KEYS = ['runs', 'runsClassic', 'runsRunner', 'cuts', 'enemies', 'perfects', 'specials', 'executions', 'golden',
    'bombs', 'time', 'bestCombo', 'bestFlow', 'peak', 'distance', 'islands', 'shardsFound', 'coinsEarned', 'xpEarned',
    'records', 'dailyDone', 'weeklyDone', 'missionsDone', 'unlocks', 'totalScore'];

  function defaults() {
    const stats = {};
    for (const k of STAT_KEYS) stats[k] = 0;
    return {
      v: VERSION,
      xp: 0,
      coins: 0,
      stats: stats,
      best: { classic: 0, runner: 0 },        // personal best score per mode
      bestStreak: { classic: 0, runner: 0 },
      owned: {},                               // itemId -> 1
      seen: {},                                // itemId -> 1 (the "NEW" badge was looked at)
      equip: {},                               // category -> itemId (filled with catalog defaults by Progress)
      shards: {},                              // shardId -> count
      missions: { slots: [], seq: 0 },
      daily: { day: '', challenge: null, list: [] },
      weekly: { week: '', list: [], bonus: false },
      milestones: {},                          // milestoneId -> 1
      rankSeen: 0,                             // highest rank whose promotion was already celebrated
      settings: { volume: 0.7, shake: 1, music: 1 },
      created: Date.now(),
    };
  }

  const num = (v, d) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : d);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const flags = (v) => { const o = {}; for (const k in obj(v)) if (v[k]) o[k] = 1; return o; };

  // Copy every known field from a loaded blob onto fresh defaults, coercing types. Unknown fields are dropped.
  function validate(raw) {
    const d = defaults();
    const r = obj(raw);
    d.xp = Math.floor(num(r.xp, 0));
    d.coins = Math.floor(num(r.coins, 0));
    const rs = obj(r.stats);
    for (const k of STAT_KEYS) d.stats[k] = num(rs[k], 0);
    for (const m of ['classic', 'runner']) {
      d.best[m] = Math.floor(num(obj(r.best)[m], 0));
      d.bestStreak[m] = Math.floor(num(obj(r.bestStreak)[m], 0));
    }
    d.owned = flags(r.owned);
    d.seen = flags(r.seen);
    d.milestones = flags(r.milestones);
    for (const k in obj(r.equip)) if (typeof r.equip[k] === 'string') d.equip[k] = r.equip[k];
    for (const k in obj(r.shards)) d.shards[k] = Math.floor(num(r.shards[k], 0));
    const rm = obj(r.missions);
    d.missions.seq = Math.floor(num(rm.seq, 0));
    d.missions.slots = Array.isArray(rm.slots) ? rm.slots.filter((s) => s && typeof s.id === 'string').map(cleanMission) : [];
    const rd = obj(r.daily);
    d.daily.day = typeof rd.day === 'string' ? rd.day : '';
    d.daily.challenge = rd.challenge && Array.isArray(rd.challenge.goals) ? {
      goals: rd.challenge.goals.filter((g) => g && typeof g.id === 'string').map(cleanMission),
      claimed: !!rd.challenge.claimed, name: typeof rd.challenge.name === 'string' ? rd.challenge.name : 'DAILY CHALLENGE',
    } : null;
    d.daily.list = Array.isArray(rd.list) ? rd.list.filter((s) => s && typeof s.id === 'string').map(cleanMission) : [];
    const rw = obj(r.weekly);
    d.weekly.week = typeof rw.week === 'string' ? rw.week : '';
    d.weekly.list = Array.isArray(rw.list) ? rw.list.filter((s) => s && typeof s.id === 'string').map(cleanMission) : [];
    d.weekly.bonus = !!rw.bonus;
    d.rankSeen = Math.floor(num(r.rankSeen, 0));
    const st = obj(r.settings);
    d.settings.volume = KC.clamp(num(st.volume, 0.7), 0, 1);
    d.settings.shake = st.shake === 0 ? 0 : 1;
    d.settings.music = st.music === 0 ? 0 : 1;
    d.created = num(r.created, Date.now());
    return d;
  }
  function cleanMission(m) {
    return {
      id: m.id, target: Math.max(1, Math.floor(num(m.target, 1))), base: num(m.base, 0), prog: num(m.prog, 0),
      reward: Math.floor(num(m.reward, 0)), done: !!m.done, claimed: !!m.claimed, n: Math.floor(num(m.n, 0)),
    };
  }

  // Older versions kept only the best scores and the runner peak in loose keys: carry them over once.
  function migrateLegacy(d) {
    try {
      for (const m of ['classic', 'runner']) {
        const raw = getItem('kc_best_' + m) || (m === 'classic' ? getItem('kc_best') : null);
        const b = raw ? JSON.parse(raw) : null;
        if (b && typeof b === 'object') {
          d.best[m] = Math.max(d.best[m], Math.floor(num(b.s, 0)));
          d.bestStreak[m] = Math.max(d.bestStreak[m], Math.floor(num(b.k, 0)));
        }
      }
      const pk = +getItem('kc_peak');
      if (isFinite(pk) && pk > 0) d.stats.peak = Math.max(d.stats.peak, pk);
    } catch (e) { /* a broken legacy key is simply ignored */ }
    return d;
  }

  const Save = KC.Save = {
    KEY: KEY, VERSION: VERSION, data: null, status: 'new', defaults: defaults, validate: validate,
    load: function () {
      const raw = getItem(KEY);
      if (raw === null) { Save.data = migrateLegacy(defaults()); Save.status = 'new'; Save.write(); return Save.data; }
      let parsed = null;
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
      if (!parsed || typeof parsed !== 'object') {
        // corrupted: keep the broken text for inspection, start clean (legacy bests still carried over)
        setItem(KEY + '_bad', raw);
        Save.data = migrateLegacy(defaults()); Save.status = 'corrupt'; Save.write(); return Save.data;
      }
      // future versions add their migrations here (parsed.v < VERSION)
      Save.data = validate(parsed);
      Save.status = 'ok';
      return Save.data;
    },
    write: function () {
      if (!Save.data) return false;
      Save.data.v = VERSION;
      return setItem(KEY, JSON.stringify(Save.data));
    },
    reset: function () { Save.data = defaults(); Save.write(); return Save.data; },
    // ---- calendar keys (local time). Save.now can be replaced by tests.
    now: function () { return new Date(); },
    dayKey: function (d) {
      d = d || Save.now();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    },
    // ISO-8601 week ('2026-W48'): weeks start on Monday
    weekKey: function (d) {
      d = d || Save.now();
      const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      const dow = t.getUTCDay() || 7;
      t.setUTCDate(t.getUTCDate() + 4 - dow);
      const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
      const wk = Math.ceil(((t - y0) / 86400000 + 1) / 7);
      return t.getUTCFullYear() + '-W' + String(wk).padStart(2, '0');
    },
    _mem: mem,
  };
})();
