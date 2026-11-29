// Katana Cat - menus drawn into the pixel framebuffer: HOME (the dojo), COLLECTION, RANKS, MISSIONS, SHOP, DOJO,
// SETTINGS and the RESULTS screen after a run. Immediate-mode buttons: every frame the screen registers its buttons,
// input acts on the last frame's list. Mouse / touch (click), keyboard (arrows = spatial focus, Enter = press,
// Esc = back). On HOME, LEFT / RIGHT still start Classic / Runner at once (fast access to play).
(function () {
  'use strict';
  const KC = (typeof window !== 'undefined' ? window : globalThis).KC;
  const W = KC.W, H = KC.H;
  const hx = {};
  const C = (s) => hx[s] || (hx[s] = KC.hex(s));
  const SH = '#140c20';
  const sfx = (name, ...a) => { const A = KC.Audio; if (A && A[name]) { try { A[name](...a); } catch (e) { /* ignore */ } } };
  const G = () => KC.Game;
  const P = () => KC.P;

  const M = KC.Menu = {
    screen: 'home', t: 0, focus: null, buttons: [], prevButtons: [], s: {}, toasts: [], lastMode: 'classic',
    msg: null, confirmReset: 0,
  };
  let lastReal = 0;

  // ---- drawing helpers -------------------------------------------------------------------------------------------
  function shadeRect(fb, x, y, w, h, c, a) {
    const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0), x1 = Math.min(W, (x + w) | 0), y1 = Math.min(H, (y + h) | 0);
    const px = fb.px;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) px[yy * W + xx] = KC.mix(px[yy * W + xx], c, a);
  }
  function frame(fb, x, y, w, h, c) {
    KC.rect(fb, x, y, w, 1, c); KC.rect(fb, x, y + h - 1, w, 1, c);
    KC.rect(fb, x, y, 1, h, c); KC.rect(fb, x + w - 1, y, 1, h, c);
  }
  function panel(fb, x, y, w, h, border) {
    shadeRect(fb, x, y, w, h, C('#120a22'), 0.84);
    frame(fb, x, y, w, h, C(border || '#4a3a6a'));
  }
  function text(fb, s, x, y, c, sc, al) { KC.text(fb, String(s), x, y, typeof c === 'number' ? c : C(c || '#e8e0ff'), sc || 1, al || 'left', C(SH)); }
  function bar(fb, x, y, w, h, frac, c, bg) {
    KC.rect(fb, x - 1, y - 1, w + 2, h + 2, C(SH));
    KC.rect(fb, x, y, w, h, C(bg || '#2a2040'));
    KC.rect(fb, x, y, Math.round(w * KC.clamp(frac, 0, 1)), h, typeof c === 'number' ? c : C(c || '#9ff0ff'));
  }
  function coinIcon(fb, x, y) {
    const g = C('#ffd84a'), d = C('#c88a10'), l = C('#fff4b0');
    KC.rect(fb, x + 1, y, 3, 5, g); KC.rect(fb, x, y + 1, 5, 3, g);
    KC.pset(fb, x + 2, y + 1, d); KC.pset(fb, x + 2, y + 2, d); KC.pset(fb, x + 2, y + 3, d); KC.pset(fb, x + 1, y + 1, l);
  }
  function shardIcon(fb, x, y, col) {
    const c = C(col), d = KC.shade(c, 0.55);
    KC.pset(fb, x + 2, y, 0xffffffff); KC.rect(fb, x + 1, y + 1, 3, 3, c); KC.pset(fb, x + 2, y + 4, d); KC.pset(fb, x + 3, y + 3, d);
  }
  function lockIcon(fb, x, y) {
    const c = C('#8f86b0');
    KC.rect(fb, x + 1, y, 3, 1, c); KC.pset(fb, x + 1, y + 1, c); KC.pset(fb, x + 3, y + 1, c); KC.rect(fb, x, y + 2, 5, 3, c);
  }
  function check(fb, x, y, c) {
    c = C(c || '#7dffb0');
    KC.pset(fb, x, y + 2, c); KC.pset(fb, x + 1, y + 3, c); KC.pset(fb, x + 2, y + 2, c); KC.pset(fb, x + 3, y + 1, c); KC.pset(fb, x + 4, y, c);
  }
  function coins(fb, x, y, n, al) {
    const s = P().fmtNum(n);
    const w = KC.textWidth(s, 1) + 7;
    const x0 = al === 'right' ? x - w : x;
    coinIcon(fb, x0, y);
    text(fb, s, x0 + 7, y, '#ffe9a0');
  }
  function wrap(s, n) {
    const out = []; let line = '';
    for (const w of String(s).split(' ')) { if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); }
    if (line) out.push(line);
    return out;
  }

  // ---- buttons ---------------------------------------------------------------------------------------------------
  // opts: { color, sub, scale, disabled, badge, sel (selected look), fx (press handler), silent }
  function button(fb, id, x, y, w, h, label, opts) {
    opts = opts || {};
    M.buttons.push({ id: id, x: x, y: y, w: w, h: h, fx: opts.fx, disabled: opts.disabled });
    const foc = M.focus === id;
    const press = M._pressId === id && M._pressT > 0;
    const base = opts.color ? C(opts.color) : C('#2a1f45');
    shadeRect(fb, x, y, w, h, foc ? KC.shade(base, 1.6) : (opts.sel ? KC.shade(base, 1.3) : base), opts.disabled ? 0.6 : 0.92);
    frame(fb, x, y, w, h, foc ? (((M.t * 4) | 0) % 2 ? 0xffffffff : C('#ffd84a')) : opts.sel ? C('#c8b070') : C('#5a4a8a'));
    if (foc) { KC.rect(fb, x + 1, y + h, w - 1, 1, C('#ffd84a')); }
    const sc = opts.scale || 1;
    const lc = opts.disabled ? '#7a7090' : (opts.labelColor || '#ffffff');
    const ty = opts.sub ? y + Math.round((h - 5 * sc - 8) / 2) : y + Math.round((h - 5 * sc) / 2) + (press ? 1 : 0);
    text(fb, label, x + w / 2, ty, lc, sc, 'center');
    if (opts.sub) text(fb, opts.sub, x + w / 2, ty + 5 * sc + 3, opts.subColor || '#a89ec8', 1, 'center');
    if (opts.badge) {
      const bw = KC.textWidth(String(opts.badge), 1) + 4;
      KC.rect(fb, x + w - bw + 2, y - 3, bw, 7, C('#e0303a'));
      text(fb, opts.badge, x + w - bw + 4, y - 2, '#ffffff');
    }
  }
  function findBtn(id) { return M.prevButtons.find((b) => b.id === id); }
  function activate(b) {
    if (!b || b.disabled) { if (b) sfx('miss'); return; }
    M._pressId = b.id; M._pressT = 0.12;
    sfx('uiSelect');
    if (b.fx) b.fx();
  }
  // move focus to the nearest button in a direction
  function nav(dx, dy) {
    const list = M.prevButtons;
    if (!list.length) return;
    const cur = findBtn(M.focus);
    if (!cur) { M.focus = list[0].id; sfx('uiMove'); return; }
    const cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2;
    let best = null, bs = 1e9;
    for (const b of list) {
      if (b === cur) continue;
      const bx = b.x + b.w / 2, by = b.y + b.h / 2;
      const along = (bx - cx) * dx + (by - cy) * dy;
      if (along <= 2) continue;
      const side = Math.abs((bx - cx) * dy) + Math.abs((by - cy) * dx);
      const sc = along + side * 2.2;
      if (sc < bs) { bs = sc; best = b; }
    }
    if (best) { M.focus = best.id; sfx('uiMove'); }
  }

  // ---- screens -----------------------------------------------------------------------------------------------------
  M.open = function (name, sub) {
    M.screen = name; M.t = 0; M.focus = null; M.msg = null;
    M.s[name] = Object.assign(M.s[name] || {}, sub || {});
    if (name === 'results') { M.focus = 'r_again'; M._ticks = 0; M._rankSnd = false; M._ulSnd = false; if (G().results && G().results.newRecord) sfx('newRecord'); }
    M.prevButtons = []; M.confirmReset = 0;
    if (P() && KC.Missions && name === 'home') { KC.Missions.refresh(); }
  };
  M.active = function () { const g = G(); return g && (g.state === 'title' || g.state === 'over'); };
  M.toast = function (s, sub, col) { M.toasts.push({ s: s, sub: sub || '', c: col || '#7dffb0', t: 2.6 }); };
  function startMode(mode) {
    M.lastMode = mode;
    G().start(mode);
  }
  function back() { sfx('uiSelect'); M.open('home'); }
  function header(fb, title) {
    shadeRect(fb, 0, 0, W, H, C('#0a0614'), 0.55);
    button(fb, 'back', 4, 4, 34, 11, '< BACK', { fx: back });
    text(fb, title, W / 2, 6, '#ffe9c8', 1, 'center');
    coins(fb, W - 6, 7, KC.Save.data.coins, 'right');
  }
  function tabs(fb, key, list, y) {
    const st = M.s[M.screen];
    if (st[key] === undefined) st[key] = 0;
    let x = 44;
    list.forEach((name, i) => {
      const w = KC.textWidth(name, 1) + 12;
      const badge = typeof name === 'object' ? null : null;
      button(fb, 'tab_' + i, x, y, w, 11, name, { sel: st[key] === i, color: st[key] === i ? '#4a3a7a' : '#2a1f45', fx: () => { st[key] = i; st.sel = 0; }, badge: badge });
      x += w + 3;
    });
    return st[key];
  }

  // HOME: the cat in its dojo, PLAY buttons on both sides, menu bar on the ground
  function drawHome(fb) {
    const d = KC.Save.data, p = P();
    const rp = p.rankProgress(), rk = p.RANKS[rp.r];
    // logo
    text(fb, 'KATANA CAT', W / 2 + 1, 9, '#5a1f3a', 3, 'center');
    text(fb, 'KATANA CAT', W / 2, 8, '#ffe9c8', 3, 'center');
    // rank + XP bar
    text(fb, rk.name, W / 2, 28, rk.color, 1, 'center');
    if (rp.need) {
      bar(fb, W / 2 - 50, 36, 100, 3, rp.frac, rk.color);
      text(fb, 'XP ' + p.fmtNum(rp.cur) + ' / ' + p.fmtNum(rp.need) + ' TO ' + p.RANKS[rp.r + 1].name, W / 2, 42, '#a89ec8', 1, 'center');
    } else text(fb, 'XP ' + p.fmtNum(d.xp) + '  - THE HIGHEST RANK', W / 2, 36, '#a89ec8', 1, 'center');
    coins(fb, W - 6, 5, d.coins, 'right');
    // daily challenge teaser
    const ch = d.daily.challenge;
    if (ch) {
      const n = ch.goals.filter((g) => g.done).length;
      const lbl = ch.claimed ? 'TODAY\'S CHALLENGE COMPLETE!' : 'TODAY: ' + ch.name + '  ' + n + '/3';
      button(fb, 'h_daily', W / 2 - 66, 50, 132, 11, lbl, { color: n === 3 && !ch.claimed ? '#2a5a3a' : '#2a1f45', labelColor: ch.claimed ? '#7dffb0' : '#ffe9a0', fx: () => M.open('missions', { tab: 1 }) });
    }
    // play buttons
    const bestC = d.best.classic, bestR = d.best.runner;
    button(fb, 'play_c', 10, 78, 100, 34, '< CLASSIC', { scale: 2, sub: bestC ? 'BEST ' + p.fmtNum(bestC) : 'STAND AND SLASH', color: '#3a2050', fx: () => startMode('classic') });
    button(fb, 'play_r', W - 110, 78, 100, 34, 'RUNNER >', { scale: 2, sub: bestR ? 'BEST ' + p.fmtNum(bestR) : 'DASH ENEMY TO ENEMY', color: '#203a50', fx: () => startMode('runner') });
    const blink = ((M.t * 2) | 0) % 2;
    if (!M.focus) text(fb, 'PRESS LEFT OR RIGHT TO PLAY', W / 2, 66, blink ? '#ffffff' : '#cfc4ff', 1, 'center');
    // menu bar
    const items = [
      ['m_col', 'COLLECTION', () => M.open('collection'), p.newCount() || null],
      ['m_rank', 'RANKS', () => M.open('ranks'), null],
      ['m_mis', 'MISSIONS', () => M.open('missions'), KC.Missions ? (KC.Missions.claimable() || null) : null],
      ['m_shop', 'SHOP', () => M.open('shop'), null],
      ['m_dojo', 'DOJO', () => M.open('dojo'), p.newCount('dojo') || null],
      ['m_set', 'SETTINGS', () => M.open('settings'), null],
    ];
    const bw = 50, gap = 3, x0 = Math.round((W - (bw * 6 + gap * 5)) / 2);
    items.forEach(([id, lbl, fx, badge], i) => button(fb, id, x0 + i * (bw + gap), 160, bw, 15, lbl, { fx: fx, badge: badge }));
  }

  // COLLECTION: categories | items | preview
  function lookWith(it) {
    const L = KC.Looks.current();
    const lk = { outfit: L.outfit, fur: L.fur, eyes: L.eyes, head: L.head };
    let katana = KC.Save.data.equip.katana, trail = KC.Save.data.equip.trail;
    if (it) {
      if (it.cat === 'outfit') lk.outfit = it.id;
      if (it.cat === 'fur') lk.fur = it.id;
      if (it.cat === 'eyes') lk.eyes = it.id;
      if (it.cat === 'head') lk.head = it.id;
      if (it.cat === 'katana' || it.cat === 'legend') katana = it.id;
      if (it.cat === 'trail') trail = it.id;
    }
    return { lk: lk, katana: katana, trail: trail };
  }
  function drawPreviewArc(fb, cx, cy, trail, flow) {
    const [c1, c2] = KC.Looks.trailColors(flow, trail);
    const wk = KC.Looks.trailWidth(flow, trail);
    const R1 = 30, th = 13 * wk;
    for (let a = -1.25; a <= 1.0; a += 0.012) {
      const prof = Math.sin(Math.PI * (a + 1.25) / 2.25);
      const t2 = th * prof;
      for (let r = R1 - t2; r <= R1; r += 0.7) {
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        const dep = (R1 - r) / Math.max(1, t2);
        if (KC.dither(x | 0, y | 0) < dep * 1.1 - 0.45) continue;
        KC.pset(fb, x, y, r > R1 - 1.5 ? 0xffffffff : dep < 0.32 ? c1 : c2);
      }
    }
  }
  function itemAction(it, st) {
    const p = P();
    if (st.owned) return st.equipped ? { label: 'EQUIPPED', disabled: true } : { label: 'EQUIP', fx: () => { p.equip(it.id); sfx('unlock'); } };
    if (st.kind === 'shop') {
      return { label: 'BUY', price: it.price, disabled: !st.gateOk, fx: () => { const r = p.buy(it.id); if (r) M.msg = { s: r, t: 2 }; else { p.equip(it.id); M.msg = { s: it.name + ' IS YOURS!', t: 2, c: '#7dffb0' }; } } };
    }
    if (st.kind === 'forge') {
      return { label: 'FORGE', disabled: !st.gateOk || st.prog < st.need, fx: () => { const r = p.forge(it.id); M.msg = r ? { s: r, t: 2 } : { s: it.name + ' FORGED!', t: 2.5, c: '#7dffb0' }; } };
    }
    return { label: 'LOCKED', disabled: true };
  }
  function drawItemDetail(fb, it, x, y, w) {
    const p = P(), st = p.itemState(it);
    panel(fb, x, y, w, 150);
    const pv = lookWith(it);
    // preview: dojo thumbnail, else the cat wearing / holding the item
    if (it.cat === 'dojo') {
      if (KC.Dojos) KC.Dojos.drawThumb(fb, it.id, x + Math.round((w - 80) / 2), y + 8, 80, 45);
    } else {
      const cx = x + w / 2, feet = y + 64;
      KC.rect(fb, x + 8, feet, w - 16, 1, C('#4a3a6a'));
      if (it.cat === 'trail' || it.cat === 'effect') drawPreviewArc(fb, cx + 6, feet - 22, pv.trail, Math.floor(M.t * 0.7) % 4);
      KC.Looks.drawPreview(fb, cx, feet, { look: pv.lk, katana: pv.katana, scale: 2, frame: it.cat === 'trail' || it.cat === 'effect' ? 3 : ((M.t * 2.2) | 0) % 2 });
      if (it.cat === 'trail') text(fb, 'FLOW ' + 'CBAS'[Math.floor(M.t * 0.7) % 4], x + w - 6, y + 6, '#a89ec8', 1, 'right');
    }
    let ty = y + 70;
    text(fb, it.name, x + w / 2, ty, st.owned ? '#ffe9c8' : '#cfc4ff', 1, 'center'); ty += 8;
    for (const l of wrap(it.desc || '', 28)) { text(fb, l, x + w / 2, ty, '#8f86b0', 1, 'center'); ty += 7; }
    ty += 2;
    if (st.owned) { text(fb, st.equipped ? 'EQUIPPED' : 'UNLOCKED', x + w / 2, ty, '#7dffb0', 1, 'center'); ty += 9; }
    else {
      if (st.lock) { lockIcon(fb, x + 6, ty); text(fb, st.lock, x + w / 2 + 3, ty, '#ff9a8a', 1, 'center'); ty += 9; }
      for (const l of wrap(st.line, 28)) { text(fb, l, x + w / 2, ty, '#e8e0ff', 1, 'center'); ty += 7; }
      if (st.kind === 'track' || st.kind === 'forge' || st.kind === 'shop') { bar(fb, x + 10, ty + 1, w - 20, 3, st.frac, st.gateOk ? '#9ff0ff' : '#5a5070'); ty += 7; }
      if (st.kind === 'track' && st.gateOk) { const left = st.need - st.prog; text(fb, P().fmtNum(left) + ' TO GO', x + w / 2, ty, '#a89ec8', 1, 'center'); ty += 7; }
    }
    const a = itemAction(it, st);
    const lbl = a.price ? 'BUY ' + p.fmtNum(a.price) : a.label;
    button(fb, 'act', x + 10, y + 136, w - 20, 12, lbl, { disabled: a.disabled, fx: a.fx, color: a.disabled ? '#2a1f45' : '#2a5a3a' });
    if (st.owned || st.kind !== 'default') p.markSeen(it.id);
  }
  function itemRow(fb, id, it, x, y, w, h, selected, fx) {
    const st = P().itemState(it);
    M.buttons.push({ id: id, x: x, y: y, w: w, h: h, fx: fx });
    const foc = M.focus === id;
    shadeRect(fb, x, y, w, h, foc ? C('#4a3a7a') : selected ? C('#3a2a60') : C('#1e1636'), 0.9);
    frame(fb, x, y, w, h, foc ? C('#ffd84a') : selected ? C('#c8b070') : C('#3a2e5a'));
    text(fb, it.name, x + 4, y + 3, st.owned ? '#ffffff' : '#a89ec8');
    if (st.equipped) check(fb, x + w - 9, y + 3);
    else if (P().isNew(it.id)) text(fb, 'NEW', x + w - 4, y + 3, '#ff6a7a', 1, 'right');
    else if (!st.owned && !st.gateOk) lockIcon(fb, x + w - 9, y + 3);
    if (!st.owned && (st.kind === 'track' || st.kind === 'forge' || st.kind === 'shop')) bar(fb, x + 4, y + 11, w - 8, 2, st.frac, st.gateOk ? '#9ff0ff' : '#5a5070');
    else if (st.owned) text(fb, st.equipped ? 'EQUIPPED' : 'OWNED', x + 4, y + 10, st.equipped ? '#7dffb0' : '#6a8a7a');
    else text(fb, st.kind === 'reward' ? 'SPECIAL REWARD' : st.line, x + 4, y + 10, '#6a6088');
  }
  function drawCollection(fb) {
    header(fb, 'COLLECTION');
    const p = P(), st = M.s.collection;
    if (st.cat === undefined) st.cat = 0;
    if (st.sel === undefined) st.sel = 0;
    p.CATS.forEach((c, i) => {
      const n = p.newCount(c.id);
      button(fb, 'cat_' + i, 4, 20 + i * 15, 62, 13, c.name, { sel: st.cat === i, color: st.cat === i ? '#4a3a7a' : '#2a1f45', badge: n || null, fx: () => { st.cat = i; st.sel = 0; } });
    });
    const cat = p.CATS[st.cat];
    const items = p.items(cat.id);
    text(fb, cat.hint, 70, 20, '#8f86b0');
    const rowH = Math.min(20, Math.floor(150 / items.length));
    items.forEach((it, i) => itemRow(fb, 'it_' + i, it, 70, 28 + i * (rowH + 1), 118, rowH, st.sel === i, () => { st.sel = i; }));
    drawItemDetail(fb, items[Math.min(st.sel, items.length - 1)], 192, 20, 124);
    if (cat.id === 'legend' && p.rank() < p.GM) text(fb, 'OPENS AT GRANDMASTER', 129, 172, '#ff9ae0', 1, 'center');
  }

  // RANKS: the journey / statistics / milestones
  function drawRanks(fb) {
    header(fb, 'RANKS');
    const p = P(), d = KC.Save.data;
    const tab = tabs(fb, 'tab', ['RANKS', 'STATS', 'MILESTONES'], 18);
    if (tab === 0) {
      const cur = p.rank();
      p.RANKS.forEach((r, i) => {
        const y = 32 + i * 24;
        const here = i === cur;
        panel(fb, 4, y, W - 8, 22, here ? r.color : '#3a2e5a');
        // the cat dressed for that rank
        const outfit = ['rags', 'gi', 'scarf', 'armor', 'shogun', 'kensei'][i], kat = ['stick', 'bokken', 'copper', 'steel', 'tachi', 'moon'][i];
        KC.Looks.drawPreview(fb, 20, y + 21, { look: { outfit: outfit, fur: d.equip.fur, eyes: d.equip.eyes, head: 'nohat' }, katana: kat, scale: 1 });
        text(fb, r.name, 40, y + 3, i <= cur ? r.color : '#6a6088');
        text(fb, i > cur ? 'AT ' + p.fmtNum(r.xp) + ' XP' : r.title, 40, y + 11, '#8f86b0');
        const opens = p.ITEMS.filter((it) => it.rank === i && !it.def && !it.reward && it.cat !== 'legend' && i > 0).map((it) => it.name);
        if (i === 5) opens.push('LEGENDARY KATANAS');
        const line = opens.length ? 'OPENS: ' + opens.join(', ') : 'THE JOURNEY BEGINS';
        const lines = wrap(line, 40);
        text(fb, lines[0] || '', 134, y + 3, i <= cur ? '#cfc4ff' : '#6a6088');
        if (lines[1]) text(fb, lines[1], 134, y + 11, i <= cur ? '#cfc4ff' : '#6a6088');
        if (here) {
          const rp = p.rankProgress();
          if (rp.need) { bar(fb, 40, y + 18, 90, 2, rp.frac, r.color); }
          text(fb, 'YOU', W - 10, y + 11, '#ffd84a', 1, 'right');
        } else if (i < cur) check(fb, W - 14, y + 4);
      });
    } else if (tab === 1) {
      const s = d.stats;
      panel(fb, 4, 32, W - 8, 140);
      const rows = [
        ['RANK', p.RANKS[p.rank()].name], ['DOJO XP', p.fmtNum(d.xp)],
        ['BEST SCORE CLASSIC', p.fmtNum(d.best.classic)], ['BEST SCORE RUNNER', p.fmtNum(d.best.runner)],
        ['BEST COMBO', p.fmtNum(s.bestCombo)], ['HIGHEST FLOW RANK', 'CBAS'[s.bestFlow] || 'C'],
        ['TOTAL CUTS', p.fmtNum(s.cuts)], ['ENEMIES DEFEATED', p.fmtNum(s.enemies)],
        ['PERFECT CUTS', p.fmtNum(s.perfects)], ['TIME SURVIVED', p.fmtTime(s.time)],
        ['RUNS', p.fmtNum(s.runs)], ['COINS EARNED', p.fmtNum(s.coinsEarned)],
        ['EXECUTIONS', p.fmtNum(s.executions)], ['GOLDEN TARGETS', p.fmtNum(s.golden)],
        ['BOMBS CUT', p.fmtNum(s.bombs)], ['HIGHEST CLIMB', (s.peak * 0.04).toFixed(1) + ' KM'],
        ['RUNNER DISTANCE', p.fmtNum(s.distance / 10) + ' M'], ['ITEMS UNLOCKED', p.fmtNum(Object.keys(d.owned).length)],
        ['DAILY CHALLENGES', p.fmtNum(s.dailyDone)], ['SHARDS FOUND', p.fmtNum(s.shardsFound)],
      ];
      rows.forEach(([k, v], i) => {
        const col = i % 2, row = (i / 2) | 0;
        const x = 12 + col * 154, y = 38 + row * 13;
        text(fb, k, x, y, '#8f86b0');
        text(fb, v, x + 146, y, '#ffffff', 1, 'right');
      });
    } else {
      panel(fb, 4, 32, W - 8, 140);
      p.MILESTONES.forEach((m, i) => {
        const col = i < 9 ? 0 : 1, row = i < 9 ? i : i - 9;
        const x = 8 + col * 156, y = 37 + row * 15;
        const done = !!d.milestones[m.id];
        if (done) check(fb, x, y + 1); else lockIcon(fb, x, y);
        text(fb, m.name, x + 8, y, done ? '#ffffff' : '#a89ec8');
        const rew = (m.coins ? m.coins + ' COINS' : '') + (m.item ? ' + ' + p.ITEM[m.item].name : '');
        if (!done) bar(fb, x + 8, y + 8, 50, 2, p.milestoneProgress(m), '#9ff0ff');
        text(fb, rew, x + 150, y + 7, done ? '#6a8a7a' : '#ffe9a0', 1, 'right');
      });
    }
  }

  // MISSIONS: active missions / daily (challenge + 2 daily missions) / weekly
  function missionCard(fb, id, e, x, y, w, group, index) {
    const Ms = KC.Missions, m = e.m;
    panel(fb, x, y, w, 24, m.done && !m.claimed ? '#7dffb0' : '#3a2e5a');
    text(fb, Ms.text(m), x + 5, y + 4, m.claimed ? '#6a8a7a' : '#ffffff');
    bar(fb, x + 5, y + 14, w - 150, 3, m.prog / m.target, m.done ? '#7dffb0' : '#9ff0ff');
    text(fb, P().fmtNum(Math.min(m.prog, m.target)) + ' / ' + P().fmtNum(m.target), x + w - 140, y + 13, '#a89ec8');
    if (m.claimed) { check(fb, x + w - 40, y + 9); text(fb, 'CLAIMED', x + w - 30, y + 9, '#6a8a7a'); }
    else if (m.done && group) button(fb, id, x + w - 70, y + 6, 64, 12, 'CLAIM ' + m.reward, { color: '#2a5a3a', fx: () => { const c = Ms.claim(group, index); if (c) { sfx('coin', 8); M.toast('+' + c + ' COINS', '', '#ffe9a0'); } } });
    else if (m.reward) { coinIcon(fb, x + w - 60, y + 9); text(fb, String(m.reward), x + w - 52, y + 9, '#ffe9a0'); }
  }
  function drawMissions(fb) {
    header(fb, 'MISSIONS');
    const Ms = KC.Missions, d = KC.Save.data;
    Ms.refresh();
    const tab = tabs(fb, 'tab', ['MISSIONS', 'DAILY', 'WEEKLY'], 18);
    if (tab === 0) {
      text(fb, 'FINISH A MISSION, CLAIM THE COINS, A NEW ONE TAKES ITS PLACE', W / 2, 34, '#8f86b0', 1, 'center');
      d.missions.slots.forEach((m, i) => missionCard(fb, 'mc_' + i, { m: m }, 8, 44 + i * 30, W - 16, 'general', i));
    } else if (tab === 1) {
      const ch = d.daily.challenge;
      const all = Ms.challengeDone();
      panel(fb, 8, 32, W - 16, 74, all && !ch.claimed ? '#7dffb0' : '#c8b070');
      text(fb, 'TODAY\'S CHALLENGE: ' + ch.name, 14, 37, '#ffd84a');
      text(fb, 'NEW GOALS IN ' + Ms.timeLeft(), W - 14, 37, '#8f86b0', 1, 'right');
      ch.goals.forEach((g, i) => {
        const y = 48 + i * 12;
        if (g.done) check(fb, 14, y); else KC.rect(fb, 14, y, 5, 5, C('#3a2e5a'));
        text(fb, Ms.text(g), 22, y, g.done ? '#7dffb0' : '#ffffff');
        bar(fb, 200, y + 1, 50, 3, g.prog / g.target, g.done ? '#7dffb0' : '#9ff0ff');
        text(fb, Math.min(g.prog, g.target) + '/' + g.target, W - 14, y, '#a89ec8', 1, 'right');
      });
      const R = Ms.CH_REWARD;
      if (ch.claimed) { check(fb, 14, 89); text(fb, 'CHALLENGE COMPLETE! COME BACK TOMORROW FOR A NEW ONE', 22, 89, '#7dffb0'); }
      else if (all) button(fb, 'ch_claim', W / 2 - 60, 86, 120, 14, 'CLAIM ' + R.coins + ' COINS + ' + R.xp + ' XP', { color: '#2a5a3a', fx: () => { const r = Ms.claimChallenge(); if (r) { sfx('unlock'); M.toast('CHALLENGE COMPLETE!', '+' + r.coins + ' COINS  +' + r.xp + ' XP', '#ffd84a'); } } });
      else { text(fb, 'REWARD:', 14, 90, '#8f86b0'); coinIcon(fb, 46, 90); text(fb, R.coins + '  +  ' + R.xp + ' DOJO XP', 54, 90, '#ffe9a0'); }
      text(fb, 'DAILY MISSIONS', 10, 112, '#cfc4ff');
      d.daily.list.forEach((m, i) => missionCard(fb, 'dm_' + i, { m: m }, 8, 120 + i * 27, W - 16, 'daily', i));
    } else {
      text(fb, 'WEEKLY GOALS (NEW EVERY MONDAY)', W / 2, 34, '#8f86b0', 1, 'center');
      d.weekly.list.forEach((m, i) => missionCard(fb, 'wk_' + i, { m: m }, 8, 44 + i * 28, W - 16, 'weekly', i));
      const all = Ms.weeklyAllDone();
      panel(fb, 8, 132, W - 16, 30, all && !d.weekly.bonus ? '#7dffb0' : '#c8b070');
      text(fb, 'FINISH ALL THREE: 2 RANDOM SHARDS' + (d.owned.lucky ? '' : ' + LUCKY GOLD FUR'), 14, 137, '#ffd84a');
      if (d.weekly.bonus) { check(fb, 14, 148); text(fb, 'BONUS CLAIMED THIS WEEK', 22, 148, '#7dffb0'); }
      else if (all) button(fb, 'wk_bonus', 14, 146, 100, 12, 'CLAIM BONUS', { color: '#2a5a3a', fx: () => { const r = Ms.claimWeeklyBonus(); if (r) { sfx('unlock'); M.toast('WEEKLY BONUS!', r.shards.map((s) => P().SHARD[s].name).join(' + ') + (r.item ? ' + LUCKY GOLD FUR' : ''), '#ffd84a'); } } });
      else text(fb, d.weekly.list.filter((m) => m.done).length + ' / 3 DONE', 14, 148, '#a89ec8');
    }
  }

  // SHOP: style items for coins / shards
  function drawShop(fb) {
    header(fb, 'SHOP');
    const p = P(), d = KC.Save.data, st = M.s.shop;
    const tab = tabs(fb, 'tab', ['STYLE', 'SHARDS'], 18);
    if (st.sel === undefined) st.sel = 0;
    if (tab === 0) {
      const items = p.ITEMS.filter((it) => it.price);
      items.forEach((it, i) => {
        const col = i % 2, row = (i / 2) | 0;
        itemRow(fb, 'sh_' + i, it, 6 + col * 92, 34 + row * 24, 90, 22, st.sel === i, () => { st.sel = i; });
        const s2 = p.itemState(it);
        if (!s2.owned) { coinIcon(fb, 6 + col * 92 + 4, 34 + row * 24 + 15); text(fb, p.fmtNum(it.price), 6 + col * 92 + 11, 34 + row * 24 + 15, d.coins >= it.price && s2.gateOk ? '#ffe9a0' : '#8a7a60'); }
      });
      drawItemDetail(fb, items[Math.min(st.sel, items.length - 1)], 192, 20, 124);
    } else {
      const open = p.shardShopOpen();
      panel(fb, 6, 32, W - 12, 140);
      text(fb, open ? 'SHARDS FORGE THE LEGENDARY KATANAS' : 'SHARD SHOP OPENS AT GRANDMASTER - FIND SHARDS IN RUNNER MODE', W / 2, 37, open ? '#ffd84a' : '#ff9ae0', 1, 'center');
      p.SHARDS.forEach((s, i) => {
        const y = 48 + i * 17;
        shardIcon(fb, 12, y + 1, s.color);
        text(fb, s.name, 22, y + 1, s.color);
        text(fb, 'YOU HAVE ' + (d.shards[s.id] || 0), 22, y + 8, '#a89ec8');
        text(fb, s.where, 100, y + 4, '#6a6088');
        button(fb, 'bs_' + i, W - 66, y, 56, 13, 'BUY ' + s.price, { disabled: !open, color: '#2a5a3a', fx: () => { const r = p.buyShard(s.id); M.msg = r ? { s: r, t: 2 } : { s: '+1 ' + s.name, t: 1.5, c: '#7dffb0' }; } });
      });
    }
  }

  // DOJO: pick the backdrop of the home screen and classic mode
  function drawDojo(fb) {
    header(fb, 'DOJO');
    const p = P(), d = KC.Save.data;
    const dojos = p.items('dojo');
    text(fb, 'YOUR DOJO IS THE HOME SCREEN AND THE CLASSIC ARENA', W / 2, 20, '#8f86b0', 1, 'center');
    dojos.forEach((it, i) => {
      const col = i % 3, row = (i / 3) | 0;
      const x = 12 + col * 102, y = 30 + row * 72;
      const st = p.itemState(it);
      M.buttons.push({ id: 'dj_' + i, x: x, y: y, w: 92, h: 66, fx: () => { if (st.owned) { p.equip(it.id); } else M.msg = { s: st.lock || st.line, t: 2 }; } });
      const foc = M.focus === 'dj_' + i;
      panel(fb, x, y, 92, 66, foc ? '#ffd84a' : st.equipped ? '#7dffb0' : '#3a2e5a');
      if (KC.Dojos) KC.Dojos.drawThumb(fb, it.id, x + 6, y + 4, 80, 45);
      if (!st.owned) { shadeRect(fb, x + 6, y + 4, 80, 45, C('#0a0614'), 0.6); lockIcon(fb, x + 43, y + 22); }
      text(fb, it.name, x + 46, y + 51, st.owned ? '#ffffff' : '#8f86b0', 1, 'center');
      text(fb, st.equipped ? 'IN USE' : st.owned ? 'PICK' : (st.lock || it.reward || st.line), x + 46, y + 58, st.equipped ? '#7dffb0' : st.owned ? '#cfc4ff' : '#ff9a8a', 1, 'center');
      if (p.isNew(it.id)) text(fb, 'NEW', x + 88, y + 2, '#ff6a7a', 1, 'right');
      if (st.owned) p.markSeen(it.id);
    });
  }

  // SETTINGS
  function drawSettings(fb) {
    header(fb, 'SETTINGS');
    const st = KC.Save.data.settings, p = P();
    panel(fb, 40, 26, W - 80, 128);
    text(fb, 'VOLUME', 52, 36, '#cfc4ff');
    button(fb, 'vol_m', 140, 33, 14, 11, '-', { fx: () => { st.volume = Math.max(0, Math.round((st.volume - 0.1) * 10) / 10); p.applySettings(); KC.Save.write(); } });
    bar(fb, 160, 36, 70, 4, st.volume, '#9ff0ff');
    button(fb, 'vol_p', 236, 33, 14, 11, '+', { fx: () => { st.volume = Math.min(1, Math.round((st.volume + 0.1) * 10) / 10); p.applySettings(); KC.Save.write(); } });
    text(fb, Math.round(st.volume * 100) + '%', 268, 36, '#ffffff', 1, 'right');
    text(fb, 'SCREEN SHAKE', 52, 54, '#cfc4ff');
    button(fb, 'shake', 140, 51, 60, 11, st.shake ? 'ON' : 'OFF', { fx: () => { st.shake = st.shake ? 0 : 1; KC.Save.write(); } });
    text(fb, 'CONTROLS', 52, 72, '#cfc4ff');
    text(fb, 'LEFT / RIGHT ARROW OR A / D: SLASH', 52, 81, '#a89ec8');
    text(fb, 'PHONE: TAP THE LEFT OR RIGHT HALF', 52, 89, '#a89ec8');
    text(fb, 'ESC: QUIT THE RUN  /  M: MUTE', 52, 97, '#a89ec8');
    text(fb, 'PROGRESS IS SAVED IN THIS BROWSER ONLY', W / 2, 112, '#8f86b0', 1, 'center');
    const lbl = M.confirmReset > 0 ? 'PRESS AGAIN TO ERASE EVERYTHING' : 'RESET ALL PROGRESS';
    button(fb, 'reset', W / 2 - 75, 124, 150, 13, lbl, { color: '#5a2030', fx: () => {
      if (M.confirmReset > 0) { KC.Save.reset(); p.init(); M.confirmReset = 0; KC.Looks.invalidate(); M.msg = { s: 'PROGRESS ERASED', t: 2 }; G().best = 0; }
      else M.confirmReset = 3;
    } });
  }

  // RESULTS after a run: what was earned, what is next
  function drawResults(fb) {
    const g = G(), r = g.results, p = P();
    shadeRect(fb, 0, 0, W, H, C('#0a0614'), Math.min(0.72, M.t * 3));
    if (!r) {
      text(fb, g.deathCause, W / 2, 40, '#ff5060', 3, 'center');
      button(fb, 'r_again', W / 2 - 50, 100, 100, 16, 'PLAY AGAIN', { fx: () => G().start() });
      return;
    }
    const t = M.t;
    const k = KC.clamp((t - 0.25) / 1.0, 0, 1);       // counters run for 1 s
    // title
    if (r.newRecord) {
      const c = ((t * 10) | 0) % 2 ? '#ffffff' : '#ffd84a';
      text(fb, 'NEW RECORD!', W / 2, 5, c, 2, 'center');
      if (Math.random() < 0.5) KC.Sim.spawn(KC.rand(80, 240), 14, KC.rand(-40, 40), -KC.rand(10, 60), C(Math.random() < 0.5 ? '#ffd84a' : '#ffffff'), KC.KIND.ember, KC.rand(0.3, 0.7), KC.Sim.F_SPARK | KC.Sim.F_GLOW | KC.Sim.F_NOCOLL);
    } else text(fb, g.deathCause, W / 2, 5, '#ff5060', 2, 'center');
    // left: the run
    panel(fb, 6, 20, 150, 128);
    text(fb, 'SCORE', 12, 25, '#8f86b0');
    text(fb, p.fmtNum(Math.round(r.score * k)), 12, 32, r.newRecord ? '#ffd84a' : '#ffffff', 2);
    text(fb, 'BEST ' + p.fmtNum(r.best), 150, 25, '#8f86b0', 1, 'right');
    const run = r.run;
    const rows = [
      ['BEST COMBO', run.bestCombo + ' CUTS'], ['FLOW RANK', 'CBAS'[run.bestFlow]],
      ['OBJECTS CUT', run.cuts], ['ENEMIES DEFEATED', run.enemies], ['PERFECT CUTS', run.perfects],
      ['TIME', p.fmtTime(run.time)],
    ];
    if (r.mode === 'runner') { rows.push(['DISTANCE', Math.floor(run.distance / 10) + ' M']); if (run.peak > 150) rows.push(['PEAK', (run.peak * 0.04).toFixed(1) + ' KM']); }
    if (run.executions) rows.push(['EXECUTIONS', run.executions]);
    let sh = 0; for (const s in run.shards) sh += run.shards[s];
    if (sh) rows.push(['SHARDS FOUND', sh]);
    if (run.golden) rows.push(['GOLDEN TARGETS', run.golden]);
    const rs = rows.length > 9 ? 9 : 11;   // tighter rows when a big run has many lines
    rows.slice(0, 11).forEach(([a, b], i) => { text(fb, a, 12, 47 + i * rs, '#a89ec8'); text(fb, String(b), 150, 47 + i * rs, '#ffffff', 1, 'right'); });
    // right: rewards
    panel(fb, 160, 20, 154, 128);
    const kc = KC.clamp((t - 0.3) / 0.9, 0, 1);
    const ticks = Math.floor(kc * 12);
    if (ticks > (M._ticks || 0)) { M._ticks = ticks; if (ticks < 12) sfx('coin', ticks); }
    coinIcon(fb, 166, 26);
    text(fb, '+' + p.fmtNum(Math.round(r.coins * kc)) + ' COINS', 174, 26, '#ffe9a0');
    text(fb, '+' + p.fmtNum(Math.round(r.xp * kc)) + ' DOJO XP', 308, 26, '#9ff0ff', 1, 'right');
    // rank bar fills from the old XP to the new
    const xpNow = r.xpBefore + (r.xpAfter - r.xpBefore) * kc;
    const rp = p.rankProgress(xpNow), rk = p.RANKS[rp.r];
    text(fb, rk.name, 166, 36, rk.color);
    if (rp.need) { bar(fb, 166, 44, 142, 3, rp.frac, rk.color); text(fb, p.fmtNum(rp.cur) + ' / ' + p.fmtNum(rp.need), 308, 36, '#8f86b0', 1, 'right'); }
    if (r.rankAfter > r.rankBefore && kc >= 1) {
      if (!M._rankSnd) { M._rankSnd = true; sfx('rankUp', r.rankAfter); }
      const c = ((t * 8) | 0) % 2 ? '#ffffff' : rk.color;
      text(fb, 'RANK UP!', 308, 36, c, 1, 'right');
    }
    let y = 52;
    // unlocks
    const ul = r.unlocks.concat(...r.milestones.map((m) => m.items));
    if (ul.length && kc >= 1) {
      if (!M._ulSnd) { M._ulSnd = true; sfx('unlock'); }
      for (const id of ul.slice(0, 2)) { text(fb, 'UNLOCKED: ' + p.ITEM[id].name, 166, y, ((t * 6) | 0) % 2 ? '#7dffb0' : '#ffffff'); y += 8; }
    }
    for (const m of r.milestones.slice(0, 1)) { text(fb, 'MILESTONE: ' + m.m.name, 166, y, '#ffd84a'); y += 8; }
    // missions
    const ms = r.missions.shown.slice(0, 3);
    if (ms.length) {
      text(fb, 'MISSIONS', 166, y + 1, '#cfc4ff'); y += 9;
      for (const e of ms) {
        const m = e.m, label = (e.group === 'daily' ? 'DAILY: ' : e.group === 'challenge' ? 'CHALLENGE: ' : e.group === 'weekly' ? 'WEEK: ' : '') + KC.Missions.text(m);
        const now = e.now;
        text(fb, label.length > 36 ? label.slice(0, 35) + '.' : label, 166, y, m.done ? '#7dffb0' : '#ffffff');
        bar(fb, 166, y + 7, 100, 2, m.prog / m.target, m.done ? '#7dffb0' : '#9ff0ff');
        text(fb, m.done ? (now ? 'DONE!' : 'CLAIM!') : p.fmtNum(m.prog) + '/' + p.fmtNum(m.target), 308, y + 5, m.done ? '#7dffb0' : '#a89ec8', 1, 'right');
        y += 13;
      }
    }
    // next unlock
    const nx = r.next[0];
    if (nx && y < 128) {
      text(fb, 'NEXT: ' + nx.it.name, 166, 130, '#ffe9c8');
      bar(fb, 166, 138, 142, 3, nx.frac, '#c8a0ff');
      text(fb, nx.line, 308, 130, '#8f86b0', 1, 'right');
      if (nx.line.length > 18) { /* long lines: keep only the bar */ }
    }
    // buttons
    const ready = g.overT > 0.55;
    button(fb, 'r_again', 40, 154, 120, 20, 'PLAY AGAIN', { scale: 1, sub: 'ARROW / SPACE', color: '#2a5a3a', disabled: !ready, fx: () => G().start() });
    button(fb, 'r_home', 168, 154, 112, 20, 'DOJO', { sub: 'ESC', fx: () => G().toTitle() });
    const claim = KC.Missions ? KC.Missions.claimable() : 0;
    if (claim) text(fb, claim + ' REWARD' + (claim > 1 ? 'S' : '') + ' TO CLAIM IN MISSIONS', W / 2, 148, '#7dffb0', 1, 'center');
  }

  // ---- render / input --------------------------------------------------------------------------------------------
  M.render = function (fb) {
    const g = G();
    const now = g.realTime;
    const dt = Math.min(0.1, Math.max(0, now - lastReal));
    lastReal = now;
    M.t += dt;
    if (M._pressT > 0) M._pressT -= dt;
    if (M.confirmReset > 0) M.confirmReset -= dt;
    M.buttons = [];
    if (g.state === 'over') { if (M.screen !== 'results') M.open('results'); drawResults(fb); }
    else if (M.screen === 'collection') drawCollection(fb);
    else if (M.screen === 'ranks') drawRanks(fb);
    else if (M.screen === 'missions') drawMissions(fb);
    else if (M.screen === 'shop') drawShop(fb);
    else if (M.screen === 'dojo') drawDojo(fb);
    else if (M.screen === 'settings') drawSettings(fb);
    else drawHome(fb);
    // message line + toasts
    if (M.msg) {
      M.msg.t -= dt;
      text(fb, M.msg.s, W / 2, H - 9, M.msg.c || '#ff9a8a', 1, 'center');
      if (M.msg.t <= 0) M.msg = null;
    }
    if (M.toasts.length) {
      const ts = M.toasts[0];
      ts.t -= dt;
      const w = Math.max(KC.textWidth(ts.s, 1), KC.textWidth(ts.sub, 1)) + 16;
      panel(fb, W / 2 - w / 2, 64, w, ts.sub ? 22 : 14, ts.c);
      text(fb, ts.s, W / 2, 68, ts.c, 1, 'center');
      if (ts.sub) text(fb, ts.sub, W / 2, 77, '#ffffff', 1, 'center');
      if (ts.t <= 0) M.toasts.shift();
    }
    M.prevButtons = M.buttons;
    if (M.focus && !M.prevButtons.some((b) => b.id === M.focus) && M.screen !== 'home') M.focus = null;
  };

  // act: left right up down ok back
  M.key = function (act) {
    const g = G();
    if (g.state === 'over') {
      if (g.overT <= 0.55) return;
      if (act === 'left' || act === 'right') { G().start(); return; }
      if (act === 'back') { G().toTitle(); return; }
      if (act === 'ok') { activate(findBtn(M.focus) || findBtn('r_again')); return; }
      if (act === 'up' || act === 'down') { M.focus = M.focus === 'r_again' ? 'r_home' : 'r_again'; sfx('uiMove'); }
      return;
    }
    if (M.screen === 'home') {
      const inBar = M.focus && M.focus !== 'play_c' && M.focus !== 'play_r';
      if (!M.focus || !inBar) {
        if (act === 'left') { startMode('classic'); return; }
        if (act === 'right') { startMode('runner'); return; }
        if (act === 'ok') { startMode(M.lastMode); return; }
        if (act === 'down') { M.focus = 'm_col'; sfx('uiMove'); return; }
        if (act === 'up') { M.focus = 'h_daily'; sfx('uiMove'); return; }
        return;
      }
      if (act === 'up') { M.focus = M.focus === 'h_daily' ? null : (M.focus.startsWith('m_') ? null : M.focus); if (M.focus === null) sfx('uiMove'); return; }
      if (act === 'down' && M.focus === 'h_daily') { M.focus = null; return; }
    }
    if (act === 'back') { if (M.screen === 'home') { M.focus = null; return; } back(); return; }
    if (act === 'ok') { activate(findBtn(M.focus)); return; }
    if (act === 'left') nav(-1, 0); else if (act === 'right') nav(1, 0); else if (act === 'up') nav(0, -1); else if (act === 'down') nav(0, 1);
  };
  // pointer in game pixels; type 'down' | 'move'
  M.pointer = function (x, y, type) {
    const b = M.prevButtons.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    if (type === 'move') { if (b && M.focus !== b.id) { M.focus = b.id; sfx('uiMove'); } return; }
    if (b) { M.focus = b.id; if (G().state === 'over' && G().overT <= 0.55) return; activate(b); }
  };
})();
