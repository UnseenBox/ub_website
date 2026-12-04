import { describe, expect, it } from 'vitest';
import { FIELD } from '../game/config';
import { MISSIONS, missionById, objectiveText } from './missions';
import { catsInMission } from '../systems/Campaign';
import { defaultProfile } from '../systems/Profile';
import { endlessMission, surgeMission } from '../systems/Retention';

const campaign = MISSIONS.filter((m) => !m.mode);

const GOLD: Record<string, string> = { dot: 'a1m3', mara: 'a1m6', brick: 'a2m1', diesel: 'a2m3', kestrel: 'a2m5', rook: 'a3m4', vesna: 'a4m5' };
const RESCUE: Record<string, number> = { a2m7: 12, a3m8: 16, a4m2: 14, a5m5: 18 };

describe('cages in the data', () => {
  it('every campaign mission has a cage', () => {
    for (const m of campaign) expect(m.waves.some((w) => (w.cages ?? []).length > 0), m.id).toBe(true);
  });

  it("a1m1's first cage is in sight at the start", () => {
    const first = missionById('a1m1')!.waves[0].cages![0];
    expect(first.at).toBe(0);
    expect(first.z).toBeGreaterThanOrEqual(22);
    expect(first.z).toBeLessThanOrEqual(32);
  });

  it('each recruit has exactly one gold cage, in the listed mission', () => {
    const found: Record<string, string[]> = {};
    for (const m of campaign) for (const w of m.waves) for (const c of w.cages ?? []) if (c.gold) (found[c.gold] ??= []).push(m.id);
    expect(Object.keys(found).sort()).toEqual(Object.keys(GOLD).sort());
    for (const [id, mission] of Object.entries(GOLD)) expect(found[id], id).toEqual([mission]);
  });

  it('recruits are no longer handed out at the start of a mission', () => {
    for (const m of campaign) expect(m.issue.recruits ?? [], m.id).toEqual([]);
  });

  it('rescue missions hold 1.3 times the cats they need', () => {
    for (const [id, need] of Object.entries(RESCUE)) {
      const m = missionById(id)!;
      expect(m.objective, id).toEqual({ kind: 'rescue', cats: need });
      expect(catsInMission(m), id).toBeGreaterThanOrEqual(Math.ceil(need * 1.3));
      expect(objectiveText(m.objective)).toBe(`Free ${need} cats`);
    }
  });

  it('cages sit inside the field', () => {
    for (const m of campaign) for (const w of m.waves) for (const c of w.cages ?? []) {
      expect(c.z, m.id).toBeGreaterThanOrEqual(14);
      expect(c.z, m.id).toBeLessThanOrEqual(60);
      expect(Math.abs(c.x), m.id).toBeLessThanOrEqual(0.6 * FIELD.spawnHalfWidth * (c.z / FIELD.spawnZ) + 2);
      expect(c.cats, m.id).toBeGreaterThanOrEqual(2);
      expect(c.cats, m.id).toBeLessThanOrEqual(5);
    }
  });

  it('the evacuation buses carry cats', () => {
    for (const id of ['a1m4', 'a1m8']) {
      const o = missionById(id)!.objective;
      expect(o.kind === 'evacuate' && o.name).toBe('CAT BUS');
    }
  });

  it('generated missions have cages', () => {
    const p = defaultProfile();
    for (const m of [surgeMission(p, '2026-12-03'), endlessMission(p)]) {
      expect(m.waves.every((w) => (w.cages ?? []).length > 0), m.id).toBe(true);
    }
  });
});

describe('snatchers in the data', () => {
  it('first come in a1m2, wave 2', () => {
    const has = (id: string, wave: number) => missionById(id)!.waves[wave].groups.some((g) => g.enemy === 'snatcher');
    expect(missionById('a1m1')!.waves.some((w) => w.groups.some((g) => g.enemy === 'snatcher'))).toBe(false);
    expect(has('a1m2', 0)).toBe(false);
    expect(has('a1m2', 1)).toBe(true);
  });

  it('snatchers never outnumber the cages they could take', () => {
    for (const m of campaign) for (const w of m.waves) {
      const snatchers = w.groups.filter((g) => g.enemy === 'snatcher').reduce((n, g) => n + g.count, 0);
      const takeable = (w.cages ?? []).filter((c) => !c.gold).length;
      expect(snatchers, `${m.id} ${w.name}`).toBeLessThanOrEqual(takeable);
    }
  });

  it('most battles after the first have a snatcher', () => {
    const later = campaign.filter((m) => m.id !== 'a1m1');
    const withOne = later.filter((m) => m.waves.some((w) => w.groups.some((g) => g.enemy === 'snatcher')));
    expect(withOne.length).toBeGreaterThanOrEqual(Math.floor(later.length * 0.8));
  });
});
