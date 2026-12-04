import { describe, expect, it } from 'vitest';
import { type Actor, PERCH_SLOTS, actorAnim, newActor, stepActor } from './catActor';
import { HOME_Z } from './rescueRules';

const run = (z: number, x = 0) => ({ x, z, hiding: false, home: false });
const go = (a: Actor, secs: number, threats: { x: number; z: number }[] = [], slot: () => number | null = () => 0): { a: Actor; moods: string[]; anims: string[] } => {
  const moods: string[] = [], anims: string[] = [];
  for (let t = 0; t < secs; t += 0.05) {
    a = stepActor(a, 0.05, threats, slot);
    if (moods[moods.length - 1] !== a.mood) moods.push(a.mood);
    anims.push(actorAnim(a, threats).anim);
  }
  return { a, moods, anims };
};

describe('a freed cat', () => {
  it('leaps out, stops to meow, then runs for home', () => {
    const start = newActor(run(30), 1);
    const early = go(start, 0.4);
    expect(early.moods).toEqual(['leap']);
    expect(early.a.run.z).toBe(30);
    const later = go(start, 3);
    expect(later.moods.slice(0, 3)).toEqual(['leap', 'greet', 'run']);
    expect(later.a.run.z).toBeLessThan(30);
  });

  it('hops over things now and then while it runs', () => {
    const r = go(newActor(run(60), 3), 8);
    expect(r.anims.filter((x) => x === 'leap').length).toBeGreaterThan(8);
    expect(r.anims).toContain('run');
  });

  it('hides from a monster, and arches in fright when it is on top of it', () => {
    const a = go(newActor(run(20), 2), 1.4).a;
    const near = go(a, 0.5, [{ x: a.run.x, z: a.run.z - 4 }]);
    expect(near.a.mood).toBe('hide');
    expect(near.anims[near.anims.length - 1]).toBe('hide');
    expect(actorAnim(near.a, [{ x: near.a.run.x, z: near.a.run.z - 1 }]).anim).toBe('scared');
  });

  it('cheers when it gets home, then settles on the wall and washes', () => {
    const r = go(newActor(run(HOME_Z + 2), 5), 14, [], () => 2);
    expect(r.moods).toContain('cheer');
    expect(r.a.mood).toBe('perch');
    expect(r.a.slot).toBe(2);
    expect(r.anims).toContain('cheer');
    const perched = go(r.a, 12);
    for (const anim of ['sit', 'lick', 'meow']) expect(perched.anims).toContain(anim);
  });

  it('with no room left on the wall it slips away after cheering', () => {
    const r = go(newActor(run(HOME_Z + 1), 6), 8, [], () => null);
    expect(r.a.mood).toBe('gone');
    expect(PERCH_SLOTS.length).toBeGreaterThanOrEqual(6);
  });
});
