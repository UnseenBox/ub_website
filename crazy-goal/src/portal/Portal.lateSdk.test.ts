import { afterEach, describe, expect, it, vi } from 'vitest';

/** A fresh CrazyGames portal whose SDK finishes its init only when `arrive` is called. */
async function crazyGamesPortal() {
  const calls: string[] = [];
  let arrive: () => void = () => {};
  const initDone = new Promise<void>((resolve) => (arrive = resolve));
  const note = (name: string) => () => void calls.push(name);
  const sdk = {
    init: () => initDone,
    environment: 'local',
    game: {
      loadingStart: note('loadingStart'),
      loadingStop: note('loadingStop'),
      gameplayStart: note('gameplayStart'),
      gameplayStop: note('gameplayStop'),
    },
  };
  vi.stubEnv('VITE_PORTAL', 'crazygames');
  vi.stubGlobal('window', { CrazyGames: { SDK: sdk }, setTimeout, clearTimeout });
  vi.resetModules();
  const { portal } = await import('./Portal');
  return { portal, calls, arrive };
}

describe('play that starts by itself, as soon as loading is over', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('reaches an SDK that is ready, after loadingStop', async () => {
    const { portal, calls, arrive } = await crazyGamesPortal();
    portal.loadingStart();
    arrive();
    await portal.init();
    portal.loadingStop();
    portal.gameplayStart();
    expect(calls).toEqual(['loadingStart', 'loadingStop', 'gameplayStart']);
  });

  it('reaches an SDK that arrives later, after loadingStop', async () => {
    const { portal, calls, arrive } = await crazyGamesPortal();
    portal.loadingStart();
    const init = portal.init();
    portal.loadingStop();
    portal.gameplayStart();
    arrive();
    await init;
    expect(calls).toEqual(['loadingStart', 'loadingStop', 'gameplayStart']);
  });

  it('is held until loadingStop when a reload put the player straight back in a match', async () => {
    const { portal, calls, arrive } = await crazyGamesPortal();
    portal.loadingStart();
    arrive();
    await portal.init();
    portal.gameplayStart();
    portal.loadingStop();
    expect(calls).toEqual(['loadingStart', 'loadingStop', 'gameplayStart']);
  });
});
