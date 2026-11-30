import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { holdsKey, scrollsInside } from './pageGuard';

describe('the page around the game', () => {
  it('does not scroll on the arrow keys or space when nothing in the game wants them', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']) {
      expect(holdsKey(key, { tagName: 'BODY' })).toBe(true);
      expect(holdsKey(key, { tagName: 'CANVAS' })).toBe(true);
    }
    // A slider, a button or a list keeps its keys.
    expect(holdsKey('ArrowLeft', { tagName: 'INPUT' })).toBe(false);
    expect(holdsKey(' ', { tagName: 'BUTTON' })).toBe(false);
    expect(holdsKey('p', { tagName: 'BODY' })).toBe(false);
  });

  it('lets the wheel move a list that can scroll that way, and nothing else', () => {
    const node = (scrollTop: number, scrollHeight: number, overflow: string, parent: object | null = null) => ({ scrollTop, scrollHeight, clientHeight: 100, overflow, parentElement: parent });
    const styleOf = (n: unknown) => (n as { overflow: string }).overflow;
    const list = node(0, 300, 'auto');
    expect(scrollsInside(node(0, 100, 'visible', list) as never, 40, styleOf)).toBe(true);
    // Already at the top: scrolling up would move the page instead.
    expect(scrollsInside(list as never, -40, styleOf)).toBe(false);
    expect(scrollsInside(node(200, 300, 'auto') as never, 40, styleOf)).toBe(false);
    expect(scrollsInside(node(0, 300, 'hidden') as never, 40, styleOf)).toBe(false);
    expect(scrollsInside(null, 40, styleOf)).toBe(false);
  });

  it('keeps clear of notches with the margins CrazyGames gives the game', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []));
    const bare = [...files('src'), 'index.html'].filter((f) => /(?<!var\(--safe-area-inset-(?:top|right|bottom|left), )env\(safe-area-inset/.test(readFileSync(f, 'utf8')));
    expect(bare).toEqual([]);
  });
});
