import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { completionPercent } from '../systems/Campaign';
import { PROFILE_KEY, ProfileStore, defaultProfile, parseProfile, type KeyValueStore } from '../systems/Profile';
import { MISSIONS } from '../data/missions';
import { Portal, type CrazySdk } from './Portal';
import { EARLY_BOOT } from './earlyBoot';
import { deviceKind, isDesktop, isHandheld, setDeviceKind } from './flags';
import { moveSpot } from './mouseLock';

class MemoryStore implements KeyValueStore {
  readonly map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

function sdkFor(device: string) {
  const calls: unknown[][] = [];
  const log = (name: string) => (...args: unknown[]) => { calls.push([name, ...args]); };
  const sdk: CrazySdk = {
    environment: 'local',
    init: async () => undefined,
    game: {
      loadingStart: log('loadingStart'), loadingStop: log('loadingStop'), gameplayStart: log('gameplayStart'),
      gameplayStop: log('gameplayStop'), happytime: log('happytime'), reportGameCompletedPercentage: log('completed'),
      setGameContext: log('context'), clearGameContext: log('clear'),
    },
    ad: { requestAd: log('ad') },
    user: { systemInfo: { device: { type: device } } },
  };
  return { sdk, calls };
}

describe('the CrazyGames build', () => {
  beforeEach(() => {
    (globalThis as unknown as { window: unknown }).window = globalThis;
  });
  afterEach(() => {
    vi.useRealTimers();
    setDeviceKind(null);
    delete (globalThis as unknown as { CrazyGames?: unknown }).CrazyGames;
    delete (globalThis as unknown as { __fogSdk?: unknown }).__fogSdk;
  });

  it('takes the portal’s word on the device over the touch screen', async () => {
    const { sdk } = sdkFor('desktop');
    await new Portal({ portal: 'crazygames', adsOn: false }).debugAttach(sdk, false);
    expect(deviceKind()).toBe('desktop');
    expect(isDesktop()).toBe(true);
    expect(isHandheld()).toBe(false);
    setDeviceKind('tablet');
    expect(isHandheld()).toBe(true);
    setDeviceKind('toaster');
    expect(deviceKind()).toBeNull();
  });

  it('waits for the SDK, but not for ever', async () => {
    vi.useFakeTimers();
    const portal = new Portal({ portal: 'crazygames', adsOn: false });
    let done = false;
    void portal.settled(5000).then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(4999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(done).toBe(true);
    // elsewhere there is nothing to wait for
    await new Portal({ portal: '', adsOn: false }).settled(5000);
  });

  it('reports progress and context, replaying progress sent before the SDK was ready', async () => {
    const { sdk, calls } = sdkFor('desktop');
    const portal = new Portal({ portal: 'crazygames', adsOn: false });
    portal.reportCompleted(12.4);
    await portal.debugAttach(sdk, false);
    portal.reportCompleted(140);
    portal.context({ mission: 'a1m1' });
    portal.context(null);
    expect(calls.filter((c) => c[0] === 'completed')).toEqual([['completed', 12], ['completed', 100]]);
    expect(calls).toContainEqual(['context', { mission: 'a1m1' }]);
    expect(calls).toContainEqual(['clear']);
    expect(portal.rewardReady).toBe(false);
  });

  /** The page runs the early script as soon as the SDK is in, before the game has downloaded. */
  const runEarly = (sdk: CrazySdk): Promise<boolean> | undefined => {
    const win: { CrazyGames: { SDK: CrazySdk }; __fogSdk?: Promise<boolean> } = { CrazyGames: { SDK: sdk } };
    new Function('window', EARLY_BOOT)(win);
    (globalThis as unknown as { __fogSdk?: Promise<boolean> }).__fogSdk = win.__fogSdk;
    return win.__fogSdk;
  };
  const loading = (calls: unknown[][]) => calls.map((c) => c[0]).filter((n) => String(n).startsWith('loading'));

  it('reports loading from the page, before the game script arrives', async () => {
    const { sdk, calls } = sdkFor('desktop');
    expect(await runEarly(sdk)).toBe(true);
    expect(loading(calls)).toEqual(['loadingStart']);
  });

  it('starts the SDK once and reports loading once when the page got there first', async () => {
    const { sdk, calls } = sdkFor('desktop');
    let inits = 0;
    sdk.init = async () => { inits++; };
    await runEarly(sdk);
    const portal = new Portal({ portal: 'crazygames', adsOn: false });
    await portal.debugAttach(sdk, false);
    portal.loadingStart();
    portal.loadingStop();
    expect(inits).toBe(1);
    expect(loading(calls)).toEqual(['loadingStart', 'loadingStop']);
  });

  it('still closes the early loading report when the game finished before it attached', async () => {
    const { sdk, calls } = sdkFor('desktop');
    await runEarly(sdk);
    const portal = new Portal({ portal: 'crazygames', adsOn: false });
    portal.loadingStart();
    portal.loadingStop();
    await portal.debugAttach(sdk, false);
    expect(loading(calls)).toEqual(['loadingStart', 'loadingStop']);
  });

  it('does the whole start itself when the page’s attempt failed', async () => {
    const { sdk, calls } = sdkFor('desktop');
    let inits = 0;
    sdk.init = async () => { if (++inits === 1) throw new Error('offline'); };
    await runEarly(sdk)!.catch(() => undefined);
    const portal = new Portal({ portal: 'crazygames', adsOn: false });
    portal.loadingStart();
    await portal.debugAttach(sdk, false);
    expect(inits).toBe(2);
    expect(loading(calls)).toEqual(['loadingStart']);
  });

  it('says nothing early outside CrazyGames’ own environments', async () => {
    const { sdk, calls } = sdkFor('desktop');
    (sdk as { environment: string }).environment = 'disabled';
    expect(await runEarly(sdk)).toBe(false);
    expect(loading(calls)).toEqual([]);
  });

  it('counts the campaign from 0 to 100', () => {
    const p = defaultProfile();
    expect(completionPercent(p)).toBe(0);
    for (const m of MISSIONS) p.missions[m.id] = { plays: 1, wins: 1, stars: 1, bestKills: 0 } as never;
    expect(completionPercent(p)).toBe(100);
  });

  it('moves the save into the portal’s store and drops the local copy', () => {
    const local = new MemoryStore(), cloud = new MemoryStore();
    const before = new ProfileStore(() => local);
    before.update((d) => { d.supplies = 321; });
    const store = new ProfileStore(() => local);
    store.moveTo(cloud);
    expect(parseProfile(cloud.getItem(PROFILE_KEY))!.supplies).toBe(321);
    expect(local.getItem(PROFILE_KEY)).toBeNull();
    store.update((d) => { d.supplies = 400; });
    expect(local.getItem(PROFILE_KEY)).toBeNull();
    expect(parseProfile(cloud.getItem(PROFILE_KEY))!.supplies).toBe(400);
  });

  it('lets the account’s save win over whatever the browser kept', () => {
    const local = new MemoryStore(), cloud = new MemoryStore();
    new ProfileStore(() => local).update((d) => { d.supplies = 999; });
    const account = defaultProfile();
    account.supplies = 5;
    cloud.setItem(PROFILE_KEY, JSON.stringify(account));
    const store = new ProfileStore(() => local);
    store.moveTo(cloud);
    expect(store.get().supplies).toBe(5);
  });

  it('keeps the local copy when the portal’s store will not take the save', () => {
    const local = new MemoryStore();
    new ProfileStore(() => local).update((d) => { d.supplies = 77; });
    const disabled: KeyValueStore = {
      getItem: () => { throw new Error('dataModuleDisabled'); },
      setItem: () => { throw new Error('dataModuleDisabled'); },
    };
    const store = new ProfileStore(() => local);
    store.moveTo(disabled);
    store.update((d) => { d.supplies += 1; });
    expect(parseProfile(local.getItem(PROFILE_KEY))!.supplies).toBe(78);
  });

  it('keeps a locked mouse on the canvas', () => {
    expect(moveSpot({ x: 100, y: 100 }, 10, -5, 2, 1280, 720)).toEqual({ x: 120, y: 90 });
    expect(moveSpot({ x: 5, y: 700 }, -500, 500, 1, 1280, 720)).toEqual({ x: 0, y: 720 });
  });
});
