import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../../data/levels/matches';
import { Level } from '../levels/Level';
import type { LevelDefinition } from '../levels/LevelDefinition';
import { paintSurround, surfaceOf, venueOf } from './VenueArt';

const stands = vi.hoisted(() => ({ paintStands: vi.fn() }));
vi.mock('./StadiumArt', () => stands);

/** A canvas context that takes any call and counts the drawing calls. */
function recorder(): { ctx: CanvasRenderingContext2D; drawn: () => number } {
  let drawn = 0;
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (s, key: string) => (key in s ? s[key] : () => void drawn++),
    set: (s, key: string, value) => {
      s[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, drawn: () => drawn };
}

const view = { x: -900, y: -600, w: 2600, h: 3600 };
const streetLevel = (): Level => new Level(LEVELS[0]);
const dirtLevel = (): Level => new Level(LEVELS[12]);
const stadiumLevel = (): Level => new Level({ ...LEVELS[0], id: 'stadium-test', venue: 'stadium' } as LevelDefinition);

describe('venues', () => {
  it('a level without a venue is a stadium match', () => {
    expect(venueOf({ ...LEVELS[0], venue: undefined } as LevelDefinition)).toBe('stadium');
    expect(venueOf(LEVELS[0])).toBe('street');
  });

  it('the street is asphalt, the dirt ground is dirt, the stadiums are grass', () => {
    expect([surfaceOf('street'), surfaceOf('dirt'), surfaceOf('stadium'), surfaceOf('arena'), surfaceOf('final')]).toEqual(['asphalt', 'dirt', 'grass', 'grass', 'grass']);
  });
});

describe('paintSurround', () => {
  beforeEach(() => stands.paintStands.mockClear());

  it('draws the street without the stands', () => {
    const { ctx, drawn } = recorder();
    paintSurround(ctx, view, streetLevel(), 1);
    expect(drawn()).toBeGreaterThan(50);
    expect(stands.paintStands).not.toHaveBeenCalled();
  });

  it('draws the dirt ground without the stands', () => {
    const { ctx, drawn } = recorder();
    paintSurround(ctx, view, dirtLevel(), 1);
    expect(drawn()).toBeGreaterThan(50);
    expect(stands.paintStands).not.toHaveBeenCalled();
  });

  it('paints the stands of a stadium match', () => {
    const { ctx } = recorder();
    paintSurround(ctx, view, stadiumLevel(), 1);
    expect(stands.paintStands).toHaveBeenCalledTimes(1);
  });
});
