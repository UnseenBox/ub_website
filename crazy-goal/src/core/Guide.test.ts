import { describe, expect, it } from 'vitest';
import type { GuideDef } from '../levels/LevelDefinition';
import { guideShot } from './Guide';

const def: GuideDef = { move: 'pass', controls: { air: false, bend: false }, show: { angle: -47, power: 0.35, air: false, bend: 0 }, then: { angle: -115, power: 0.6, air: false, bend: 0 } };
const kick = { type: 'ground' as const, bend: 0 };

describe('guideShot', () => {
  it('shows the pass first, then the shot from the receiver', () => {
    expect(guideShot(def, kick, 0)?.angle).toBe(-47);
    expect(guideShot(def, kick, 1)?.angle).toBe(-115);
  });

  it('shows nothing after the pass when there is no second shot to show', () => {
    expect(guideShot({ ...def, then: undefined }, kick, 1)).toBeNull();
  });
});
