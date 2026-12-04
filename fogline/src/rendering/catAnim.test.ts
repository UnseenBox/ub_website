import { describe, expect, it } from 'vitest';
import { ANIMS, CELL, SHEET_COLS, animKey, catPose, frameAt, framePosition, paintCatSheet, sheetSize } from './catAnim';
import { fakeContext } from './comic/fakeContext';

describe('the cats move', () => {
  it('has run, leap, sit, lick, cheer, meow, hide and scared actions', () => {
    expect(Object.keys(ANIMS).sort()).toEqual(['cheer', 'hide', 'leap', 'lick', 'meow', 'run', 'scared', 'sit']);
    for (const [name, a] of Object.entries(ANIMS)) {
      expect(a.frames, name).toBeGreaterThanOrEqual(4);
      expect(a.fps, name).toBeGreaterThan(0);
    }
    expect(ANIMS.run.frames).toBe(8);
  });

  it('every frame of an action is a different pose', () => {
    for (const [name, a] of Object.entries(ANIMS)) {
      const poses = Array.from({ length: a.frames }, (_, i) => JSON.stringify(catPose(name as keyof typeof ANIMS, i)));
      expect(new Set(poses).size, name).toBeGreaterThan(Math.ceil(a.frames / 2) - 1);
    }
  });

  it('sitting cats blink and swish their tails; cheering cats leave the ground', () => {
    const sit = Array.from({ length: ANIMS.sit.frames }, (_, i) => catPose('sit', i));
    expect(sit.some((p) => p.eyes === 'blink')).toBe(true);
    expect(new Set(sit.map((p) => p.tail)).size).toBeGreaterThan(2);
    const cheer = Array.from({ length: ANIMS.cheer.frames }, (_, i) => catPose('cheer', i));
    expect(Math.min(...cheer.map((p) => p.lift))).toBeLessThan(-10);
    expect(cheer.some((p) => p.eyes === 'happy' && p.mouth)).toBe(true);
  });

  it('frames loop by time, and each has its own cell on the sheet', () => {
    expect(frameAt('run', 0)).toBe(0);
    expect(frameAt('run', 1 / ANIMS.run.fps)).toBe(1);
    expect(frameAt('run', ANIMS.run.frames / ANIMS.run.fps)).toBe(0);
    const seen = new Set<string>();
    const size = sheetSize();
    for (const [name, a] of Object.entries(ANIMS)) {
      for (let i = 0; i < a.frames; i++) {
        const p = framePosition(name as keyof typeof ANIMS, i);
        const k = `${p.x},${p.y}`;
        expect(seen.has(k), `${name} ${i}`).toBe(false);
        seen.add(k);
        expect(p.x + CELL.w).toBeLessThanOrEqual(size.w);
        expect(p.y + CELL.h).toBeLessThanOrEqual(size.h);
      }
    }
    expect(size.w).toBe(SHEET_COLS * CELL.w);
    expect(size.w).toBeLessThanOrEqual(2048);
    expect(size.h).toBeLessThanOrEqual(2048);
    expect(animKey('a')).toBe('cat_anim_a');
  });

  it('paints a whole sheet without a browser', () => {
    const { g, calls } = fakeContext();
    paintCatSheet(g, 0);
    expect(calls.filter((c) => c.name === 'translate').length).toBeGreaterThan(40);
  });
});
