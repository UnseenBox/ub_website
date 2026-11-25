import { describe, expect, it } from 'vitest';
import { firstScreen, type SessionSnapshot } from './session';

describe('the first screen of a page load', () => {
  it('a brand-new player goes straight into play', () => expect(firstScreen(null, false)).toBe('play'));
  it('a returning player with no session sees the menu', () => expect(firstScreen(null, true)).toBe('menu'));
  it('a fresh player whose last screen was the menu still goes into play', () => expect(firstScreen({ screen: 'menu', level: 0 } as SessionSnapshot, false)).toBe('play'));
  it('a reload in a match goes back to the match', () => expect(firstScreen({ screen: 'pause', level: 3 } as SessionSnapshot, true)).toBe('game'));
  it('a reload on the level list stays there', () => expect(firstScreen({ screen: 'levels', level: 0 } as SessionSnapshot, true)).toBe('levels'));
});
