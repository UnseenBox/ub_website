import { describe, expect, it } from 'vitest';
import { onTurn, watchUpright, type BattleState, type MediaLike } from './portraitHold';

const state = (over: Partial<BattleState> = {}): BattleState => ({ over: false, paused: false, held: false, begun: false, ...over });

describe('a phone held upright', () => {
  it('holds the battle before its first wave', () => {
    expect(onTurn(true, state())).toBe('hold');
  });

  it('opens the pause menu when turned in the middle of a fight', () => {
    expect(onTurn(true, state({ begun: true }))).toBe('pause');
  });

  it('leaves alone a battle that is over or already behind another screen', () => {
    expect(onTurn(true, state({ over: true, begun: true }))).toBe('none');
    expect(onTurn(true, state({ paused: true, begun: true }))).toBe('none');
    expect(onTurn(true, state({ paused: true, held: true }))).toBe('none');
  });

  it('lets a held battle go once the phone is sideways, and nothing else', () => {
    expect(onTurn(false, state({ held: true, paused: true }))).toBe('release');
    expect(onTurn(false, state({ paused: true, begun: true }))).toBe('none');
    expect(onTurn(false, state())).toBe('none');
  });

  it('is watched through the same question the page’s rotate screen asks, until stopped', () => {
    const listeners = new Set<() => void>();
    const media: MediaLike & { matches: boolean } = {
      matches: true,
      addEventListener: (_t, fn) => { listeners.add(fn); },
      removeEventListener: (_t, fn) => { listeners.delete(fn); },
    };
    const seen: boolean[] = [];
    const watch = watchUpright(media, (up) => seen.push(up));
    expect(watch.upright).toBe(true);
    media.matches = false;
    listeners.forEach((fn) => fn());
    expect(watch.upright).toBe(false);
    watch.stop();
    expect(listeners.size).toBe(0);
    expect(seen).toEqual([false]);
  });
});
