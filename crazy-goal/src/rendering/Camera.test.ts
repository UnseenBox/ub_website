import { describe, expect, it } from 'vitest';
import { Camera, type Follow } from './Camera';

const follow: Follow = { bounds: { x: 0, y: 0, w: 1880, h: 2800 }, landscape: { w: 1500, h: 1150 }, portrait: { w: 880, h: 1150 } };
const run = (cam: Camera, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) cam.update(1 / 60, 0, 0);
};
const centre = (cam: Camera): { x: number; y: number } => ({ x: cam.visible.x + cam.visible.w / 2, y: cam.visible.y + cam.visible.h / 2 });

describe('follow camera', () => {
  it('the scale is fixed while the focus moves (same pull, same power)', () => {
    const cam = new Camera();
    cam.resize(390, 844, 3);
    cam.setFollow(follow);
    const s = cam.scale;
    cam.focus(900, 2500);
    run(cam, 2);
    expect(cam.scale).toBe(s);
    expect(cam.following).toBe(true);
  });
  it('the view never leaves the bounds', () => {
    const cam = new Camera();
    cam.resize(390, 844, 3);
    cam.setFollow(follow);
    for (const [fx, fy] of [[0, 0], [1880, 2800]]) {
      cam.focus(fx, fy);
      run(cam, 2);
      const v = cam.visible;
      expect(v.x).toBeGreaterThanOrEqual(-0.001);
      expect(v.y).toBeGreaterThanOrEqual(-0.001);
      expect(v.x + v.w).toBeLessThanOrEqual(1880.001);
      expect(v.y + v.h).toBeLessThanOrEqual(2800.001);
    }
  });
  it('a world narrower than the view is centred on it', () => {
    const cam = new Camera();
    cam.resize(1366, 768, 1);
    cam.setFollow({ ...follow, bounds: { x: 100, y: 0, w: 600, h: 2800 } });
    cam.focus(0, 1000);
    run(cam, 2);
    expect(centre(cam).x).toBeCloseTo(400, 3);
  });
  it('the establishing pan ends on the focus', () => {
    const cam = new Camera();
    cam.resize(390, 844, 3);
    cam.setFollow(follow);
    cam.focus(940, 1500);
    cam.pan(800, 300, 1.1);
    expect(cam.panning).toBe(true);
    run(cam, 1.2);
    expect(cam.panning).toBe(false);
    expect(Math.abs(centre(cam).x - 940)).toBeLessThan(2);
    expect(Math.abs(centre(cam).y - 1500)).toBeLessThan(2);
  });
  it('skipPan lands at once', () => {
    const cam = new Camera();
    cam.resize(390, 844, 3);
    cam.setFollow(follow);
    cam.focus(940, 1500);
    cam.pan(800, 300, 1.1);
    run(cam, 0.2);
    cam.skipPan();
    cam.update(1 / 60, 0, 0);
    expect(cam.panning).toBe(false);
    expect(Math.abs(centre(cam).y - 1500)).toBeLessThan(2);
  });
  it('setFollow(null) restores the framed whole-pitch scale', () => {
    const cam = new Camera();
    cam.setFrames({ cx: 800, cy: 600, w: 1320, h: 900 }, { cx: 800, cy: 600, w: 870, h: 1120 });
    cam.resize(1366, 768, 1);
    const framed = cam.scale;
    cam.setFollow(follow);
    expect(cam.scale).not.toBeCloseTo(framed, 3);
    cam.setFollow(null);
    expect(cam.following).toBe(false);
    expect(cam.scale).toBe(framed);
  });
  it('a resize or a rotation re-clamps the view inside the bounds', () => {
    const cam = new Camera();
    cam.resize(390, 844, 3);
    cam.setFollow(follow);
    cam.focus(1880, 2800);
    run(cam, 2);
    cam.resize(390, 500, 3);
    let v = cam.visible;
    expect(v.x + v.w).toBeLessThanOrEqual(1880.001);
    expect(v.y + v.h).toBeLessThanOrEqual(2800.001);
    cam.resize(844, 390, 3); // rotated: wider than the bounds, so centred across, still inside down
    v = cam.visible;
    expect(v.x + v.w / 2).toBeCloseTo(940, 3);
    expect(v.y + v.h).toBeLessThanOrEqual(2800.001);
    expect(v.y).toBeGreaterThanOrEqual(-0.001);
  });
  it('the room between the strips lies inside the visible rect', () => {
    const cam = new Camera();
    cam.resize(390, 844, 3);
    cam.setFollow(follow, (h) => ({ top: Math.max(100, h * 0.15), bottom: Math.max(158, h * 0.24) }));
    const { room, visible } = cam;
    expect(room.y).toBeGreaterThan(visible.y);
    expect(room.y + room.h).toBeLessThan(visible.y + visible.h);
  });
  it('a framed pitch has the same room between its strips, also after following one', () => {
    const cam = new Camera();
    const frame = { cx: 800, cy: 600, w: 870, h: 1120 };
    for (const [w, h, top, bottom] of [[390, 844, 120, 200], [1366, 768, 0, 0]]) {
      cam.setFollow(follow);
      // As the game goes back to a framed pitch.
      cam.setFollow(null);
      cam.setFrames({ ...frame, w: 1320 }, frame, () => ({ top: 120, bottom: 200 }));
      cam.resize(w, h, 1);
      const { room, visible, scale } = cam;
      expect([room.x, room.w]).toEqual([visible.x, visible.w]);
      expect(room.y).toBeCloseTo(visible.y + top / scale, 8);
      expect(room.y + room.h).toBeCloseTo(visible.y + visible.h - bottom / scale, 8);
    }
  });
});

describe('pull parity', () => {
  const pad = (h: number) => ({ top: Math.max(100, h * 0.15), bottom: Math.max(158, h * 0.24) });
  const pullFrames = { landscape: { w: 760 + 560, h: 1000 + 150 }, portrait: { w: 760 + 110, h: 1000 + 120 } };
  it.each([[375, 812], [1366, 768]])('the same pixel pull is the same world pull at %ix%i', (w, h) => {
    const tier1 = new Camera();
    tier1.setFrames({ cx: 800, cy: 600, ...pullFrames.landscape }, { cx: 800, cy: 600, ...pullFrames.portrait }, pad);
    tier1.resize(w, h, 1);
    const big = new Camera();
    big.setFollow(follow, pad, pullFrames);
    big.resize(w, h, 1);
    expect(big.pullScale).toBeCloseTo(tier1.scale, 10);
    expect(tier1.pullScale).toBe(tier1.scale);
    expect(100 / big.pullScale).toBeCloseTo(100 / tier1.scale, 8);
  });
});
