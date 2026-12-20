// Web Worker that runs a player-hosted Blockfall room (host.js / host.wasm = the C++ GameServer).
// Page -> worker: {t:'create', code, priv, bots, fill} | {t:'connect', key} | {t:'msg', p, d} | {t:'leave', p} | {t:'info'}
// Worker -> page: {t:'ready'} | {t:'pid', key, p} | {t:'send', p, d} | {t:'bcast', d} | {t:'close', p} | {t:'info', d}
// The room ticks at 60 Hz here, so it keeps running when the host's tab is in the background.
'use strict';
importScripts('host.js');

let M = null;
const queue = [];
let timer = 0;

function handle(m) {
  switch (m.t) {
    case 'create':
      M.ccall('host_create', null, ['string', 'number', 'number', 'number'], [m.code, m.priv ? 1 : 0, m.bots ? 1 : 0, m.fill || 0]);
      startTicking();
      break;
    case 'connect':
      postMessage({ t: 'pid', key: m.key, p: M.ccall('host_connect', 'number', [], []) });
      break;
    case 'msg':
      M.ccall('host_message', null, ['number', 'string'], [m.p, m.d]);
      break;
    case 'leave':
      M.ccall('host_disconnect', null, ['number'], [m.p]);
      break;
    case 'info':
      postMessage({ t: 'info', d: M.ccall('host_info', 'string', [], []) });
      break;
  }
}

// fixed 60 Hz simulation with catch-up (at most 10 ticks at once), like the dedicated server
function startTicking() {
  if (timer) return;
  const step = 1000 / 60;
  let next = performance.now() + step;
  timer = setInterval(() => {
    const now = performance.now();
    let n = 0;
    while (now >= next && n < 10) { n++; next += step; }
    if (now > next + step * 10) next = now + step;  // far behind (machine asleep): resync
    if (n) M.ccall('host_tick', null, ['number'], [n]);
  }, 4);
}

onmessage = (e) => { if (M) handle(e.data); else queue.push(e.data); };

BlockfallHost({ print: () => {}, printErr: () => {} }).then((mod) => {
  M = mod;
  postMessage({ t: 'ready' });
  while (queue.length) handle(queue.shift());
});
