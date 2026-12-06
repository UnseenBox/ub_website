import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../data/levels/matches';
import type { LevelDefinition } from '../levels/LevelDefinition';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { Rival } from '../mechanics/Rival';
import { cardWord, conePoints, isHeist } from './HeistArt';
import { surfaceOf } from './VenueArt';

const SIGHT = { range: 250, spread: 0.5 };
const guard = (sight = true): Rival => new Rival({ x: 400, y: 300, ...(sight ? { sight: SIGHT } : {}) }, new PhysicsWorld());

describe('the heist look', () => {
  it('is worn only by museum levels', () => {
    const at = (venue: LevelDefinition['venue']): boolean => isHeist({ ...LEVELS[0], venue } as LevelDefinition);
    expect(at('museum')).toBe(true);
    for (const venue of ['street', 'dirt', 'stadium', 'arena', 'final', undefined] as const) expect(at(venue)).toBe(false);
  });

  it('says the score card the heist way in the museum, and the football way elsewhere', () => {
    const museum = { ...LEVELS[0], venue: 'museum' } as LevelDefinition;
    expect([cardWord(museum, 'GOAL'), cardWord(museum, 'OFF THE KEEPER'), cardWord(museum, 'BOOMERANG')]).toEqual(['OUT THE DOOR', 'OFF THE ROBOT', 'BOOMERANG']);
    expect(cardWord(LEVELS[0], 'GOAL')).toBe('GOAL');
  });

  it('names the star tasks of the jobs without a footballer in them', () => {
    const museum = { ...LEVELS[0], venue: 'museum' } as LevelDefinition;
    const words = ['SMASH THE GLASS AND SCORE', 'USE EVERY TEAMMATE', 'TOUCH NO DEFENDER', 'OFF A DEFENDER', 'SOLO GOAL', 'LOB THE KEEPER'].map((w) => cardWord(museum, w));
    expect(words).toEqual(['SMASH A CASE', 'USE THE WHOLE CREW', 'TOUCH NO GUARD', 'OFF A GUARD', 'ONE FLICK', 'OVER THE ROBOT']);
  });

  it('puts a marble floor in the museum', () => {
    expect(surfaceOf('museum')).toBe('marble');
  });

  it('draws no cone for a guard without a flashlight', () => {
    expect(conePoints(guard(false))).toEqual([]);
  });

  it('points the cone the way the guard faces, as far as he can see', () => {
    const r = guard();
    const far = (): { x: number; y: number } => {
      const pts = conePoints(r);
      return pts[Math.floor(pts.length / 2)];
    };
    expect(conePoints(r)[0]).toEqual({ x: 400, y: 300 });
    r.facing = Math.PI / 2;
    expect(far().x).toBeCloseTo(400, 5);
    expect(far().y).toBeCloseTo(300 + SIGHT.range, 5);
    r.facing = 0;
    expect(far().x).toBeCloseTo(400 + SIGHT.range, 5);
    expect(far().y).toBeCloseTo(300, 5);
  });

  it('opens the cone as wide as his sight, no wider', () => {
    const r = guard();
    r.facing = 0;
    const pts = conePoints(r).slice(1);
    const angles = pts.map((p) => Math.atan2(p.y - 300, p.x - 400));
    expect(Math.min(...angles)).toBeCloseTo(-SIGHT.spread, 5);
    expect(Math.max(...angles)).toBeCloseTo(SIGHT.spread, 5);
  });
});
