// Development only: drives a headless Edge (or Brave) over the DevTools protocol against the page that
// tools/shots/build.mjs makes. The page has no network: the CrazyGames SDK fails to load, which is expected.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
/** The crazy-goal folder. */
export const ROOT = join(HERE, '..', '..');
/** Screenshots and the preview build live here (git-ignored). */
export const SHOTS = join(ROOT, '.shots');
export const PAGE = 'file:///' + join(SHOTS, 'preview', 'assets', 'preview.html').replace(/\\/g, '/');

/** The first installed Chromium browser: Edge, the Edge runtime, then Brave. */
function browserPath() {
  const fixed = [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ];
  const core = 'C:/Program Files (x86)/Microsoft/EdgeCore';
  const cores = existsSync(core) ? readdirSync(core).sort().reverse().map((v) => `${core}/${v}/msedge.exe`) : [];
  const brave = ['C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'];
  const found = [...fixed, ...cores, ...brave].find((p) => existsSync(p));
  if (!found) throw new Error('No Edge or Brave found for headless screenshots');
  return found;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A fresh headless browser with a fresh profile (so a fresh save), and the calls a script needs. */
export async function launch(name = 'shots', { hosts = 'MAP * ~NOTFOUND' } = {}) {
  const profile = join(tmpdir(), `kora-shots-${name}-${process.pid}`);
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  mkdirSync(SHOTS, { recursive: true });
  const proc = spawn(
    browserPath(),
    [
      '--headless=new',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--allow-file-access-from-files',
      '--mute-audio',
      // Offline unless a caller opens some hosts (the QA run lets the CrazyGames SDK load).
      `--host-resolver-rules=${hosts}`,
      '--autoplay-policy=no-user-gesture-required',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !existsSync(portFile); i++) await sleep(100);
  const port = readFileSync(portFile, 'utf8').split('\n')[0].trim();
  let target;
  for (let i = 0; i < 100 && !target; i++) {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    target = list.find((t) => t.type === 'page');
    if (!target) await sleep(100);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  let id = 0;
  const waiting = new Map();
  const errors = [];
  const listeners = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.method) for (const listener of listeners) listener(msg);
    if (msg.id && waiting.has(msg.id)) {
      const { res, rej } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message));
      else res(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(`${msg.params.entry.text} ${msg.params.entry.url ?? ''}`);
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      id++;
      waiting.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');

  /** Runs `expression` as the body of an async function in the page; `return` a JSON value to get it back. */
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const viewport = async (width, height, mobile = width < 900) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile, screenWidth: width, screenHeight: height });
    await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
  };
  const open = async (url = PAGE) => {
    await send('Page.navigate', { url });
    await sleep(1800);
  };
  const shot = async (file) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    const path = join(SHOTS, `${file}.png`);
    writeFileSync(path, Buffer.from(r.data, 'base64'));
    return path;
  };
  const close = async () => {
    try {
      await send('Browser.close');
    } catch {
      /* already gone */
    }
    proc.kill();
    await sleep(300);
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    } catch {
      /* Windows may still hold a file for a moment: a temp folder left behind is harmless */
    }
  };
  /** Page errors, without the SDK script that cannot load offline. */
  const pageErrors = () => errors.filter((e) => !e.includes('crazygames-sdk'));
  /** Hears every DevTools event (network, console), for the QA run. */
  const on = (listener) => listeners.push(listener);
  return { send, evaluate, viewport, open, shot, close, pageErrors, sleep, on };
}
