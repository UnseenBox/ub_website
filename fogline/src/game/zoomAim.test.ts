import { describe, expect, it } from 'vitest';
import { SIGHT_HOME, ZOOM_EDGE, ZoomAim, frame, toScreen, toWorld, type Sights } from './zoomAim';

const DT = 1 / 60;
const NONE = { x: 0, y: 0 };

/** Where a world point lands on screen for this frame's camera. */
function onScreen(p: { x: number; y: number }, s: Sights, jolt = NONE): { x: number; y: number } {
  const f = frame(s, jolt);
  return { x: SIGHT_HOME.x + (p.x - f.centre.x) * s.zoom, y: SIGHT_HOME.y + (p.y - f.centre.y) * s.zoom };
}

function run(z: ZoomAim, frames: number, want: boolean, hand: { x: number; y: number }, top = 2.6): Sights {
  let s!: Sights;
  for (let i = 0; i < frames; i++) s = z.step(DT, want, top, hand);
  return s;
}

describe('zoomed aiming', () => {
  it('leaves the sights under the hand when not zoomed', () => {
    const s = run(new ZoomAim(), 3, false, { x: 300, y: 200 });
    expect(s.zoom).toBe(1);
    expect(s.aim).toEqual({ x: 300, y: 200 });
    expect(frame(s, NONE)).toEqual({ aim: { x: 300, y: 200 }, at: { x: 300, y: 200 }, centre: SIGHT_HOME });
  });

  it('zooms onto the point already aimed at, with the sights in the middle of the screen', () => {
    const z = new ZoomAim();
    const hand = { x: 300, y: 420 };
    run(z, 1, false, hand);
    for (let i = 0; i < 90; i++) {
      const s = z.step(DT, true, 2.6, hand);
      expect(s.aim.x).toBeCloseTo(300, 6);
      expect(s.aim.y).toBeCloseTo(420, 6);
    }
    const s = z.step(DT, true, 2.6, hand);
    expect(s.zoom).toBe(2.6);
    expect(frame(s, NONE).at).toEqual(SIGHT_HOME);
    expect(frame(s, NONE).centre).toEqual({ x: 300, y: 420 });
  });

  it('keeps the sights still and slides the picture exactly as far as the hand moved', () => {
    const z = new ZoomAim();
    const hand = { x: 640, y: 300 };
    run(z, 1, false, hand);
    const before = run(z, 90, true, hand);
    const mark = { ...before.aim };
    z.push(52, -26);
    const s = z.step(DT, true, 2.6, hand);
    expect(frame(s, NONE).at).toEqual(SIGHT_HOME);
    expect(s.aim.x).toBeCloseTo(640 + 20, 6);
    expect(s.aim.y).toBeCloseTo(300 - 10, 6);
    // What was under the sights has moved across the screen by the hand's movement, the other way.
    expect(onScreen(mark, s).x).toBeCloseTo(SIGHT_HOME.x - 52, 6);
    expect(onScreen(mark, s).y).toBeCloseTo(SIGHT_HOME.y + 26, 6);
  });

  it('stops the picture and the sights together at the edge of the field', () => {
    const z = new ZoomAim();
    const hand = { x: 1200, y: 560 };
    run(z, 1, false, hand);
    run(z, 90, true, hand);
    z.push(4000, 4000);
    const s = z.step(DT, true, 2.6, hand);
    expect(s.aim).toEqual({ x: ZOOM_EDGE.right, y: ZOOM_EDGE.bottom });
    expect(frame(s, NONE).at).toEqual(SIGHT_HOME);
    expect(frame(s, NONE).centre).toEqual({ x: ZOOM_EDGE.right, y: ZOOM_EDGE.bottom });
    // The way back is not delayed by how far past the edge the hand went.
    z.push(-26, 0);
    expect(z.step(DT, true, 2.6, hand).aim.x).toBeCloseTo(ZOOM_EDGE.right - 10, 6);
  });

  it('stays on target through zooming out when the hand is put where the sights are', () => {
    const z = new ZoomAim();
    const hand = { x: 640, y: 300 };
    run(z, 1, false, hand);
    run(z, 90, true, hand);
    z.push(520, 130);
    z.step(DT, true, 2.6, hand);
    const moved = { ...z.resting };
    for (let i = 0; i < 90; i++) {
      const s = z.step(DT, false, 2.6, moved);
      expect(s.aim.x).toBeCloseTo(moved.x, 6);
      expect(s.aim.y).toBeCloseTo(moved.y, 6);
    }
    const s = z.step(DT, false, 2.6, moved);
    expect(frame(s, NONE).centre).toEqual(SIGHT_HOME);
    expect(frame(s, NONE).at.x).toBeCloseTo(moved.x, 6);
  });

  it('glides back to a mouse that stayed elsewhere, without a jump', () => {
    const z = new ZoomAim();
    const hand = { x: 400, y: 300 };
    run(z, 1, false, hand);
    run(z, 90, true, hand);
    z.push(780, 0);
    let last = z.step(DT, true, 2.6, hand).aim.x;
    expect(last).toBeCloseTo(700, 6);
    for (let i = 0; i < 90; i++) {
      const s = z.step(DT, false, 2.6, hand);
      expect(Math.abs(s.aim.x - last)).toBeLessThan(75);
      last = s.aim.x;
    }
    expect(last).toBeCloseTo(400, 6);
  });

  it('takes up the zoom again part way out without a jump', () => {
    const z = new ZoomAim();
    const hand = { x: 400, y: 300 };
    run(z, 1, false, hand);
    run(z, 90, true, hand);
    z.push(780, 0);
    z.step(DT, true, 2.6, hand);
    const mid = run(z, 5, false, hand);
    const again = z.step(DT, true, 2.6, hand);
    expect(again.aim.x).toBeCloseTo(mid.aim.x, 6);
  });

  it('shakes the picture under zoomed sights, and the sights themselves otherwise', () => {
    const z = new ZoomAim();
    const hand = { x: 500, y: 300 };
    const jolt = { x: 12, y: -8 };
    const plain = run(z, 1, false, hand);
    expect(frame(plain, jolt).at).toEqual({ x: 512, y: 292 });
    expect(frame(plain, jolt).centre).toEqual(SIGHT_HOME);
    const s = run(z, 90, true, hand);
    expect(frame(s, jolt).at).toEqual(SIGHT_HOME);
    expect(frame(s, jolt).centre).toEqual({ x: 512, y: 292 });
  });

  it('turns a screen point, such as the muzzle, into the world point shown there', () => {
    const z = new ZoomAim();
    const hand = { x: 500, y: 300 };
    run(z, 1, false, hand);
    const s = run(z, 90, true, hand);
    const f = frame(s, NONE);
    const muzzle = { x: 700, y: 520 };
    const w = toWorld(muzzle, s.zoom, f.centre);
    expect(onScreen(w, s).x).toBeCloseTo(muzzle.x, 6);
    expect(onScreen(w, s).y).toBeCloseTo(muzzle.y, 6);
  });

  it('finds where something in the world shows on the zoomed screen', () => {
    const z = new ZoomAim();
    const hand = { x: 360, y: 260 };
    run(z, 1, false, hand);
    const s = run(z, 90, true, hand);
    const f = frame(s, NONE);
    const monster = { x: 520, y: 400 };
    const at = toScreen(monster, s.zoom, f.centre);
    expect(at.x).toBeCloseTo(onScreen(monster, s).x, 6);
    expect(at.y).toBeCloseTo(onScreen(monster, s).y, 6);
    // What the sights are on shows where the sights are drawn.
    expect(toScreen(f.aim, s.zoom, f.centre).x).toBeCloseTo(f.at.x, 6);
  });
});
