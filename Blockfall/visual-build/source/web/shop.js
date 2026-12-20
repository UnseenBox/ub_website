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

  // icon names from the page's ICONS table (web/shell.html)
  var CAT_ICON = { skin: 'shirt', hat: 'hat', face: 'glasses', back: 'pack', wpn: 'brush', trail: 'sparkle', tomb: 'tomb' };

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
    '.shp-root{position:relative;color:#fff;width:100%}.shp-root *{box-sizing:border-box}',
    '.shp-header{display:flex;align-items:center;gap:10px;margin-bottom:14px}',
    '.shp-header h2{flex:1;margin:0;font-size:24px;font-weight:900;text-align:center}',
    '.shp-shake{animation:shp-shake .3s}',
    '@keyframes shp-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}',
    '.shp-tabs{margin-bottom:12px}',
    '.shp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;height:296px;align-content:start;overflow-y:auto;',
    'padding:4px;margin:0 -4px 12px;scrollbar-width:thin;scrollbar-color:#4a5190 transparent}',
    '.shp-empty{grid-column:1 / -1;font-size:70px;color:#5a6193;display:flex;justify-content:center;padding:80px 0}',
    '.shp-card{position:relative;border-radius:16px;height:126px;flex-direction:column;justify-content:space-between;',
    'border:3px solid var(--rb);background:radial-gradient(circle at 50% 38%,var(--rar-bg) 0%,rgba(20,22,44,.95) 78%);box-shadow:none;',
    'overflow:hidden;padding:2px 0 6px}',
    '.shp-card img{width:88px;height:88px;display:block;pointer-events:none}',
    '.shp-card.shp-sel{outline:3px solid #fff}',
    '.shp-card.shp-legendary{animation:shp-shimmer 2s infinite}',
    '@keyframes shp-shimmer{0%,100%{border-color:#ffb52e}50%{border-color:#fff2c2}}',
    '.shp-price{display:flex;align-items:center;gap:4px;font-size:16px;font-weight:900;color:#ffd75e;line-height:20px}',
    '.shp-price.shp-dim{color:#a5abc9}.shp-price .coin{width:16px;height:16px;border-width:1.5px}',
    '.shp-badge{position:absolute;right:5px;top:5px;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;',
    'justify-content:center;font-size:17px;background:#2fbf71;color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.5)}',
    '.shp-anim{position:absolute;left:6px;top:6px;font-size:17px;color:#ffe39a}',
    '.shp-detail{position:relative;height:118px}',
    '.shp-dname{height:34px;font-size:19px;font-weight:900;display:flex;align-items:center;justify-content:center;gap:10px}',
    '.shp-stars{display:flex;gap:2px;font-size:16px}',
    '.shp-mainbtn{width:100%;height:60px;font-size:24px;gap:10px;border-radius:16px;margin-top:6px}',
    '.shp-mainbtn svg{font-size:30px}.shp-mainbtn .coin{width:28px;height:28px;border-width:3px}',
    '.shp-poor{--c:#3b4170;--e:#262a4d;overflow:hidden;position:relative;color:#ffd75e;font-size:20px}',
    '.shp-poor i.shp-fill{position:absolute;left:0;top:0;bottom:0;background:rgba(255,215,94,.28)}',
    '.shp-poor span{position:relative;display:flex;align-items:center;gap:8px}',
    '.shp-flash{position:absolute;left:50%;top:40%;font-size:90px;color:#ffd75e;pointer-events:none;z-index:5;',
    'animation:shp-flash .9s forwards}',
    '@keyframes shp-flash{0%{transform:translate(-50%,-50%) scale(.2);opacity:0}35%{transform:translate(-50%,-50%) scale(1.5);opacity:1}',
    '100%{transform:translate(-50%,-50%) scale(2.4) rotate(40deg);opacity:0}}',
    '.shp-overlay{position:absolute;inset:-10px;background:rgba(10,12,28,.88);display:flex;',
    'align-items:center;justify-content:center;z-index:20;border-radius:16px}',
    '.shp-confirm{text-align:center}.shp-confirm>img{width:170px;height:170px;display:block;margin:0 auto}',
    '.shp-confirmtext{font-size:32px;font-weight:900;color:#ffd75e;margin:4px 0 20px;display:flex;align-items:center;justify-content:center;gap:10px}',
    '.shp-confirmtext .coin{width:34px;height:34px;border-width:3px}',
    '.shp-confirmbtns{display:flex;gap:16px;justify-content:center}',
    '.shp-confirmbtn{width:110px;height:66px;font-size:36px;border-radius:18px}'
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
    function el(tag, cls, html) {
      var e = doc.createElement(tag);
      if (tag === 'button') e.type = 'button';
      if (cls) e.className = cls;
      if (html) e.innerHTML = html;
      return e;
    }
    function icon(name) { return opts.icon ? opts.icon(name) : ''; }
    function tip(e, text) { e.setAttribute('data-tip', text); e.setAttribute('aria-label', text); return e; }
    function picture(item) {   // the real 3D model, drawn by the game
      return opts.thumb ? opts.thumb(currentCat, item.id) : el('span');
    }

    var header = el('div', 'shp-header');
    var backBtn = tip(el('button', 'ib tipl', icon('back')), 'Back');
    var ownedBtn = tip(el('button', 'ib', icon('box')), 'My items');
    var coinPill = el('div', 'coinpill', '<i class="coin"></i>');
    var coinCount = el('b');
    coinPill.appendChild(coinCount);
    header.appendChild(backBtn);
    header.appendChild(el('h2', '', 'Shop'));
    header.appendChild(ownedBtn);
    header.appendChild(coinPill);

    var tabs = el('div', 'cats shp-tabs');
    var grid = el('div', 'shp-grid');
    var detail = el('div', 'shp-detail');
    host.appendChild(header);
    host.appendChild(tabs);
    host.appendChild(grid);
    host.appendChild(detail);

    var overlay = el('div', 'shp-overlay');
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
        var b = tip(el('button', '', icon(CAT_ICON[cat.key])), CAT_LABEL[cat.key] || cat.name || cat.key);
        b.addEventListener('click', function () { selectTab(cat.key); });
        tabs.appendChild(b);
        tabBtns[cat.key] = b;
      })(cats[c]);
    }

    /* --- filter: everything / only what I own --- */
    ownedBtn.addEventListener('click', function () {
      filterMode = filterMode === 'all' ? 'owned' : 'all';
      sfx('ui');
      redraw();
    });

    backBtn.addEventListener('click', function () {
      sfx('ui');
      if (opts.onBack) opts.onBack();
    });

    /* --- behaviour --- */
    // start on what the player wears, else the cheapest item, and show it on the character at once
    function pickDefault() {
      var items = (getCat(currentCat) || { items: [] }).items.slice().sort(function (a, b) { return a.price - b.price; });
      var worn = items.filter(function (it) { return logic.isEquipped(profile, currentCat, it); })[0] || items[0];
      selectedId = worn ? worn.id : null;
      if (worn && opts.onPreview) opts.onPreview(currentCat, worn.id);
    }

    function selectTab(key) {
      var old = currentCat;
      if (opts.onPreview) opts.onPreview(old, 0);
      currentCat = key;
      pickDefault();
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
      var f = el('div', 'shp-flash', icon('sparkle'));
      host.appendChild(f);
      setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 950);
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
      var box = el('div', 'shp-confirm');
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-label', 'Buy ' + item.name + ' for ' + item.price + ' coins?');
      box.appendChild(picture(item));
      box.appendChild(el('div', 'shp-confirmtext', '<i class="coin"></i>' + item.price));
      var btns = el('div', 'shp-confirmbtns');
      var cancelB = tip(el('button', 'shp-confirmbtn', icon('cross')), 'Cancel');
      cancelB.addEventListener('click', function () { closeConfirm(); sfx('ui'); });
      var buyB = tip(el('button', 'shp-confirmbtn go', icon('check')), 'Buy');
      buyB.addEventListener('click', function () { confirmBuy(item); });
      btns.appendChild(cancelB);
      btns.appendChild(buyB);
      box.appendChild(btns);
      overlay.appendChild(box);
      overlay.style.display = 'flex';
    }

    /* --- rendering --- */
    function makeCard(item) {
      var r = RARITY[item.rarity] || RARITY[0];
      var owned = logic.isOwned(profile, item), worn = logic.isEquipped(profile, currentCat, item);
      var card = el('button', 'shp-card');
      card.title = item.name;
      card.setAttribute('aria-label', item.name + ', ' + r.name + ', ' + (worn ? 'wearing' : owned ? 'owned' : item.price + ' coins'));
      card.style.setProperty('--rb', r.border);
      card.style.setProperty('--rar-bg', r.bg);
      if (item.rarity === 3) card.classList.add('shp-legendary');
      if (item.id === selectedId) card.classList.add('shp-sel');
      card.appendChild(picture(item));
      if (worn) card.appendChild(el('span', 'shp-badge', icon('check')));
      if (item.anim) card.appendChild(el('span', 'shp-anim', icon('sparkle')));
      card.appendChild(owned ? el('span', 'shp-price shp-dim', icon(worn ? 'check' : CAT_ICON[currentCat]))
                             : el('span', 'shp-price' + (profile.coins < item.price ? ' shp-dim' : ''), '<i class="coin"></i>' + item.price));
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
        grid.appendChild(el('div', 'shp-empty', icon('box')));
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
        return;
      }

      var r = RARITY[item.rarity] || RARITY[0];
      var nameRow = el('div', 'shp-dname');
      var nm = el('span');
      nm.textContent = item.name;
      nm.title = item.desc || '';
      nameRow.appendChild(nm);
      var stars = '';
      for (var s = 0; s <= item.rarity; s++) stars += icon('star');
      var rar = el('span', 'shp-stars', stars);
      rar.title = r.name;
      rar.style.color = r.border;
      nameRow.appendChild(rar);
      detail.appendChild(nameRow);

      var btn, owned = logic.isOwned(profile, item);
      if (!owned && profile.coins >= item.price) {
        btn = el('button', 'shp-mainbtn go', '<i class="coin"></i>' + item.price);
        btn.setAttribute('aria-label', 'Buy for ' + item.price + ' coins');
        btn.addEventListener('click', function () { openConfirm(item); });
      } else if (!owned) {          // how far the wallet is from the price, as a bar
        btn = el('button', 'shp-mainbtn shp-poor', '<i class="shp-fill" style="width:' + Math.round(100 * profile.coins / item.price) +
                 '%"></i><span>' + icon('lock') + profile.coins + ' / ' + item.price + '</span>');
        btn.setAttribute('aria-label', 'Need ' + (item.price - profile.coins) + ' more coins');
        btn.addEventListener('click', function () { shakeCoins(); sfx('error'); });
      } else if (!logic.isEquipped(profile, currentCat, item)) {
        btn = el('button', 'shp-mainbtn blue', icon(CAT_ICON[currentCat]) + 'Wear');
        btn.addEventListener('click', function () { doEquip(item); });
      } else {
        btn = el('button', 'shp-mainbtn', icon('cross') + 'Take off');
        btn.addEventListener('click', function () { doUnequip(); });
      }
      detail.appendChild(btn);
    }

    function redraw() {
      coinCount.textContent = String(profile.coins);

      var k;
      for (k in tabBtns) {
        if (Object.prototype.hasOwnProperty.call(tabBtns, k)) {
          if (k === currentCat) tabBtns[k].classList.add('on');
          else tabBtns[k].classList.remove('on');
        }
      }
      ownedBtn.classList.toggle('gold', filterMode === 'owned');

      renderGrid();
      renderDetail();
    }

    /* --- public api --- */
    redraw();

    return {
      refresh: function () { redraw(); },
      open: function (catKey) {
        currentCat = catKey || 'skin';
        pickDefault();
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
