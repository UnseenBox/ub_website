// Aiming while zoomed. The sights sit in the middle of the screen and the picture slides
// under them, so the two can never move apart: the hand (a mouse or a thumb) moves the point
// in the world being aimed at, and the camera is centred on it. Pure, so it is unit-tested.

import { VIEW } from './config';

export interface Pt { x: number; y: number }

/** The middle of the screen, where the camera rests and where zoomed sights are drawn. */
export const SIGHT_HOME: Pt = { x: VIEW.centerX, y: VIEW.height / 2 };

export interface Sights {
  zoom: number;
  /** 0 not zoomed, 1 fully zoomed. */
  blend: number;
  /** The point in the world the sights are on. */
  aim: Pt;
  /** Where on the screen the sights are drawn. */
  at: Pt;
}

const EASE = 12;
const SNAP = 0.002;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const inField = (p: Pt): Pt => ({ x: clamp(p.x, 0, VIEW.width), y: clamp(p.y, 0, VIEW.hudTop) });
/** How far zoomed sights go: past this there is only the inside of the bunker to look at. */
export const ZOOM_EDGE = { left: 80, right: VIEW.width - 80, top: 70, bottom: VIEW.hudTop } as const;
const inView = (p: Pt): Pt => ({ x: clamp(p.x, ZOOM_EDGE.left, ZOOM_EDGE.right), y: clamp(p.y, ZOOM_EDGE.top, ZOOM_EDGE.bottom) });

export class ZoomAim {
  private zoom = 1;
  private held = false;
  /** How far in the zoom was when it was last let go. */
  private peak = 1;
  private kept: Pt = { ...SIGHT_HOME };
  private last: Pt = { ...SIGHT_HOME };

  /** True while the zoom is asked for: the hand then moves the aim through `push`. */
  get holding(): boolean {
    return this.held;
  }

  /** The point the zoomed sights are on: where the hand belongs once the zoom is let go. */
  get resting(): Pt {
    return { ...this.kept };
  }

  /** The hand moved this far on the screen, in design pixels. */
  push(dx: number, dy: number): void {
    if (!this.held) return;
    this.kept = inView({ x: this.kept.x + dx / this.zoom, y: this.kept.y + dy / this.zoom });
  }

  /**
   * Moves the zoom one frame toward `want`. `top` is the gun's full magnification and `hand`
   * where the unzoomed sights would be.
   */
  step(dt: number, want: boolean, top: number, hand: Pt): Sights {
    const full = Math.max(1.001, top);
    if (want && !this.held) this.kept = inView(this.zoom > 1 ? this.last : hand);
    if (!want && this.held) this.peak = clamp((this.zoom - 1) / (full - 1), 0, 1);
    this.held = want;
    const target = want ? full : 1;
    this.zoom += (target - this.zoom) * Math.min(1, dt * EASE);
    if (Math.abs(this.zoom - target) < SNAP) this.zoom = target;
    const blend = clamp((this.zoom - 1) / (full - 1), 0, 1);
    // Zooming out, the aim travels from where it was zoomed to back to the hand.
    const share = want ? 1 : this.peak > 0 ? clamp(blend / this.peak, 0, 1) : 0;
    const aim = share > 0 ? { x: mix(hand.x, this.kept.x, share), y: mix(hand.y, this.kept.y, share) } : { ...hand };
    this.last = aim;
    const at = { x: mix(hand.x, SIGHT_HOME.x, blend), y: mix(hand.y, SIGHT_HOME.y, blend) };
    return { zoom: this.zoom, blend, aim, at };
  }
}

/**
 * One frame's picture: the aim after any jolt (a scream throws the sights about), where the
 * sights are drawn, and where the camera must be centred so that the two agree.
 */
export function frame(s: Sights, jolt: Pt): { aim: Pt; at: Pt; centre: Pt } {
  const aim = inField({ x: s.aim.x + jolt.x, y: s.aim.y + jolt.y });
  if (s.zoom === 1) return { aim, at: aim, centre: { ...SIGHT_HOME } };
  const at = {
    x: mix(s.at.x + (aim.x - s.aim.x), s.at.x, s.blend),
    y: mix(s.at.y + (aim.y - s.aim.y), s.at.y, s.blend),
  };
  return { aim, at, centre: { x: aim.x - (at.x - SIGHT_HOME.x) / s.zoom, y: aim.y - (at.y - SIGHT_HOME.y) / s.zoom } };
}

/** Where on the screen a camera centred on `centre` shows a world point. */
export function toScreen(p: Pt, zoom: number, centre: Pt): Pt {
  return { x: SIGHT_HOME.x + (p.x - centre.x) * zoom, y: SIGHT_HOME.y + (p.y - centre.y) * zoom };
}

/** The world point shown at a screen point by a camera centred on `centre`. */
export function toWorld(p: Pt, zoom: number, centre: Pt): Pt {
  return { x: centre.x + (p.x - SIGHT_HOME.x) / zoom, y: centre.y + (p.y - SIGHT_HOME.y) / zoom };
}
