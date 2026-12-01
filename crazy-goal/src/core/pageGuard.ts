/**
 * The page around the game (a portal's frame) must not scroll or open menus under the player's hand: CrazyGames asks
 * games to hold the wheel, the arrow keys, space and the right-click menu.
 */

const SCROLL_KEYS: ReadonlySet<string> = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);

/** A key that would scroll the page: held only when nothing in the game wants it (a slider and a button keep theirs). */
export const holdsKey = (key: string, target: { tagName?: string } | null): boolean => SCROLL_KEYS.has(key) && ['HTML', 'BODY', 'CANVAS'].includes(target?.tagName ?? 'BODY');

interface Scroller {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  parentElement: unknown;
}

/** True when a list under the pointer can still scroll the way the wheel turns. */
export function scrollsInside<T extends Scroller>(from: T | null, deltaY: number, overflowOf: (node: T) => string): boolean {
  for (let node = from; node; node = node.parentElement as T | null) {
    if (node.scrollHeight <= node.clientHeight || !/auto|scroll/.test(overflowOf(node))) continue;
    if (deltaY < 0 ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight) return true;
  }
  return false;
}

export function guardPage(): void {
  window.addEventListener(
    'wheel',
    (e) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (!scrollsInside(target, e.deltaY, (node) => getComputedStyle(node).overflowY)) e.preventDefault();
    },
    { passive: false },
  );
  window.addEventListener('keydown', (e) => {
    if (holdsKey(e.key, e.target instanceof HTMLElement ? e.target : null)) e.preventDefault();
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
}
