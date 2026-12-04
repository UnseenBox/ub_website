import { describe, expect, it } from 'vitest';
import { ObjectiveState } from './ObjectiveState';
import { CAT_SPEED, HOME_Z, MAX_DROP_Z, type Cage, type RunningCat, dropCage, hitLock, rescueSupplies, settleCats, stepCat } from './rescueRules';

describe('a Snatcher shot dead while carrying', () => {
  it('dropped cage keeps its cats', () => {
    const carried: Cage = { id: 4, x: -3, z: 25, cats: 5, gold: null, state: 'carried', hits: 2 };
    const down = dropCage(carried, 6, 41)!;
    expect(down).toEqual({ id: 4, x: 6, z: 41, cats: 5, gold: null, state: 'waiting', hits: 0 });
    // and its lock can be shot open again from three hits
    expect(hitLock(hitLock(hitLock(down).cage).cage).opened).toBe(true);
  });

  it('a cage dropped far out lands no further than MAX_DROP_Z', () => {
    const carried: Cage = { id: 4, x: 0, z: 25, cats: 2, gold: null, state: 'carried', hits: 0 };
    expect(dropCage(carried, 0, 88)!.z).toBe(MAX_DROP_Z);
  });

  it('only a carried cage can be dropped', () => {
    expect(dropCage({ id: 1, x: 0, z: 25, cats: 3, gold: null, state: 'waiting', hits: 0 }, 0, 30)).toBeNull();
    expect(dropCage({ id: 1, x: 0, z: 25, cats: 3, gold: null, state: 'open', hits: 3 }, 0, 30)).toBeNull();
  });
});

const cage = (state: Cage['state'] = 'waiting'): Cage => ({ id: 1, x: 0, z: 25, cats: 3, gold: null, state, hits: 0 });
const cat = (z: number, x = 0): RunningCat => ({ x, z, hiding: false, home: false });

describe('cage locks', () => {
  it('a lock opens on the third hit', () => {
    let c = cage();
    let r = hitLock(c);
    expect(r.opened).toBe(false);
    r = hitLock(r.cage);
    expect(r.opened).toBe(false);
    r = hitLock(r.cage);
    expect(r.opened).toBe(true);
    expect(r.cage.state).toBe('open');
    c = r.cage;
    expect(c.hits).toBe(3);
  });

  it('carried cage cannot be opened', () => {
    const r = hitLock(cage('carried'));
    expect(r.opened).toBe(false);
    expect(r.cage.hits).toBe(0);
  });

  it('an open cage ignores more hits', () => {
    const r = hitLock({ ...cage('open'), hits: 3 });
    expect(r.opened).toBe(false);
    expect(r.cage.hits).toBe(3);
  });
});

describe('freed cats', () => {
  it('a cat runs home in about (z - HOME_Z) / CAT_SPEED seconds', () => {
    let c = cat(20);
    const steps = Math.ceil((20 - HOME_Z) / (CAT_SPEED * 0.1));
    for (let i = 0; i < steps - 2; i++) c = stepCat(c, 0.1, []);
    expect(c.home).toBe(false);
    for (let i = 0; i < 3; i++) c = stepCat(c, 0.1, []);
    expect(c.home).toBe(true);
  });

  it('a cat hides while a monster is near and runs on once it is gone', () => {
    let c = cat(20);
    c = stepCat(c, 0.5, [{ x: 1, z: 18 }]);
    expect(c.hiding).toBe(true);
    expect(c.z).toBe(20);
    c = stepCat(c, 0.5, []);
    expect(c.hiding).toBe(false);
    expect(c.z).toBeLessThan(20);
  });

  it('a monster behind the cat does not scare it', () => {
    const c = stepCat(cat(20), 0.5, [{ x: 0, z: 23 }]);
    expect(c.hiding).toBe(false);
    expect(c.z).toBeLessThan(20);
  });

  it('cats still running when the battle ends', () => {
    const cats = [cat(10), { ...cat(5), home: true }, { ...cat(15), hiding: true }];
    expect(settleCats(cats, true)).toBe(3);
    expect(settleCats(cats, false)).toBe(3);
  });

  it('pays two supplies a cat', () => {
    expect(rescueSupplies(5)).toBe(10);
  });
});

describe('rescue missions', () => {
  it('a rescue mission is won with enough cats home', () => {
    const o = new ObjectiveState({ kind: 'rescue', cats: 12 });
    o.setCats(12);
    o.rush();
    expect(o.failed).toBe(false);
    expect(o.pending).toBe(false);
    expect(o.summary()).toEqual({ cats: 12 });
    expect(o.status()).toBe('CATS FREED 12/12');
  });

  it('a rescue mission fails with too few when the waves are done', () => {
    const o = new ObjectiveState({ kind: 'rescue', cats: 12 });
    o.setCats(7);
    expect(o.failed).toBe(false);
    o.rush();
    expect(o.failed).toBe(true);
  });
});
