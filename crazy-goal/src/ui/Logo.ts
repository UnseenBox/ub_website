import { football } from './Football';
import { uniqueIds } from './GameIcons';

/**
 * The BOLA wordmark as a vector, so it is sharp at any size on any screen: gold letters with a solid 3D edge under
 * them, the ball for the O, a streak of light flying up to a star (the dream of the career) and a pink swoosh under
 * it all. Drawn in Bungee (bundled with the game). The loading screen in index.html holds a copy of this drawing.
 */

const FACE = `font-family="'Bungee', 'Arial Black', sans-serif" font-weight="400"`;

/** Letters squeezed to exactly `width`, so they sit the same whatever font has arrived: deep edge, mid edge, face. */
function word(text: string, x: number, width: number): string {
  const t = (dx: number, dy: number, fill: string): string =>
    `<text x="${x + dx}" y="${236 + dy}" font-size="128" textLength="${width}" lengthAdjust="spacingAndGlyphs" ${FACE} fill="${fill}">${text}</text>`;
  return t(5, 10, '#6b3c00') + t(3, 5, '#c97f0a') + t(0, 0, 'url(#lg-gold)');
}

/** A five-pointed star centred on (cx, cy). */
function star(cx: number, cy: number, r: number): string {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const reach = i % 2 ? r * 0.45 : r;
    return `${(cx + Math.cos(a) * reach).toFixed(1)},${(cy + Math.sin(a) * reach).toFixed(1)}`;
  });
  return `<polygon points="${points.join(' ')}" fill="url(#lg-gold)" stroke="#8a4d00" stroke-width="3" stroke-linejoin="round"/>`;
}

export function logoSvg(className = ''): string {
  return uniqueIds(
    `<svg class="${className}" viewBox="0 0 364 300" role="img" aria-label="Bola" focusable="false">` +
    `<defs>` +
    `<linearGradient id="lg-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff38a"/><stop offset="0.5" stop-color="#ffc83a"/><stop offset="1" stop-color="#f09a0c"/></linearGradient>` +
    `<linearGradient id="lg-trail" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#5b9bff" stop-opacity="0"/><stop offset="1" stop-color="#cfe6ff"/></linearGradient>` +
    `</defs>` +
    `<path d="M22 126 C82 52 180 28 282 56" fill="none" stroke="url(#lg-trail)" stroke-width="18" stroke-linecap="round"/>` +
    star(306, 62, 34) +
    star(96, 44, 14) +
    word('B', 6, 86) +
    // The ball sits where the O would be, with its shadow on the ground.
    `<ellipse cx="140" cy="244" rx="40" ry="6" fill="#050a1c" opacity=".35"/>` +
    football(140, 192, 48) +
    word('LA', 188, 168) +
    `<path d="M34 272 Q180 300 332 264" fill="none" stroke="#ff1f5e" stroke-width="12" stroke-linecap="round"/>` +
    `</svg>`
  );
}
