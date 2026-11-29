import { clamp, damp, easeOutCubic, lerp } from '../core/math';

export interface ViewRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A world rectangle that must always be on screen. */
export interface Frame {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/**
 * A pitch bigger than the screen: the camera keeps one fixed scale (so the same finger pull is the same kick at
 * every zoom) and slides over `bounds`. `landscape` / `portrait` is the world area the view should hold.
 */
export interface Follow {
  bounds: ViewRect;
  landscape: { w: number; h: number };
  portrait: { w: number; h: number };
}

/** The frame sizes of the whole-pitch camera: pulls are converted at the scale that camera would have. */
export interface PullFrames {
  landscape: { w: number; h: number };
  portrait: { w: number; h: number };
}

/** Per second, how fast the view closes on its target while following. */
const FOLLOW_DAMPING = 5;

/** Below this width-to-height ratio the window counts as portrait. */
export const PORTRAIT_ASPECT = 0.85;

const ZOOM_MAX = 0.24;
const SHAKE_PIXELS = 26;
const KICK_STIFFNESS = 260;
const KICK_DAMPING = 24;
/** Extra zoom from an impact, at most this much. Decays far faster than a goal zoom. */
const PUNCH_MAX = 0.22;

/**
 * Fixed camera that fits the level to any window without distorting it, plus the small
 * movements that sell an impact: trauma-based shake, a spring "kick", and a zoom towards a point.
 */
export class Camera {
  /** CSS pixel size of the canvas, and the backing-store ratio. */
  width = 1;
  height = 1;
  dpr = 1;
  /** CSS pixels per world unit at zoom 1. */
  scale = 1;
  portrait = false;
  /** World rectangle visible at rest. */
  readonly visible: ViewRect = { x: 0, y: 0, w: 1600, h: 900 };
  /**
   * How much to enlarge HUD text so it stays legible when the level is drawn small (phones).
   * 1 on a desktop-sized window.
   */
  hudScale = 1;
  /** 1 for full shake, lower for the reduced-motion setting. */
  shakeScale = 1;

  private landscape: Frame = { cx: 800, cy: 450, w: 1600, h: 900 };
  private portraitFrame: Frame = { cx: 800, cy: 450, w: 900, h: 1600 };
  /** Portrait only: CSS pixels the controls need above and below the level, as a function of the window height. */
  private portraitPad: ((height: number) => { top: number; bottom: number }) | null = null;
  private follow: Follow | null = null;
  private pullFrames: PullFrames | null = null;
  /** CSS pixels per world unit used to turn a finger pull into a kick; the same on every pitch tier. */
  pullScale = 1;
  /** World rectangle between the strips the controls take; arrows and the like belong in here. */
  readonly room: ViewRect = { x: 0, y: 0, w: 1600, h: 900 };
  private padTop = 0;
  private padBottom = 0;
  private followX = 800;
  private followY = 450;
  private targetX = 800;
  private targetY = 450;
  /** Window centre minus frame centre, for the strips the controls take on a phone. */
  private shiftY = 0;
  private panFromX = 0;
  private panFromY = 0;
  private panDur = 0;
  private panT = 0;
  private isPanning = false;
  private baseX = 800;
  private baseY = 450;
  private zoomAmount = 0;
  private zoomTarget = 0;
  private focusX = 0;
  private focusY = 0;
  private lookX = 0;
  private lookY = 0;
  private trauma = 0;
  private shakeX = 0;
  private shakeY = 0;
  private roll = 0;
  private kickX = 0;
  private kickY = 0;
  private kickVX = 0;
  private kickVY = 0;
  private punch = 0;
  private punchX = 0;
  private punchY = 0;
  private clock = 0;

  /** Result of the last `toWorld` call. */
  worldX = 0;
  worldY = 0;

  /** The level decides what has to fit: one frame with the HUD beside the pitch, one with it above. */
  setFrames(landscape: Frame, portrait: Frame, pad?: (height: number) => { top: number; bottom: number }): void {
    this.landscape = landscape;
    this.portraitFrame = portrait;
    this.portraitPad = pad ?? null;
    this.resize(this.width, this.height, this.dpr);
  }

  /** Null goes back to `setFrames`. With a follow the scale is set in `resize` and never changes afterwards. */
  setFollow(follow: Follow | null, pad?: (height: number) => { top: number; bottom: number }, pull?: PullFrames): void {
    this.follow = follow;
    this.portraitPad = follow ? pad ?? null : this.portraitPad;
    this.pullFrames = follow ? pull ?? null : null;
    this.isPanning = false;
    this.resize(this.width, this.height, this.dpr);
  }

  get following(): boolean {
    return this.follow !== null;
  }

