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
  it('setFollow(null) goes back to the framed whole-pitch camera', () => {
    const cam = new Camera();
    cam.resize(1366, 768, 1);
    cam.setFollow(follow);
    cam.setFollow(null);
    expect(cam.following).toBe(false);
  });
});
