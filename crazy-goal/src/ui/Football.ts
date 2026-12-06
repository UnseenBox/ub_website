/**
 * A real football for the HTML side of the game (kick controls, store, menus): shaded white leather,
 * a black pentagon in the middle with five more turning away round the rim, the seams between them,
 * a dark outline and a shine. Drawn on a 100-unit square; `football()` places and sizes it.
 */

import { SNEAKY } from '../edition';

const INK = '#1b2540';

const pentagon = (cx: number, cy: number, r: number, rot: number): string => {
  const pts: string[] = [];
  for (let i = 0; i < 5; i++) {
    const a = rot + (i * Math.PI * 2) / 5;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
};

const UP = -Math.PI / 2;
const polar = (r: number, a: number): string => `${(50 + Math.cos(a) * r).toFixed(2)},${(50 + Math.sin(a) * r).toFixed(2)}`;

/** The ball's parts on the 100-unit square, built once. */
const BODY = (() => {
  const centre = pentagon(50, 50, 17, UP);
  let rim = '';
  let seams = '';
  for (let k = 0; k < 5; k++) {
    const a = UP + Math.PI / 5 + (k * Math.PI * 2) / 5;
    // Patches turning away over the edge: centred on the rim, so the outline cuts them.
    rim += pentagon(50 + Math.cos(a) * 51, 50 + Math.sin(a) * 51, 15, a + Math.PI);
    // Seams: out from each corner of the middle patch, then forking to the patches either side.
    const v = UP + (k * Math.PI * 2) / 5;
    seams += `M${polar(17, v)}L${polar(30, v)}M${polar(30, v)}L${polar(37, v - 0.42)}M${polar(30, v)}L${polar(37, v + 0.42)}`;
  }
  return { centre, rim, seams };
})();

/** Leather and panel colours: the classic ball is white with dark panels; the skins bring their own. */
export interface BallColours {
  base: string;
  patch: string;
}

const CLASSIC: BallColours = { base: '#ffffff', patch: INK };

/** Every ball gets ids of its own: a copy on a hidden screen must not take the shading away from one on show. */
let made = 0;

/** The ball as SVG markup, centred on (cx, cy) with radius r. */
export function football(cx: number, cy: number, r: number, colours: BallColours = CLASSIC): string {
  const s = r / 50;
  const id = `kb${(made++).toString(36)}`;
  const leather = `${id}-l`;
  const clip = `${id}-c`;
  return (
    `<g transform="translate(${(cx - r).toFixed(2)} ${(cy - r).toFixed(2)}) scale(${s.toFixed(4)})">` +
    `<defs><radialGradient id="${leather}" cx="0.38" cy="0.32" r="0.75"><stop offset="0" stop-color="#ffffff"/><stop offset="0.4" stop-color="${colours.base}"/><stop offset="1" stop-color="${colours.base}"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></radialGradient>` +
    `<radialGradient id="${leather}-shade" cx="0.38" cy="0.32" r="0.8"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0b1022" stop-opacity=".35"/></radialGradient>` +
    `<clipPath id="${clip}"><circle cx="50" cy="50" r="46"/></clipPath></defs>` +
    `<circle cx="50" cy="50" r="46" fill="url(#${leather})"/>` +
    `<g clip-path="url(#${clip})"><path d="${BODY.seams}" fill="none" stroke="${INK}" stroke-opacity=".45" stroke-width="2.4" stroke-linecap="round"/>` +
    `<path d="${BODY.rim}" fill="${colours.patch}" stroke="${INK}" stroke-width="2"/></g>` +
    `<path d="${BODY.centre}" fill="${colours.patch}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
    `<circle cx="50" cy="50" r="46" fill="url(#${leather}-shade)"/>` +
    `<circle cx="50" cy="50" r="46" fill="none" stroke="${INK}" stroke-width="6"/>` +
    `<ellipse cx="33" cy="29" rx="12" ry="6.5" transform="rotate(-35 33 29)" fill="#fff" opacity=".8"/>` +
    `</g>`
  );
}

/** A whole SVG of just the ball. */
export const footballSvg = (className = '', colours?: BallColours): string =>
  `<svg viewBox="0 0 100 100" class="${className}" aria-hidden="true" focusable="false">${football(50, 50, 50, colours)}</svg>`;

/** The ball as a data URL, for CSS backgrounds such as a slider's knob. */
export const footballUrl = (): string =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${SNEAKY ? gem(50, 50, 50) : football(50, 50, 50)}</svg>`)}")`;

/**
 * SNEAKY FLICK's loot in a control, where the football game has its ball: a cut diamond seen from above, centred on
 * cx, cy, radius r.
 */
export function gem(cx: number, cy: number, r: number): string {
  const pts = (k: number, turn: number): string =>
    Array.from({ length: 8 }, (_, i) => {
      const a = turn + (i * Math.PI) / 4;
      return `${(cx + Math.cos(a) * r * k).toFixed(2)},${(cy + Math.sin(a) * r * k).toFixed(2)}`;
    }).join(' ');
  const w = Math.max(1, r * 0.12);
  const facet = (i: number): string => {
    const a0 = Math.PI / 8 + (i * Math.PI) / 4;
    const a1 = a0 + Math.PI / 4;
    const am = (a0 + a1) / 2;
    const p = (a: number, k: number): string => `${(cx + Math.cos(a) * r * k).toFixed(2)},${(cy + Math.sin(a) * r * k).toFixed(2)}`;
    const light = Math.cos(am + Math.PI * 0.75) > 0;
    return `<polygon points="${p(a0, 0.92)} ${p(a1, 0.92)} ${p(am, 0.5)}" fill="${light ? '#e9fdff' : '#1d7fa8'}" fill-opacity="${light ? 0.6 : 0.45}"/>`;
  };
  return (
    `<polygon points="${pts(0.92, Math.PI / 8)}" fill="#6fd8f0" stroke="#141826" stroke-width="${w.toFixed(2)}" stroke-linejoin="round"/>` +
    Array.from({ length: 8 }, (_, i) => facet(i)).join('') +
    `<polygon points="${pts(0.5, Math.PI / 4)}" fill="#c8f6ff" stroke="#2a8fb5" stroke-opacity=".7" stroke-width="${(w * 0.4).toFixed(2)}"/>` +
    `<circle cx="${(cx - r * 0.3).toFixed(2)}" cy="${(cy - r * 0.35).toFixed(2)}" r="${(r * 0.1).toFixed(2)}" fill="#ffffff"/>`
  );
}
