/*
 * BFShop - cosmetic shop page for Blockfall.
 * Load-safe: does not touch `document` until BFShop.create() is called.
 */
(function () {
  'use strict';

  var root = (typeof window !== 'undefined') ? window : globalThis;

  var RARITY = [
    { name: 'Common',    border: '#9aa4b2', bg: 'rgba(154,164,178,.55)' },
    { name: 'Rare',      border: '#3ea0ff', bg: 'rgba(62,160,255,.55)' },
    { name: 'Epic',      border: '#b65cff', bg: 'rgba(182,92,255,.55)' },
    { name: 'Legendary', border: '#ffb52e', bg: 'rgba(255,181,46,.6)' }
  ];

  var GLYPH = {
    skin: '\uD83D\uDC55',  // 👕
    hat: '\uD83C\uDFA9',   // 🎩
    face: '\uD83D\uDD76\uFE0F', // 🕶️
    back: '\uD83C\uDF92',  // 🎒
    wpn: '\u26A1',         // ⚡
    trail: '\u2728',       // ✨
    tomb: '\uD83E\uDEA6'   // 🪦
  };

  var CAT_LABEL = {
    skin: 'Skins',
    hat: 'Hats',
    face: 'Face',
    back: 'Back',
    wpn: 'Item Skins',
    trail: 'Trails',
    tomb: 'Tombstones'
  };

  /* ---------------------------------------------------------------- logic */

  var logic = {
    isOwned: function (profile, item) {
      return !!(profile && profile.owned) && profile.owned.indexOf(item.key) >= 0;
    },

    isEquipped: function (profile, catKey, item) {
      return !!(profile && profile.eq) && profile.eq[catKey] === item.id;
    },

    canBuy: function (profile, item) {
      if (logic.isOwned(profile, item)) return 'owned';
      if (profile.coins < item.price) return 'need ' + (item.price - profile.coins);
      return 'yes';
    },

    buy: function (profile, item) {
      var check = logic.canBuy(profile, item);
      if (check !== 'yes') return check;
      profile.coins -= item.price;
      profile.owned.push(item.key);
      return 'ok';
    },

    equip: function (profile, catKey, item) {
      if (!logic.isOwned(profile, item)) return 'refused';
      profile.eq[catKey] = item.id;
      return 'ok';
    },

    unequip: function (profile, catKey) {
      profile.eq[catKey] = 0;
      return 'ok';
    }
  };

  /* ------------------------------------------------------------------ css */

  var CSS_TEXT = [
    '.shp-root{position:relative;display:flex;flex-direction:column;box-sizing:border-box;',
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#fff;width:100%}',
    '.shp-root *{box-sizing:border-box}',
    '.shp-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}',
    '.shp-title{font-size:20px;font-weight:900;color:#fff;letter-spacing:1px}',
    '.shp-coinpill{display:flex;align-items:center;gap:5px}',
    '.shp-coin{width:16px;height:16px;border-radius:50%;flex:0 0 auto;',
    'background:radial-gradient(circle at 35% 30%,#ffe48a,#e0a21a);border:2px solid #a8740c}',
    '.shp-coincount{font-weight:800;color:#ffd75e}',
    '.shp-shake{animation:shp-shake .3s}',
    '@keyframes shp-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}',
    '.shp-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}',
    '.shp-tab{font-size:12px;padding:6px 9px;border-radius:8px;border:none;cursor:pointer;',
    'background:rgba(255,255,255,.08);color:#cfd4f0;font-weight:700}',
    '.shp-tab.shp-active{background:#f2c94c;color:#2a1c00}',
    '.shp-filters{display:flex;gap:6px;margin-bottom:8px}',
    '.shp-filter{font-size:11px;padding:4px 8px;border-radius:7px;border:none;cursor:pointer;',
    'background:rgba(255,255,255,.08);color:#cfd4f0;font-weight:700}',
    '.shp-filter.shp-active{background:#f2c94c;color:#2a1c00}',
    '.shp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-height:250px;',
    'overflow-y:auto;padding:2px;margin-bottom:10px}',
    '.shp-empty{grid-column:1 / -1;font-size:12px;color:#8f96bb;text-align:center;padding:10px 0}',
    '.shp-card{position:relative;border-radius:12px;padding:8px 6px;text-align:center;min-height:92px;',
    'cursor:pointer;color:#fff;border:2px solid #9aa4b2;display:flex;flex-direction:column;',
    'align-items:center;justify-content:flex-start;gap:4px;',
    'background:linear-gradient(160deg,var(--rar-bg) 0%,rgba(20,22,44,.95) 70%);transition:transform .12s ease}',
    '.shp-card.shp-sel{outline:3px solid #fff;transform:scale(1.04)}',
    '.shp-card.shp-legendary{animation:shp-shimmer 2s infinite}',
    '@keyframes shp-shimmer{0%,100%{border-color:#ffb52e}50%{border-color:#fff2c2}}',
    '.shp-glyph{font-size:26px;line-height:1}',
    '.shp-cname{font-size:12px;font-weight:800;color:#fff;line-height:1.15;display:-webkit-box;',
    '-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
    '.shp-cardbottom{font-size:11px;font-weight:700;display:flex;align-items:center;gap:3px;justify-content:center}',
    '.shp-minicoin{width:10px;height:10px;border-radius:50%;display:inline-block;',
    'background:radial-gradient(circle at 35% 30%,#ffe48a,#e0a21a);border:1px solid #a8740c}',
    '.shp-ribbon{position:absolute;top:4px;right:4px;font-size:9px;font-weight:900;color:#2a1c00;',
    'background:#ffd75e;border-radius:6px;padding:1px 5px}',
    '.shp-detail{position:relative;background:rgba(255,255,255,.06);border-radius:12px;padding:10px;',
    'margin-bottom:10px;min-height:80px}',
    '.shp-dname{font-size:16px;font-weight:900;color:#fff;display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
    '.shp-rarity{font-size:12px;font-weight:800}',
    '.shp-animtag{font-size:11px;font-weight:800;color:#ffd75e}',
    '.shp-desc{font-size:12px;color:#b9bfd8;margin:4px 0 8px;line-height:1.3}',
    '.shp-mainbtn{width:100%;font-size:14px;font-weight:700;padding:10px 0;border-radius:10px;',
    'border:none;cursor:pointer;color:#fff}',
    '.shp-buy{background:#3fae5a;box-shadow:0 4px 0 #23733a}',
    '.shp-poor{background:#555a77}',
    '.shp-equip{background:#3b7bf0;box-shadow:0 4px 0 #24509f}',
    '.shp-unequip{background:#3b4170;box-shadow:0 4px 0 #262a4d}',
    '.shp-flash{position:absolute;right:10px;top:8px;color:#6be38a;font-weight:900;font-size:13px;',
    'pointer-events:none;animation:shp-flash 1s forwards}',
    '@keyframes shp-flash{0%{opacity:0}30%{opacity:1}100%{opacity:0}}',
    '.shp-overlay{position:absolute;inset:0;background:rgba(10,12,28,.88);display:flex;',
    'align-items:center;justify-content:center;z-index:20;border-radius:8px}',
    '.shp-confirm{background:#1b1e38;border-radius:14px;padding:18px;width:86%;max-width:320px;',
    'text-align:center;border:1px solid rgba(255,255,255,.1)}',
    '.shp-confirmtext{font-size:14px;font-weight:700;color:#fff;margin-bottom:14px}',
    '.shp-confirmbtns{display:flex;gap:10px}',
    '.shp-confirmbtn{flex:1;font-size:14px;font-weight:800;padding:10px 0;border-radius:10px;',
    'border:none;cursor:pointer;color:#fff}',
    '.shp-bottom{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto}',
    '.shp-back{background:#3b4170;box-shadow:0 4px 0 #262a4d;color:#fff;border:none;border-radius:9px;',
    'padding:8px 16px;font-weight:800;font-size:13px;cursor:pointer}',
    '.shp-hint{font-size:11px;color:#8f96bb;text-align:right;flex:1}'
  ].join('');

  function injectStyle(doc) {
    if (doc.getElementById('shp-style')) return;
    var style = doc.createElement('style');
    style.id = 'shp-style';
    style.textContent = CSS_TEXT;
    var head = doc.head || doc.getElementsByTagName('head')[0] || doc.documentElement;
    head.appendChild(style);
  }

  /* --------------------------------------------------------------- create */

  function create(opts) {
    opts = opts || {};
    var host = opts.root;
    var catalog = opts.catalog || { cats: [] };
    var profile = opts.profile;
    var doc = host.ownerDocument || document;

    injectStyle(doc);

    host.classList.add('shp-root');

    var currentCat = 'skin';
    var filterMode = 'all';
    var selectedId = null;

    /* --- static shell --- */
    var header = doc.createElement('div');
    header.className = 'shp-header';
    var title = doc.createElement('div');
    title.className = 'shp-title';
    title.textContent = 'SHOP';
    var coinPill = doc.createElement('div');
    coinPill.className = 'shp-coinpill';
    var coin = doc.createElement('span');
    coin.className = 'shp-coin';
    var coinCount = doc.createElement('span');
    coinCount.className = 'shp-coincount';
    coinPill.appendChild(coin);
    coinPill.appendChild(coinCount);
    header.appendChild(title);
    header.appendChild(coinPill);

    var tabs = doc.createElement('div');
    tabs.className = 'shp-tabs';

    var filters = doc.createElement('div');
    filters.className = 'shp-filters';

    var grid = doc.createElement('div');
    grid.className = 'shp-grid';

    var detail = doc.createElement('div');
    detail.className = 'shp-detail';

    var bottom = doc.createElement('div');
    bottom.className = 'shp-bottom';
    var backBtn = doc.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'shp-back';
    backBtn.textContent = 'Back';
    var hint = doc.createElement('div');
    hint.className = 'shp-hint';
    hint.textContent = 'Cosmetics never change gameplay.';
    bottom.appendChild(backBtn);
    bottom.appendChild(hint);

    host.appendChild(header);
    host.appendChild(tabs);
    host.appendChild(filters);
    host.appendChild(grid);
    host.appendChild(detail);
    host.appendChild(bottom);

    var overlay = doc.createElement('div');
    overlay.className = 'shp-overlay';
    overlay.style.display = 'none';
    host.appendChild(overlay);

    /* --- helpers --- */
    function sfx(kind) {
      if (opts.sfx) opts.sfx(kind);
    }

    function getCat(key) {
      var cats = catalog.cats || [];
      for (var i = 0; i < cats.length; i++) {
        if (cats[i].key === key) return cats[i];
      }
      return null;
    }

    function findItem(cat, id) {
      if (!cat) return null;
      var items = cat.items || [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].id === id) return items[i];
      }
      return null;
    }

    /* --- tabs --- */
    var tabBtns = {};
    var cats = catalog.cats || [];
    for (var c = 0; c < cats.length; c++) {
      (function (cat) {
        var b = doc.createElement('button');
        b.type = 'button';
        b.className = 'shp-tab';
        b.textContent = CAT_LABEL[cat.key] || cat.name || cat.key;
        b.addEventListener('click', function () { selectTab(cat.key); });
        tabs.appendChild(b);
        tabBtns[cat.key] = b;
      })(cats[c]);
    }

    /* --- filters --- */
    var filterBtns = {};
    ['all', 'owned'].forEach(function (mode) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'shp-filter';
      b.textContent = mode === 'all' ? 'All' : 'Owned';
      b.addEventListener('click', function () {
        if (filterMode !== mode) {
          filterMode = mode;
          sfx('ui');
          redraw();
        }
      });
      filters.appendChild(b);
      filterBtns[mode] = b;
    });

    backBtn.addEventListener('click', function () {
      sfx('ui');
      if (opts.onBack) opts.onBack();
    });

    /* --- behaviour --- */
    function selectTab(key) {
      var old = currentCat;
      if (opts.onPreview) opts.onPreview(old, 0);
      currentCat = key;
      selectedId = null;
      sfx('ui');
      redraw();
    }

    function selectItem(item) {
      sfx('ui');
      selectedId = item.id;
      if (opts.onPreview) opts.onPreview(currentCat, item.id);
      redraw();
    }

    function doEquip(item) {
      var res = logic.equip(profile, currentCat, item);
      if (res === 'ok') {
        if (opts.save) opts.save();
        if (opts.onEquip) opts.onEquip();
        sfx('ui');
        redraw();
      }
    }

    function doUnequip() {
      logic.unequip(profile, currentCat);
      if (opts.save) opts.save();
      if (opts.onEquip) opts.onEquip();
      sfx('ui');
      redraw();
    }

    function shakeCoins() {
      coinPill.classList.remove('shp-shake');
      void coinPill.offsetWidth;
      coinPill.classList.add('shp-shake');
      setTimeout(function () { coinPill.classList.remove('shp-shake'); }, 350);
    }

    function flashUnlocked() {
      var f = doc.createElement('div');
      f.className = 'shp-flash';
      f.textContent = '+ Unlocked!';
      detail.appendChild(f);
      setTimeout(function () {
        if (f.parentNode) f.parentNode.removeChild(f);
      }, 1000);
    }

    function closeConfirm() {
      overlay.style.display = 'none';
      overlay.textContent = '';
    }

    function confirmBuy(item) {
      var res = logic.buy(profile, item);
      if (res === 'ok') {
        logic.equip(profile, currentCat, item);
        if (opts.save) opts.save();
        if (opts.onEquip) opts.onEquip();
        sfx('buy');
        closeConfirm();
        redraw();
        flashUnlocked();
      } else {
        closeConfirm();
        if (res === 'owned') {
          redraw();
        } else {
          sfx('error');
          shakeCoins();
          redraw();
        }
      }
    }

    function openConfirm(item) {
      overlay.textContent = '';
      var box = doc.createElement('div');
      box.className = 'shp-confirm';

      var txt = doc.createElement('div');
      txt.className = 'shp-confirmtext';
      txt.textContent = 'Buy ' + item.name + ' for ' + item.price + ' coins?';
      box.appendChild(txt);

      var btns = doc.createElement('div');
      btns.className = 'shp-confirmbtns';

      var buyB = doc.createElement('button');
      buyB.type = 'button';
      buyB.className = 'shp-confirmbtn shp-buy';
      buyB.textContent = 'Buy';
      buyB.addEventListener('click', function () { confirmBuy(item); });

      var cancelB = doc.createElement('button');
      cancelB.type = 'button';
      cancelB.className = 'shp-confirmbtn shp-unequip';
      cancelB.textContent = 'Cancel';
      cancelB.addEventListener('click', function () {
        closeConfirm();
        sfx('ui');
      });

      btns.appendChild(buyB);
      btns.appendChild(cancelB);
      box.appendChild(btns);
      overlay.appendChild(box);
      overlay.style.display = 'flex';
    }

    /* --- rendering --- */
    function makeCard(item) {
      var r = RARITY[item.rarity] || RARITY[0];
      var card = doc.createElement('button');
      card.type = 'button';
      card.className = 'shp-card';
      card.style.borderColor = r.border;
      card.style.setProperty('--rar-bg', r.bg);
      if (item.rarity === 3) card.classList.add('shp-legendary');
      if (item.id === selectedId) card.classList.add('shp-sel');

      var glyph = doc.createElement('div');
      glyph.className = 'shp-glyph';
      glyph.textContent = GLYPH[currentCat] || '\u2605';
      card.appendChild(glyph);

      var nm = doc.createElement('div');
      nm.className = 'shp-cname';
      nm.textContent = item.name;
      card.appendChild(nm);

      var line = doc.createElement('div');
      line.className = 'shp-cardbottom';
      if (logic.isEquipped(profile, currentCat, item)) {
        line.textContent = 'EQUIPPED';
        line.style.color = '#6be38a';
      } else if (logic.isOwned(profile, item)) {
        line.textContent = 'OWNED';
        line.style.color = '#cfd4f0';
      } else {
        line.style.color = '#ffd75e';
        var mc = doc.createElement('span');
        mc.className = 'shp-minicoin';
        var num = doc.createElement('span');
        num.textContent = String(item.price);
        line.appendChild(mc);
        line.appendChild(num);
      }
      card.appendChild(line);

      if (item.anim) {
        var rib = doc.createElement('div');
        rib.className = 'shp-ribbon';
        rib.textContent = '\u2728 ANIMATED';
        card.appendChild(rib);
      }

      card.addEventListener('click', function () { selectItem(item); });
      return card;
    }

    function renderGrid() {
      grid.textContent = '';
      var cat = getCat(currentCat);
      var items = cat && cat.items ? cat.items.slice() : [];
      items.sort(function (a, b) { return a.price - b.price; });
      if (filterMode === 'owned') {
        items = items.filter(function (it) { return logic.isOwned(profile, it); });
      }
      if (items.length === 0) {
        var empty = doc.createElement('div');
        empty.className = 'shp-empty';
        empty.textContent = filterMode === 'owned' ? 'Nothing owned here yet.' : 'No items here yet.';
        grid.appendChild(empty);
        return;
      }
      for (var i = 0; i < items.length; i++) {
        grid.appendChild(makeCard(items[i]));
      }
    }

    function renderDetail() {
      detail.textContent = '';
      var cat = getCat(currentCat);
      var item = selectedId == null ? null : findItem(cat, selectedId);
      if (!item) {
        var empty = doc.createElement('div');
        empty.className = 'shp-empty';
        empty.textContent = 'Pick an item to preview it on your character.';
        detail.appendChild(empty);
        return;
      }

      var r = RARITY[item.rarity] || RARITY[0];

      var nameRow = doc.createElement('div');
      nameRow.className = 'shp-dname';
      var nm = doc.createElement('span');
      nm.textContent = item.name;
      nameRow.appendChild(nm);
      var rar = doc.createElement('span');
      rar.className = 'shp-rarity';
      rar.textContent = r.name;
      rar.style.color = r.border;
      nameRow.appendChild(rar);
      if (item.anim) {
        var anim = doc.createElement('span');
        anim.className = 'shp-animtag';
        anim.textContent = 'Animated';
        nameRow.appendChild(anim);
      }
      detail.appendChild(nameRow);

      var desc = doc.createElement('div');
      desc.className = 'shp-desc';
      desc.textContent = item.desc || '';
      detail.appendChild(desc);

      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'shp-mainbtn';
      var owned = logic.isOwned(profile, item);
      var equipped = logic.isEquipped(profile, currentCat, item);
      if (!owned) {
        if (profile.coins >= item.price) {
          btn.classList.add('shp-buy');
          btn.textContent = 'Buy for ' + item.price;
          btn.addEventListener('click', function () { openConfirm(item); });
        } else {
          btn.classList.add('shp-poor');
          btn.textContent = 'Need ' + (item.price - profile.coins) + ' more coins';
          btn.addEventListener('click', function () { shakeCoins(); sfx('error'); });
        }
      } else if (!equipped) {
        btn.classList.add('shp-equip');
        btn.textContent = 'Equip';
        btn.addEventListener('click', function () { doEquip(item); });
      } else {
        btn.classList.add('shp-unequip');
        btn.textContent = 'Unequip';
        btn.addEventListener('click', function () { doUnequip(); });
      }
      detail.appendChild(btn);
    }

    function redraw() {
      coinCount.textContent = String(profile.coins);

      var k;
      for (k in tabBtns) {
        if (Object.prototype.hasOwnProperty.call(tabBtns, k)) {
          if (k === currentCat) tabBtns[k].classList.add('shp-active');
          else tabBtns[k].classList.remove('shp-active');
        }
      }
      for (k in filterBtns) {
        if (Object.prototype.hasOwnProperty.call(filterBtns, k)) {
          if (k === filterMode) filterBtns[k].classList.add('shp-active');
          else filterBtns[k].classList.remove('shp-active');
        }
      }

      renderGrid();
      renderDetail();
    }

    /* --- public api --- */
    redraw();

    return {
      refresh: function () { redraw(); },
      open: function (catKey) {
        currentCat = catKey || 'skin';
        selectedId = null;
        redraw();
      },
      close: function () {
        if (opts.onPreview) opts.onPreview(currentCat, 0);
        closeConfirm();
      }
    };
  }

  root.BFShop = { logic: logic, create: create };
})();
