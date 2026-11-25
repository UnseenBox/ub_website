import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

describe('the first gameplayStart', () => {
  it('is announced once, whatever later pauses and restarts do', async () => {
    vi.stubGlobal('window', { setTimeout: () => 0 });
    const { portal } = await import('./Portal');
    const first = vi.fn();
    portal.onFirstGameplayStart(first);
    expect(first).not.toHaveBeenCalled();
    portal.gameplayStart();
    expect(first).toHaveBeenCalledTimes(1);
    portal.gameplayStop();
    portal.gameplayStart();
    expect(first).toHaveBeenCalledTimes(1);
  });
});
