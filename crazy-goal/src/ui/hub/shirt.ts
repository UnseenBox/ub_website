import type { Kit } from '../../../data/clubs';

/**
 * A football shirt drawn in code: the kit's shirt, its trim at the collar and sleeves, and the player's number in the
 * number colour. Used by the hub and the story card; no picture is loaded.
 */
export function shirtSvg(kit: Kit, num: number, size: number): string {
  return (
    `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" focusable="false">` +
    `<path d="M22 6L8 14 2 26l10 4 2 28h36l2-28 10-4-6-12-14-8c-1 4-9 4-10 0z" fill="${kit.shirt}" stroke="#0b1430" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M22 6c1 4 9 4 10 0" fill="none" stroke="${kit.trim}" stroke-width="3"/>` +
    `<path d="M2 26l10 4M62 26l-10 4" stroke="${kit.trim}" stroke-width="3" stroke-linecap="round"/>` +
    `<text x="32" y="46" text-anchor="middle" font-family="Bungee, sans-serif" font-size="18" fill="${kit.number}">${num}</text>` +
    `</svg>`
  );
}
