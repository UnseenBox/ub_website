import { describe, expect, it } from 'vitest';
import { edgePointer } from './Pointers';

const view = { x: 0, y: 0, w: 1000, h: 1000 };
describe('edgePointer', () => {
  it('an on-screen target needs no pointer', () => expect(edgePointer({ x: 500, y: 500 }, view, 40)).toBeNull());
  it('a target to the right points right from the right edge', () => {
    const p = edgePointer({ x: 1600, y: 500 }, view, 40)!;
    expect(p.x).toBe(960);
    expect(p.angle).toBeCloseTo(0);
  });
  it('a target above points up', () => expect(edgePointer({ x: 500, y: -900 }, view, 40)!.angle).toBeCloseTo(-Math.PI / 2));
  it('a margin larger than half the view puts the pointer at the centre, still turned to the target', () => {
    const p = edgePointer({ x: 1600, y: 500 }, view, 600)!;
    expect(p.x).toBe(500);
    expect(p.y).toBe(500);
    expect(p.angle).toBeCloseTo(0);
  });
});
