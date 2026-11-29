import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gearAction, type LockerInfo } from './Locker';

const row = (over: Partial<LockerInfo['gear'][number]> = {}): LockerInfo['gear'][number] => ({
  id: 'power',
  name: 'BOOTS',
  level: 1,
  max: 5,
  now: 'STREET STUDS',
  next: 'MOULDED BOOTS',
  hint: 'SHOTS FLY FASTER',
  price: 400,
  needs: null,
  ...over,
});

describe('the locker uses no pictures', () => {
  it.each(['Locker.ts', 'locker.css'])('%s draws everything in code', (file) => {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    // The boost art is the ability's own picture, as the store showed it; nothing else may be a picture.
    expect(src.replace(/ABILITY_ICON\[b\.id\]/g, '')).not.toMatch(/\.webp|\.png|\.jpe?g|url\(/);
  });
});

describe('a gear row says what its button does', () => {
  it('offers to buy the next level at its price', () => {
    expect(gearAction(row())).toEqual({ kind: 'buy', price: 400 });
  });

  it('says which stage the next level needs, when the player has not reached it', () => {
    expect(gearAction(row({ needs: 'THE DIRT PITCH' }))).toEqual({ kind: 'reach', stage: 'THE DIRT PITCH' });
  });

  it('says MAX once the top level is owned', () => {
    expect(gearAction(row({ level: 5, price: null, next: null }))).toEqual({ kind: 'max' });
  });
});
