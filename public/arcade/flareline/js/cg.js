// The site the game runs on. On CrazyGames this talks to their SDK; anywhere else every call quietly does nothing.
export const CG = { on: false, muted: false, device: null, frozen: false };
let sdk = null, playing = false, store = null, onMute = () => {};
const safe = (f) => { try { return f(); } catch (_) { return undefined; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms, 'late'));

export const init = async () => {
  const s = window.CrazyGames && window.CrazyGames.SDK; if (!s) return;
  try { if (await Promise.race([s.init(), wait(8000)]) === 'late') return; } catch (_) { return; }
  if (s.environment === 'disabled' || s.environment === 'uninitialized') return;
  sdk = s; CG.on = true; safe(() => sdk.game.loadingStart());
  CG.device = safe(() => sdk.user.systemInfo.device.type) || null;
  CG.muted = !!safe(() => sdk.game.settings.muteAudio);
  safe(() => sdk.game.addSettingsChangeListener((q) => { CG.muted = !!q.muteAudio; onMute(); }));
  // progress lives in the player's CrazyGames account; if the data module is switched off it stays in the browser
  try { sdk.data.getItem('flareline:save'); store = sdk.data; } catch (_) { store = null; }
  // someone signed in: start again with their own progress instead of writing this one over it
  const who = async () => { try { return (await sdk.user.getUser())?.username || ''; } catch (_) { return ''; } };
  who().then((me) => safe(() => sdk.user.addAuthListener((u) => { if ((u && u.username || '') !== me) { CG.frozen = true; location.reload(); } })));
};
export const muteChanged = (f) => { onMute = f; };
export const loaded = () => { if (sdk) safe(() => sdk.game.loadingStop()); };
// tells the site when the player is really flying
// (their SDK wants at least a second between two of these, so quick changes are merged)
let told = false, toldAt = -9999, timer = 0;
const tell = () => { timer = 0; if (told === playing || !sdk) return; const left = toldAt + 1100 - performance.now(); if (left > 0) { timer = setTimeout(tell, left); return; } told = playing; toldAt = performance.now(); safe(() => (told ? sdk.game.gameplayStart() : sdk.game.gameplayStop())); };
export const play = (on) => { if (on === playing) return; playing = on; if (!timer) tell(); };
export const cheer = () => { if (sdk) safe(() => sdk.game.happytime()); };

export const get = (k) => { try { return (store || localStorage).getItem(k); } catch (_) { return null; } };
export const set = (k, v) => { if (CG.frozen) return; try { (store || localStorage).setItem(k, v); } catch (_) { /* storage unavailable */ } };
