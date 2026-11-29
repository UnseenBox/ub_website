// Katana Cat - boot: canvas scaling, input mapping, main loop.
(function () {
  'use strict';
  const KC = window.KC;
  // Controls live in one table so they are easy to change or extend later.
  KC.CONTROLS = {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    up: ['ArrowUp', 'KeyW'],
    down: ['ArrowDown', 'KeyS', 'Tab'],
    ok: ['Space', 'Enter'],
    back: ['KeyR', 'Escape', 'Backspace'],
    mute: ['KeyM'],
    debug: ['F3', 'Backquote'],
  };
  const actionFor = {};
  for (const act in KC.CONTROLS) for (const code of KC.CONTROLS[act]) actionFor[code] = act;

  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d', { alpha: false });
  const low = document.createElement('canvas');
  low.width = KC.W; low.height = KC.H;
  const lctx = low.getContext('2d');
  const img = lctx.createImageData(KC.W, KC.H);
  const fb = { w: KC.W, h: KC.H, px: new Uint32Array(img.data.buffer) };
  KC.fb = fb;
  // crisp text: KC.text calls on this framebuffer are redrawn at screen resolution (see src/font.js KC.TextLayer)
  const TL = KC.TextLayer;
  if (TL) { TL.on = true; TL.fb = fb; }
  const FONT = '"Bahnschrift", "Segoe UI", "Trebuchet MS", Roboto, "Helvetica Neue", Arial, sans-serif';
  let CAP = 0.7;   // cap height / font size of the font the browser picked
  function measureCap() {
    ctx.font = '600 100px ' + FONT;
    const m = ctx.measureText('H');
    if (m.actualBoundingBoxAscent > 10) CAP = m.actualBoundingBoxAscent / 100;
  }
  const cssCol = (c) => 'rgb(' + (c & 255) + ',' + ((c >>> 8) & 255) + ',' + ((c >>> 16) & 255) + ')';
  function drawTexts(list, ox, oy, S) {
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    for (const r of list) {
      const cap = 5 * r.scale * S, size = cap / CAP;
      ctx.font = '600 ' + size.toFixed(1) + 'px ' + FONT;
      const natural = ctx.measureText(r.s).width, box = KC.textWidth(r.s, r.scale) * S;
      const k = natural > box ? box / natural : 1, w = natural * k;
      let x = ox + r.x * S;
      if (r.align === 'center') x += (box - w) / 2; else if (r.align === 'right') x += box - w;
      const y = oy + (r.y + 5 * r.scale) * S;
      ctx.save();
      ctx.translate(x, y); ctx.scale(k, 1);
      if (r.shadow !== null) {
        const d = Math.max(1, S * Math.min(r.scale, 2) * 0.55);
        ctx.fillStyle = cssCol(r.shadow);
        ctx.fillText(r.s, d / k, d);
        ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1.5, S * 0.5);
        ctx.strokeText(r.s, 0, 0);
      }
      ctx.fillStyle = cssCol(r.c);
      ctx.fillText(r.s, 0, 0);
      ctx.restore();
    }
  }

  let scale = 1, offX = 0, offY = 0;
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const vw = window.innerWidth * dpr, vh = window.innerHeight * dpr;
    // integer scale keeps every game pixel the same size (crisp chunky pixels), but only when it fills most of the
    // window; small windows (an embedded player on a website) would waste half the space, so they fit exactly instead
    const fit = Math.min(vw / KC.W, vh / KC.H), whole = Math.floor(fit);
    scale = whole >= 1 && whole / fit >= 0.85 ? whole : fit;
    canvas.width = Math.floor(vw); canvas.height = Math.floor(vh);
    canvas.style.width = window.innerWidth + 'px'; canvas.style.height = window.innerHeight + 'px';
    offX = Math.floor((vw - KC.W * scale) / 2); offY = Math.floor((vh - KC.H * scale) / 2);
  }
  window.addEventListener('resize', resize);
  resize();
  measureCap();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureCap);

  // persistent progress (local save) + the menus
  if (KC.P) { try { KC.P.init(); } catch (err) { console.error(err); } }
  const vol = () => (KC.Save && KC.Save.data ? KC.Save.data.settings.volume : 0.7);
  let muted = false;
  function audioOn() {
    if (!KC.Audio) return;
    try { const first = !KC.Audio._started; KC.Audio.init(); if (first) { KC.Audio._started = true; KC.Audio.setVolume(muted ? 0 : vol()); } } catch (err) { /* ignore */ }
  }
  const inMenu = () => KC.Menu && (KC.Game.state === 'title' || KC.Game.state === 'over');
  window.addEventListener('keydown', (e) => {
    const act = actionFor[e.code];
    if (!act) return;
    e.preventDefault();
    if (e.repeat) return;               // held keys never re-trigger a slash
    audioOn();
    if (act === 'mute') { muted = !muted; if (KC.Audio && KC.Audio.setVolume) KC.Audio.setVolume(muted ? 0 : vol()); return; }
    if (act === 'debug') { KC.Game.debug = !KC.Game.debug; return; }
    if (inMenu()) { KC.Menu.key(act); return; }
    if (act === 'left') KC.Game.press(-1);
    else if (act === 'right') KC.Game.press(1);
    else if (act === 'ok') { if (!KC.Menu && KC.Game.state === 'over' && KC.Game.overT > 0.55) KC.Game.start(); }
    else if (act === 'back') {
      // quitting a run still banks its progress (it ends like a death)
      if (KC.Game.state === 'play' && KC.Menu) KC.Game.die('QUIT');
      else if (KC.Game.state !== 'title') KC.Game.toTitle();
    }
  });
  function toGame(e) {
    const dpr = window.devicePixelRatio || 1;
    return [Math.floor((e.clientX * dpr - offX) / scale), Math.floor((e.clientY * dpr - offY) / scale)];
  }
  // touch / click: menus get buttons; in a run left half = left slash, right half = right slash
  canvas.addEventListener('pointerdown', (e) => {
    audioOn();
    if (inMenu()) { const [x, y] = toGame(e); KC.Menu.pointer(x, y, 'down'); return; }
    KC.Game.press(e.clientX < window.innerWidth / 2 ? -1 : 1);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !inMenu()) return;
    const [x, y] = toGame(e); KC.Menu.pointer(x, y, 'move');
  });
  if (KC.Menu) KC.Menu.open('home');

  // prewarm the runner parallax strips (first call builds them, ~100 ms) so starting a run never hitches
  setTimeout(() => {
    try { if (KC.Background && KC.Background.paintParallax) KC.Background.paintParallax(KC.makeFB(KC.W, KC.H), 0, 0, 0); } catch (e) { /* ignore */ }
  }, 50);

  let last = performance.now(), fpsAcc = 0, fpsN = 0;
  function frame(now) {
    const dt = (now - last) / 1000;
    last = now;
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 0.5) { KC._fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    KC.Game.update(dt);
    KC.Game.render(fb);
    const texts = TL ? TL.finish() : [];
    lctx.putImageData(img, 0, 0);
    ctx.fillStyle = '#07050d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    // screen shake in whole game pixels
    const s = KC.Game.shake * (KC.Save && KC.Save.data && KC.Save.data.settings.shake === 0 ? 0 : 1);
    const sx = s > 0.3 ? Math.round((Math.random() * 2 - 1) * s) : 0;
    const sy = s > 0.3 ? Math.round((Math.random() * 2 - 1) * s * 0.7) : 0;
    ctx.drawImage(low, offX + sx * scale, offY + sy * scale, KC.W * scale, KC.H * scale);
    drawTexts(texts, offX + sx * scale, offY + sy * scale, scale);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
