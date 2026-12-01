import { describe, expect, it } from 'vitest';
import { edgePointer, offViewPointers } from './Pointers';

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

describe('offViewPointers: a pointer for each target out of view', () => {
  it('gives one only to the targets that are out of view, in the order given', () => {
    const found = offViewPointers([{ x: 500, y: 500 }, { x: 1600, y: 500 }, { x: 500, y: -900 }], view, 40);
    expect(found).toHaveLength(2);
    expect(found[0].angle).toBeCloseTo(0);
    expect(found[1].angle).toBeCloseTo(-Math.PI / 2);
  });
});
