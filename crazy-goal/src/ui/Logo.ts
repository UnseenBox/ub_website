import { football } from './Football';
import { uniqueIds } from './GameIcons';

/**
 * The BOLA KINGS wordmark as a vector, so it is sharp at any size on any screen: BOLA in gold with the ball for its O,
 * a crown on the ball, and KINGS in pink under it, every letter with a solid 3D edge. Drawn in Bungee (bundled with
 * the game). The loading screen in index.html holds a copy of this drawing.
 */

const FACE = `font-family="'Bungee', 'Arial Black', sans-serif" font-weight="400"`;

/** Letters squeezed to exactly `width`, so they sit the same whatever font has arrived: deep edge, mid edge, face. */
function word(text: string, x: number, y: number, size: number, width: number, grad: string, mid: string, deep: string): string {
  const t = (dx: number, dy: number, fill: string): string =>
    `<text x="${x + dx}" y="${y + dy}" font-size="${size}" textLength="${width}" lengthAdjust="spacingAndGlyphs" ${FACE} fill="${fill}">${text}</text>`;
  return t(5, 9, deep) + t(3, 5, mid) + t(0, 0, `url(#${grad})`);
}

const gold = (text: string, x: number, width: number): string => word(text, x, 170, 118, width, 'lg-gold', '#c97f0a', '#6b3c00');

/** A five-pointed star centred on (cx, cy). */
function star(cx: number, cy: number, r: number): string {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const reach = i % 2 ? r * 0.45 : r;
    return `${(cx + Math.cos(a) * reach).toFixed(1)},${(cy + Math.sin(a) * reach).toFixed(1)}`;
  });
  return `<polygon points="${points.join(' ')}" fill="url(#lg-gold)" stroke="#8a4d00" stroke-width="3" stroke-linejoin="round"/>`;
}

/** The king's crown, three points with a jewel on each, resting a little askew on the ball. */
const CROWN =
  `<g data-part="crown" transform="translate(135 62) rotate(-11)" stroke="#7a4300" stroke-width="5" stroke-linejoin="round">` +
  `<path d="M-48 24 L-57 -26 L-24 -2 L0 -42 L24 -2 L57 -26 L48 24 Z" fill="url(#lg-gold)"/>` +
  `<rect x="-50" y="19" width="100" height="17" rx="6" fill="url(#lg-gold)"/>` +
  `<circle cx="-57" cy="-28" r="8" fill="#ff1f5e"/><circle cx="0" cy="-44" r="9" fill="#5b9bff"/><circle cx="57" cy="-28" r="8" fill="#ff1f5e"/>` +
  `<circle cx="0" cy="27" r="5" fill="#ff1f5e" stroke-width="3"/>` +
  `</g>`;

export function logoSvg(className = ''): string {
  return uniqueIds(
    `<svg class="${className}" viewBox="0 0 364 300" role="img" aria-label="Bola Kings" focusable="false">` +
    `<defs>` +
    `<linearGradient id="lg-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff38a"/><stop offset="0.5" stop-color="#ffc83a"/><stop offset="1" stop-color="#f09a0c"/></linearGradient>` +
    `<linearGradient id="lg-pink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7aa6"/><stop offset="0.55" stop-color="#ff1f5e"/><stop offset="1" stop-color="#e0104c"/></linearGradient>` +
    `</defs>` +
    star(64, 40, 15) +
    star(268, 38, 23) +
    gold('B', 18, 82) +
    // The ball sits where the O would be, with its shadow on the ground.
    `<ellipse cx="142" cy="176" rx="36" ry="5" fill="#050a1c" opacity=".35"/>` +
    football(142, 128, 43) +
    gold('LA', 188, 158) +
    CROWN +
    word('KINGS', 17, 280, 106, 328, 'lg-pink', '#b8123f', '#6e0a26') +
    `</svg>`
  );
}
