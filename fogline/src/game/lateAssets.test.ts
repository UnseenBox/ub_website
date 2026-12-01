import { describe, expect, it } from 'vitest';
import { deferImages, lateReady, lateWaiting, startLate, whenLate } from './lateAssets';

describe('pictures that wait until play has begun', () => {
  it('has nothing to wait for when nothing was put off', async () => {
    deferImages([], () => undefined);
    await lateReady();
  });

  it('brings in everything put off, once, then tells whoever was waiting', async () => {
    const loaded: string[] = [];
    const told: string[] = [];
    deferImages([{ key: 'a', url: 'a.webp' }, { key: 'b', url: 'b.webp' }], () => told.push('built'));
    const load = async (item: { key: string }): Promise<void> => { loaded.push(item.key); };
    const first = startLate(load);
    const again = startLate(load);
    expect(again).toBe(first);
    await first;
    expect(loaded).toEqual(['a', 'b']);
    expect(told).toEqual(['built']);
    await lateReady();
    expect(loaded).toHaveLength(2);
  });

  it('asking for them early brings them in at once', async () => {
    const loaded: string[] = [];
    deferImages([{ key: 'c', url: 'c.webp' }], () => undefined);
    await lateReady(async (item) => { loaded.push(item.key); });
    expect(loaded).toEqual(['c']);
  });

  it('lets what depends on them go at once when nothing is waiting, and waits otherwise', async () => {
    deferImages([], () => undefined);
    let ran = 0;
    whenLate(() => { ran++; });
    expect(ran).toBe(1);
    deferImages([{ key: 'z', url: 'z.webp' }], () => undefined);
    expect(lateWaiting()).toBe(true);
    whenLate(() => { ran++; });
    expect(ran).toBe(1);
    await startLate(async () => undefined);
    expect(ran).toBe(2);
    expect(lateWaiting()).toBe(false);
  });

  it('carries on when one picture will not come', async () => {
    const told: string[] = [];
    deferImages([{ key: 'x', url: 'x.webp' }, { key: 'y', url: 'y.webp' }], () => told.push('built'));
    await startLate(async (item) => { if (item.key === 'x') throw new Error('offline'); });
    expect(told).toEqual(['built']);
  });
});
