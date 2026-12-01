import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A fake Y8 SDK: records the options of each break so a test can play the callbacks by hand. */
interface Fake {
  breaks: Array<Record<string, (...args: unknown[]) => void> & { type: string }>;
  init: ReturnType<typeof vi.fn>;
}

function fakeGame() {
  return {
    duel: { active: false },
    shotRule: 'free',
    duelScore: null,
    adBreakAllowed: true,
    level: { index: 5 },
    paused: false,
    audio: { muted: false, setMuted: vi.fn() },
    abilities: { refresh: vi.fn() },
  } as never;
}

async function load(env: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const fake: Fake = { breaks: [], init: vi.fn() };
  const sdk = {
    init: fake.init,
    showAd: (options: Fake['breaks'][number]) => {
      fake.breaks.push(options);
      return Promise.resolve();
    },
  };
  const listeners: Record<string, () => void> = {};
  vi.stubGlobal('window', {
    y8: { sdk: () => sdk, emitReadyEvent: () => listeners['y8sdk.ready']?.() },
    addEventListener: (name: string, fn: () => void) => {
      listeners[name] = fn;
    },
    setTimeout,
    clearTimeout,
  });
  vi.stubGlobal('document', { addEventListener: vi.fn(), hidden: false, hasFocus: () => true });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
  const mod = await import('./Portal');
  return { portal: mod.portal, fake };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Portal on Y8', () => {
  it('stays off without an App ID', async () => {
    const { portal, fake } = await load({ VITE_PORTAL: 'y8', VITE_ADS: 'on' });
    await portal.init();
    expect(portal.live).toBe(false);
    expect(fake.init).not.toHaveBeenCalled();
  });

  it('offers no ads without a Game ID', async () => {
    const { portal } = await load({ VITE_PORTAL: 'y8', VITE_ADS: 'on', VITE_Y8_APP_ID: 'app' });
    await portal.init();
    expect(portal.live).toBe(true);
    expect(portal.ads).toBe(false);
  });

  it('grants a rewarded break only when the ad was viewed', async () => {
    const { portal, fake } = await load({ VITE_PORTAL: 'y8', VITE_ADS: 'on', VITE_Y8_APP_ID: 'app', VITE_Y8_GAME_ID: 'game' });
    await portal.init();
    expect(portal.ads).toBe(true);
    const game = fakeGame();

    const grant = vi.fn();
    const settled = vi.fn();
    expect(portal.rewarded(game, grant, settled)).toBe(true);
    const a = fake.breaks[0];
    expect(a.type).toBe('reward');
    // The game is not frozen until the ad really starts.
    expect((game as { paused: boolean }).paused).toBe(false);
    a.beforeAd();
    expect((game as { paused: boolean }).paused).toBe(true);
    a.afterAd();
    expect((game as { paused: boolean }).paused).toBe(false);
    a.adBreakDone({ breakStatus: 'dismissed' });
    expect(grant).not.toHaveBeenCalled();
    expect(settled).toHaveBeenCalledWith(false);
  });

  it('pays out a viewed rewarded ad exactly once', async () => {
    const { portal, fake } = await load({ VITE_PORTAL: 'y8', VITE_ADS: 'on', VITE_Y8_APP_ID: 'app', VITE_Y8_GAME_ID: 'game' });
    await portal.init();
    const grant = vi.fn();
    portal.rewarded(fakeGame(), grant);
    const a = fake.breaks[0];
    a.beforeAd();
    a.adViewed();
    a.afterAd();
    a.adBreakDone({ breakStatus: 'viewed' });
    vi.advanceTimersByTime(5000);
    expect(grant).toHaveBeenCalledTimes(1);
  });

  it('runs no midgame break in the first three minutes of a visit', async () => {
    const { portal, fake } = await load({ VITE_PORTAL: 'y8', VITE_ADS: 'on', VITE_Y8_APP_ID: 'app', VITE_Y8_GAME_ID: 'game' });
    await portal.init();
    vi.setSystemTime(Date.now() + 179_000);
    expect(portal.midroll(fakeGame(), vi.fn())).toBe(false);
    expect(fake.breaks).toHaveLength(0);
  });

  it('carries on after a capped midgame break that runs no ad', async () => {
    const { portal, fake } = await load({ VITE_PORTAL: 'y8', VITE_ADS: 'on', VITE_Y8_APP_ID: 'app', VITE_Y8_GAME_ID: 'game' });
    await portal.init();
    const game = fakeGame();
    const done = vi.fn();
    vi.setSystemTime(Date.now() + 180_000);
    expect(portal.midroll(game, done)).toBe(true);
    expect(fake.breaks[0].type).toBe('next');
    fake.breaks[0].adBreakDone({ breakStatus: 'frequencyCapped' });
    expect(done).toHaveBeenCalledTimes(1);
    expect((game as { paused: boolean }).paused).toBe(false);
  });

  it('gives up on a silent rewarded slot within seconds and never shows its ad late', async () => {
    const { portal, fake } = await load({ VITE_PORTAL: 'y8', VITE_ADS: 'on', VITE_Y8_APP_ID: 'app', VITE_Y8_GAME_ID: 'game' });
    await portal.init();
    const grant = vi.fn();
    const settled = vi.fn();
    portal.rewarded(fakeGame(), grant, settled);
    vi.advanceTimersByTime(5100);
    expect(settled).toHaveBeenCalledWith(false);
    const show = vi.fn();
    fake.breaks[0].beforeReward(show);
    expect(show).not.toHaveBeenCalled();
    expect(grant).not.toHaveBeenCalled();
  });

  it('never strands the player when the SDK stays silent', async () => {
    const { portal } = await load({ VITE_PORTAL: 'y8', VITE_ADS: 'on', VITE_Y8_APP_ID: 'app', VITE_Y8_GAME_ID: 'game' });
    await portal.init();
    const done = vi.fn();
    vi.setSystemTime(Date.now() + 180_000);
    portal.midroll(fakeGame(), done);
    vi.advanceTimersByTime(16000);
    expect(done).toHaveBeenCalledTimes(1);
  });
});
