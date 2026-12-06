/**
 * Pictures for the free-kick controls. Plain SVG strings with no words in them.
 * Colours are the game's own (ink, sun).
 */

import { SNEAKY } from '../edition';
import { football, gem } from './Football';

const INK = '#1b2540';
const SUN = '#ffc83a';
const WHITE = '#ffffff';

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A little football, centred on x, y: the real ball, panels and all. In SNEAKY FLICK, the diamond. */
const ball = (x: number, y: number, r: number): string => (SNEAKY ? gem(x, y, r * 1.15) : football(x, y, r * 1.12));

const svg = (box: string, body: string, cls = ''): string => `<svg viewBox="${box}" class="${cls}" aria-hidden="true" focusable="false">${body}</svg>`;

/** Button icons, 48 x 48. */
export const ICON = {
  /** The ball rolling along the ground, with speed lines. */
  ground: svg(
    '0 0 48 48',
    `<path d="M5 41h38" stroke="${INK}" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="M4 25h9M2 31h11M5 37h8" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".5"/>` +
      ball(24, 30, 9) +
      `<path d="M35 30h9m-4-5 5 5-5 5" fill="none" stroke="${SUN}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
  /** The ball flying high over a defender. */
  air: svg(
    '0 0 48 48',
    `<path d="M5 42h38" stroke="${INK}" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>` +
      `<rect x="21" y="26" width="7" height="16" rx="3" fill="${INK}"/><circle cx="24.5" cy="23" r="3.6" fill="${INK}"/>` +
      `<path d="M5 38Q24-14 43 38" fill="none" stroke="${SUN}" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="1 6"/>` +
      ball(24, 8, 6.5),
  ),
  /** A finger tapping. */
  tap: svg(
    '0 0 48 48',
    `<circle cx="24" cy="24" r="9" fill="${WHITE}" stroke="${INK}" stroke-width="3.6"/>` +
      `<circle cx="24" cy="24" r="16" fill="none" stroke="${SUN}" stroke-width="3.4" stroke-dasharray="3 6" stroke-linecap="round"/>`,
  ),
};

/** A short sunlit arrow head at the end of a path, drawn from the last two points. */
export function arrowHead(x: number, y: number, fromX: number, fromY: number, size = 7): string {
  const a = Math.atan2(y - fromY, x - fromX);
  const p = (k: number): string => `${(x - Math.cos(a + k) * size).toFixed(1)} ${(y - Math.sin(a + k) * size).toFixed(1)}`;
  return `M${p(0.5)}L${x.toFixed(1)} ${y.toFixed(1)}L${p(-0.5)}`;
}

/**
 * The little curve in the bend control: shows where the ball will go, and a ball that runs along it.
 * Lofted, the line turns to dots with a shadow on the ground under it and the ball swells as it flies.
 */
export function bendGlyph(bend: number, air = false): string {
  const b = Math.max(-1, Math.min(1, bend));
  const sx = 40;
  const sy = 50;
  const ex = 40 + b * 18;
  const ey = 8;
  const cx = 40 - b * 30;
  const cy = 28;
  const d = `M${sx} ${sy}Q${cx} ${cy} ${ex} ${ey}`;
  // Tangent at the end of a quadratic points from the control point to the end.
  const head = arrowHead(ex, ey, cx, cy, 8);
  const line = air
    ? `<path d="${d}" transform="translate(0 5)" fill="none" stroke="${INK}" stroke-opacity=".4" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="${d}" fill="none" stroke="${SUN}" stroke-width="4.6" stroke-linecap="round" stroke-dasharray="0.1 9"/>`
    : `<path d="${d}" fill="none" stroke="${SUN}" stroke-width="5" stroke-linecap="round"/>`;
  const arrow = `<path d="${head}" fill="none" stroke="${SUN}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  const runner = reduced()
    ? ball(sx, sy, 5)
    : `<g><g>${ball(0, 0, 5.4)}${air ? '<animateTransform attributeName="transform" type="scale" values="0.75;1.45;0.75" dur="1.5s" repeatCount="indefinite"/>' : ''}</g>` +
      `<animateMotion dur="1.5s" repeatCount="indefinite" path="${d}"/></g>`;
  return line + arrow + runner;
}