  /** The world rectangle the view slides over, or null when the camera is fixed. */
  get followBounds(): ViewRect | null {
    return this.follow ? this.follow.bounds : null;
  }

  get panning(): boolean {
    return this.isPanning;
  }

  /** Where the view should be centred (world units). */
  focus(x: number, y: number): void {
    this.targetX = x;
    this.targetY = y;
  }

  /** Jumps to the focus. */
  snap(): void {
    this.isPanning = false;
    this.followX = this.clampedX(this.targetX);
    this.followY = this.clampedY(this.targetY + this.shiftY);
    this.syncFollow();
  }

  /** Starts a slow slide from a world point to wherever the focus is. */
  pan(fromX: number, fromY: number, seconds: number): void {
    if (!this.follow) return;
    this.panFromX = fromX;
    this.panFromY = fromY;
    this.panDur = Math.max(0.001, seconds);
    this.panT = 0;
    this.isPanning = true;
    this.followX = this.clampedX(fromX);
    this.followY = this.clampedY(fromY + this.shiftY);
    this.syncFollow();
  }

  skipPan(): void {
    if (!this.isPanning) return;
    this.isPanning = false;
    this.snap();
  }

  private clampedX(x: number): number {
    const b = this.follow!.bounds;
    const half = this.visible.w / 2;
    return b.w <= this.visible.w ? b.x + b.w / 2 : clamp(x, b.x + half, b.x + b.w - half);
  }

  private clampedY(y: number): number {
    const b = this.follow!.bounds;
    const half = this.visible.h / 2;
    return b.h <= this.visible.h ? b.y + b.h / 2 : clamp(y, b.y + half, b.y + b.h - half);
  }

  /** Puts the visible rectangle and the base point where the follow position says. */
  private syncFollow(): void {
    this.baseX = this.followX;
    this.baseY = this.followY;
    this.visible.x = this.followX - this.visible.w / 2;
    this.visible.y = this.followY - this.visible.h / 2;
    this.syncRoom();
  }

  /** The room between the control strips lies where the visible rectangle does. */
  private syncRoom(): void {
    this.room.x = this.visible.x;
    this.room.w = this.visible.w;
    this.room.y = this.visible.y + this.padTop / this.scale;
    this.room.h = this.visible.h - (this.padTop + this.padBottom) / this.scale;
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = dpr;
    this.portrait = this.width / this.height < PORTRAIT_ASPECT;
    const frame: { w: number; h: number; cx?: number; cy?: number } = this.follow ? (this.portrait ? this.follow.portrait : this.follow.landscape) : this.portrait ? this.portraitFrame : this.landscape;
    // The controls sit in strips above and below the level; the level is fitted into what is left between them.
    const pads = this.portrait && this.portraitPad ? this.portraitPad(this.height) : { top: 0, bottom: 0 };
    const roomH = Math.max(1, this.height - pads.top - pads.bottom);
    this.scale = Math.min(this.width / frame.w, roomH / frame.h);
    this.hudScale = this.portrait ? clamp(0.78 / this.scale, 1, 1.7) : clamp(0.72 / this.scale, 1, 1.2);
    const ref = this.pullFrames ? (this.portrait ? this.pullFrames.portrait : this.pullFrames.landscape) : null;
    this.pullScale = ref ? Math.min(this.width / ref.w, roomH / ref.h) : this.scale;
    this.padTop = pads.top;
    this.padBottom = pads.bottom;
    if (this.follow) {
      this.shiftY = (this.height / 2 - (pads.top + roomH / 2)) / this.scale;
      this.visible.w = this.width / this.scale;
      this.visible.h = this.height / this.scale;
      this.snap();
      return;
    }
    this.baseX = frame.cx ?? 0;
    // The frame's centre sits in the middle of the room between the strips, not of the window.
    this.baseY = (frame.cy ?? 0) + (this.height / 2 - (pads.top + roomH / 2)) / this.scale;
    const v = this.visible;
    v.w = this.width / this.scale;
    v.h = this.height / this.scale;
    v.x = this.baseX - v.w / 2;
    v.y = this.baseY - v.h / 2;
    this.syncRoom();
  }

  /** 0 to 1. Shake grows with the square of trauma, so small hits barely register. */
  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** A shove in world units that springs back. */
  kick(x: number, y: number): void {
    this.kickVX += x * 60;
    this.kickVY += y * 60;
  }

  zoomTo(x: number, y: number, amount: number): void {
    this.focusX = x;
    this.focusY = y;
    this.zoomTarget = amount;
  }

  /** A quick punch of zoom at the point of contact, gone almost as soon as it lands. */
  punchZoom(amount: number, x: number, y: number): void {
    this.punch = Math.min(PUNCH_MAX, this.punch + amount);
    this.punchX = x;
    this.punchY = y;
  }

