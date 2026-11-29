import { describe, expect, it } from 'vitest';
import { WORLD1 } from '../../data/levels/world1';
import { controlsShown } from './controlsShown';

const nothing = { bend: false, air: false };
const guide = (id: string) => WORLD1.find((d) => d.id === id)!.guide;

describe('controlsShown', () => {
  it('shows neither control to a new player on the first chance', () => {
    expect(controlsShown(nothing, guide('w1-01'))).toEqual({ bend: false, air: false, reveal: null });
  });

  it('reveals the curl on the chance that teaches it', () => {
    expect(controlsShown(nothing, guide('w1-03'))).toEqual({ bend: true, air: false, reveal: 'bend' });
  });

  it('reveals the lob on the chance that teaches it, beside what was learnt before', () => {
    expect(controlsShown({ bend: true, air: false }, guide('w1-04'))).toEqual({ bend: true, air: true, reveal: 'air' });
  });

  it('stops calling a control new once it has been learnt', () => {
    expect(controlsShown({ bend: true, air: false }, guide('w1-03')).reveal).toBeNull();
  });

  it('shows what has been learnt on a chance without a lesson', () => {
    expect(controlsShown({ bend: true, air: false }, undefined)).toEqual({ bend: true, air: false, reveal: null });
  });
});
