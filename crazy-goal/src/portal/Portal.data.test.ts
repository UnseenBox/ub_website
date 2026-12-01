import { afterEach, describe, expect, it, vi } from 'vitest';

const KEY = 'crazy-goal-save';

const memory = (init: Record<string, string> = {}) => {
  const map = new Map(Object.entries(init));
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
};

/** A portal of the given build with an optional fake SDK, already initialised. */
async function portalWith(options: { portal?: string; data?: unknown; local?: Record<string, string> } = {}) {
  const reports: number[] = [];
  const sdk = {
    init: () => Promise.resolve(),
    environment: 'crazygames',
    data: options.data,
    game: {
      loadingStart() {},
      loadingStop() {},
      gameplayStart() {},
      gameplayStop() {},
      reportGameCompletedPercentage: (n: number) => void reports.push(n),
    },
  };
  const local = memory(options.local);
  vi.stubEnv('VITE_PORTAL', options.portal ?? 'crazygames');
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('window', { CrazyGames: { SDK: sdk }, localStorage: local, setTimeout, clearTimeout });
  vi.resetModules();
  const { portal } = await import('./Portal');
  await portal.init();
  return { portal, local, reports };
}

describe('where progress is kept', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('is the CrazyGames Data module, and a save made before it moves in once', async () => {
    const data = memory();
    const { portal, local } = await portalWith({ data, local: { [KEY]: 'old' } });
    const store = portal.progressStore();
    expect(store.getItem(KEY)).toBe('old');
    store.setItem(KEY, 'new');
    expect([data.map.get(KEY), local.map.get(KEY)]).toEqual(['new', 'old']);
  });

  it('never lets an older browser save replace the one on the account', async () => {
    const data = memory({ [KEY]: 'cloud' });
    const { portal } = await portalWith({ data, local: { [KEY]: 'stale' } });
    expect(portal.progressStore().getItem(KEY)).toBe('cloud');
  });

  it('falls back to the browser when the Data module is switched off', async () => {
    const off = () => {
      throw { code: 'dataModuleDisabled' };
    };
    const { portal, local } = await portalWith({ data: { getItem: off, setItem: off }, local: { [KEY]: 'mine' } });
    const store = portal.progressStore();
    expect(store.getItem(KEY)).toBe('mine');
    store.setItem(KEY, 'later');
    expect(local.map.get(KEY)).toBe('later');
  });

  it('is the browser in the website build', async () => {
    const data = memory();
    const { portal, local } = await portalWith({ portal: '', data, local: { [KEY]: 'site' } });
    expect(portal.progressStore()).toBe(local);
  });

  it('tells CrazyGames how far through the game the player is, only when it grows', async () => {
    const { portal, reports } = await portalWith();
    portal.reportProgress(0);
    portal.reportProgress(4);
    portal.reportProgress(4);
    portal.reportProgress(2);
    portal.reportProgress(100);
    expect(reports).toEqual([0, 4, 100]);
  });
});