  zoomOut(): void {
    this.zoomTarget = 0;
    this.punch = 0;
  }

  /** `lookX, lookY` is a world point to lean towards slightly (the ball). Runs on real time. */
  update(dt: number, lookX: number, lookY: number): void {
    this.clock += dt;
    this.zoomAmount = damp(this.zoomAmount, this.zoomTarget, this.zoomTarget > this.zoomAmount ? 9 : 6, dt);
    if (this.follow) {
      // The view slides; the scale never moves, so a pull of the same length is always the same kick.
      this.lookX = 0;
      this.lookY = 0;
      if (this.isPanning) {
        this.panT += dt;
        const e = easeOutCubic(this.panT / this.panDur);
        this.followX = this.clampedX(lerp(this.panFromX, this.targetX, e));
        this.followY = this.clampedY(lerp(this.panFromY, this.targetY, e) + this.shiftY);
        if (this.panT >= this.panDur) this.isPanning = false;
      } else {
        this.followX = damp(this.followX, this.clampedX(this.targetX), FOLLOW_DAMPING, dt);
        this.followY = damp(this.followY, this.clampedY(this.targetY + this.shiftY), FOLLOW_DAMPING, dt);
      }
      this.syncFollow();
    } else {
      this.lookX = damp(this.lookX, (lookX - this.baseX) * 0.035, 4, dt);
      this.lookY = damp(this.lookY, (lookY - this.baseY) * 0.035, 4, dt);
    }

    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const amp = this.trauma * this.trauma * SHAKE_PIXELS * this.shakeScale;
    const t = this.clock;
    // Sums of sines at unrelated rates: smooth, never repeating visibly, no allocation.
    this.shakeX = amp * (Math.sin(t * 61.3) * 0.6 + Math.sin(t * 37.1 + 1.7) * 0.4);
    this.shakeY = amp * (Math.sin(t * 53.9 + 0.6) * 0.6 + Math.sin(t * 41.7 + 2.9) * 0.4);
    // A hard hit rocks the whole frame, not just slides it.
    this.roll = this.trauma * this.trauma * 0.032 * this.shakeScale * (Math.sin(t * 47.3) * 0.65 + Math.sin(t * 71.9 + 1.2) * 0.35);
    this.punch = damp(this.punch, 0, 12, dt);

    this.kickVX += (-KICK_STIFFNESS * this.kickX - KICK_DAMPING * this.kickVX) * dt;
    this.kickVY += (-KICK_STIFFNESS * this.kickY - KICK_DAMPING * this.kickVY) * dt;
    this.kickX += this.kickVX * dt;
    this.kickY += this.kickVY * dt;
  }

  private get zoom(): number {
    return 1 + (this.zoomAmount + this.punch) * ZOOM_MAX;
  }

  private get centreX(): number {
    return this.baseX + this.lookX + (this.focusX - this.baseX) * this.zoomAmount * 0.5 + (this.punchX - this.baseX) * this.punch * 0.6;
  }

  private get centreY(): number {
    return this.baseY + this.lookY + (this.focusY - this.baseY) * this.zoomAmount * 0.5 + (this.punchY - this.baseY) * this.punch * 0.6;
  }

  /** World transform with every effect applied: zoom, shake, kick and a little roll. */
  applyWorld(ctx: CanvasRenderingContext2D): void {
    const k = this.scale * this.zoom * this.dpr;
    const s = this.shakeScale * this.scale;
    const cx = (this.width / 2) * this.dpr;
    const cy = (this.height / 2) * this.dpr;
    const ox = (this.shakeX + this.kickX * s) * this.dpr;
    const oy = (this.shakeY + this.kickY * s) * this.dpr;
    // Build the transform by hand so the roll turns the whole frame around the screen centre.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(cx, cy);
    ctx.rotate(this.roll);
    ctx.translate(ox, oy);
    ctx.scale(k, k);
    ctx.translate(-this.centreX, -this.centreY);
  }

  /** World units, but rock steady: for the HUD. */
  applyHud(ctx: CanvasRenderingContext2D): void {
    const k = this.scale * this.dpr;
    ctx.setTransform(k, 0, 0, k, (this.width / 2) * this.dpr - this.baseX * k, (this.height / 2) * this.dpr - this.baseY * k);
  }

  /** Canvas CSS pixels to world units. Ignores shake so aiming never jitters. */
  toWorld(px: number, py: number): void {
    const k = this.scale * this.zoom;
    this.worldX = (px - this.width / 2) / k + this.centreX;
    this.worldY = (py - this.height / 2) / k + this.centreY;
  }
}
