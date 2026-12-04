import { describe, expect, it } from 'vitest';
import { RECRUITS, recruitById } from './squad';
import { MISSIONS, missionById } from './missions';
import { joinRecruits } from '../systems/Campaign';
import { defaultProfile } from '../systems/Profile';

describe('squad radio', () => {
  it('gives every soldier a ready line and a set of chatter lines', () => {
    for (const r of RECRUITS) {
      expect(r.ready.length, r.id).toBeGreaterThan(10);
      expect(r.ready.length, r.id).toBeLessThanOrEqual(90);
      expect(r.lines.length, r.id).toBeGreaterThan(0);
    }
  });
});

describe('the cat soldiers', () => {
  it('there are seven cat soldiers with the listed names', () => {
    expect(RECRUITS.map((r) => [r.id, r.name])).toEqual([
      ['dot', 'Patches'], ['mara', 'Ghost'], ['brick', 'Meatball'], ['kestrel', 'Kestrel'],
      ['rook', 'Rook'], ['vesna', 'Duchess'], ['diesel', 'Diesel'],
    ]);
  });

  it('diesel is a driver', () => {
    const d = recruitById('diesel')!;
    expect(d.role).toBe('driver');
    expect(d.power).toBe(18);
    expect(d.interval).toBe(30);
    expect(d.range).toBe(25);
  });

  it('every radio speaker in the missions is a known name', () => {
    const known = new Set(['HALE', 'VARGA', ...RECRUITS.map((r) => r.name.toUpperCase())]);
    for (const m of MISSIONS) for (const line of [...m.brief, ...m.debrief]) expect(known.has(line.who), `${m.id} ${line.who}`).toBe(true);
  });

  it('every line fits 70 characters', () => {
    for (const r of RECRUITS) for (const l of [r.ready, ...r.lines]) expect(l.length, `${r.id}: ${l}`).toBeLessThanOrEqual(70);
  });

  it('diesel joins when a2m3 is first won', () => {
    expect(missionById('a2m3')!.firstClear.recruits).toEqual(['diesel']);
  });
});

describe('joining the squad', () => {
  it('a soldier freed in a lost battle still joins, once', () => {
    const p = defaultProfile();
    expect(joinRecruits(p, ['dot'])).toEqual(['dot']);
    expect(joinRecruits(p, ['dot'])).toEqual([]);
    expect(p.recruits).toEqual(['dot']);
    expect(p.squad).toEqual(['dot']);
    expect(p.recruitLevels.dot).toBe(1);
  });
});
