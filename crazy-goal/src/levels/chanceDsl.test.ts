import { describe, expect, it } from 'vitest';
import { chance, mate, rival, wallOf, zone, type ChanceSpec } from '../../data/levels/chance';
import { m } from '../../data/levels/pitch';
import { touchesFor } from '../core/Chance';

const base: ChanceSpec = { id: 't', name: 'T', hint: '', tier: 2, ball: m(0, 20), target: 3000, task: 'solo', rival: 'souk-stars' };

describe('chance()', () => {
  it('fills in the tier: pitch, theme, world and keeper', () => {
    const def = chance(base);
    expect([def.tier, def.world, def.theme]).toEqual([2, 'TOWN GROUND', 'stadium']);
    expect(def.arena).toMatchObject({ x: 300, w: 1000, h: 1400 });
    expect(def.mechanics).toContainEqual({ type: 'keeper', speed: 175 });
    expect([def.stars, def.task, def.rival]).toEqual([[3000, 3000], 'solo', 'souk-stars']);
    expect(chance({ ...base, tier: 3 }).theme).toBe('night');
    expect(chance({ ...base, tier: 5 }).theme).toBe('sunset');
  });

  it('takes Mimi, a keeper of its own, or none', () => {
    expect(chance({ ...base, keeper: 'mimi' }).mechanics).toContainEqual({ type: 'cat', speed: 175 });
    expect(chance({ ...base, keeper: { speed: 120, standOff: 200 } }).mechanics).toContainEqual({ type: 'keeper', speed: 120, standOff: 200 });
    expect(chance({ ...base, keeper: null }).mechanics.filter((x) => x.type === 'keeper' || x.type === 'cat')).toEqual([]);
  });

  it('gives one touch more than there are teammates', () => {
    expect(touchesFor(chance({ ...base, mates: [mate(m(4, 8)), mate(m(-4, 8))] }))).toBe(3);
  });

  it('sends runners and the starter off to where they are told', () => {
    const def = chance({ ...base, mates: [mate(m(4, 18), { to: m(2, 9), speed: 300 })], starterRun: { to: m(-1.5, 7), speed: 260 } });
    expect(def.mechanics[0]).toEqual({ type: 'mate', ...m(4, 18), run: { ...m(2, 9), speed: 300 } });
    expect(def.starterRun).toEqual({ ...m(-1.5, 7), speed: 260 });
  });
});

describe('the pieces', () => {
  it('places a wall 48 apart, centred', () => {
    expect(wallOf(m(0, 9), 3).map((x) => 'x' in x && x.x)).toEqual([752, 800, 848]);
    expect(wallOf(m(0, 9), 2, 'jump')[0]).toMatchObject({ type: 'rival', act: 'jump' });
  });

  it('describes a patrolling defender with its look', () => {
    expect(rival(m(-7, 6), 'patrol', { to: m(7, 6), speed: 220, look: 'mimi' })).toEqual({ type: 'rival', ...m(-7, 6), act: 'patrol', to: m(7, 6), speed: 220, look: 'mimi' });
    expect(rival(m(0, 6))).toEqual({ type: 'rival', ...m(0, 6) });
  });

  it('draws a patch of ground between two corners in metres', () => {
    expect(zone('water', -4, 9, 4, 13)).toEqual({ type: 'water', ...m(0, 11), w: 320, h: 160 });
    expect(zone('sand', -1, 1, 1, 2, 'mud')).toMatchObject({ type: 'sand', look: 'mud' });
  });
});
