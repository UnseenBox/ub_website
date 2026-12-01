import { describe, expect, it } from 'vitest';
import { defaultProfile, parseProfile } from '../systems/Profile';
import { VIEW } from './config';
import { STICK, TOUCH_LAYOUT, dragAim, touchButtonAt, touchSpeed } from './touchControls';

describe('phone zoom button', () => {
  const z = TOUCH_LAYOUT.zoom;

  it('is a button of its own on the right, by the firing thumb', () => {
    expect(touchButtonAt(z.x, z.y, false)).toBe('zoom');
    expect(z.x).toBeGreaterThan(VIEW.width / 2);
    expect(z.y + z.r).toBeLessThan(VIEW.hudTop);
  });

  it('touches neither fire nor reload', () => {
    for (const other of [TOUCH_LAYOUT.fire, TOUCH_LAYOUT.reload]) {
      expect(Math.hypot(z.x - other.x, z.y - other.y)).toBeGreaterThan(z.r + other.r + 8);
    }
  });

  it('stays clear of the tool buttons down the right edge', () => {
    // The tool buttons are 32 across their middle, centred at x 1236.
    expect(z.x + z.r).toBeLessThan(1236 - 32);
  });
});

describe('phone aim sensitivity', () => {
  it('leaves the aim as it was at the middle setting', () => {
    expect(touchSpeed(0.5)).toBe(1);
  });

  it('runs from under half to over double, always faster to the right', () => {
    expect(touchSpeed(0)).toBeLessThan(0.5);
    expect(touchSpeed(1)).toBeGreaterThan(2);
    for (let v = 0.05; v <= 1.0001; v += 0.05) expect(touchSpeed(v)).toBeGreaterThan(touchSpeed(v - 0.05));
  });

  it('moves the sights further for the same swipe when turned up', () => {
    const middle = { x: 640, y: 300 }, from = { x: 100, y: 400 }, to = { x: 130, y: 400 };
    expect(dragAim(middle, from, to, 2).x).toBeCloseTo(640 + 30 * STICK.gain * 2);
    expect(dragAim(middle, from, to, 0.5).x).toBeCloseTo(640 + 30 * STICK.gain * 0.5);
    expect(dragAim(middle, from, to).x).toBeCloseTo(640 + 30 * STICK.gain);
  });

  it('is kept with the save, and repaired when missing or out of range', () => {
    expect(defaultProfile().touch).toEqual({ aim: 0.5, zoom: 0.5 });
    const old = parseProfile(JSON.stringify({ version: 2 }))!;
    expect(old.touch).toEqual({ aim: 0.5, zoom: 0.5 });
    const odd = parseProfile(JSON.stringify({ version: 2, touch: { aim: 7, zoom: 0.2 } }))!;
    expect(odd.touch).toEqual({ aim: 1, zoom: 0.2 });
  });
});
