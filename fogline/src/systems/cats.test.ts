import { describe, expect, it } from 'vitest';
import { MISSIONS, missionById } from '../data/missions';
import { type MissionResult, TOTAL_CATS, applyResult, catsInMission, creditFinale, finaleOwed, meridianHeld, owedCage, recordCats, rescueVerdict, starsFor, takeOwed, veteranMission } from './Campaign';
import { settleCats } from './rescueRules';
import { defaultProfile, parseProfile } from './Profile';

const m = (id: string) => missionById(id)!;

describe('cats in the save', () => {
  it('a fresh profile has no cats and has not seen the intro', () => {
    const p = defaultProfile();
    expect(p.cats).toEqual({ best: {}, total: 0, owed: {} });
    expect(p.introSeen).toBe(false);
    expect(p.beats).toEqual([]);
    expect(meridianHeld(p)).toBe(TOTAL_CATS);
  });

  it('TOTAL_CATS counts every campaign cage', () => {
    const sum = MISSIONS.filter((x) => !x.mode).reduce((n, x) => n + catsInMission(x), 0);
    expect(TOTAL_CATS).toBe(sum);
    expect(TOTAL_CATS).toBeGreaterThan(300);
  });

  it("meridian counts each mission's best once", () => {
    let p = defaultProfile();
    p = recordCats(p, m('a1m1'), 5, 0);
    p = recordCats(p, m('a1m1'), 3, 0);
    expect(p.cats.best.a1m1).toBe(5);
    expect(p.cats.total).toBe(8);
    expect(meridianHeld(p)).toBe(TOTAL_CATS - 5);
    p = recordCats(p, veteranMission(m('a1m2')), 9, 0);
    p = recordCats(p, { ...m('a1m2'), id: 'surge', mode: 'surge' }, 9, 0);
    expect(p.cats.best.a1m2).toBeUndefined();
    expect(p.cats.total).toBe(26);
    p.cats.best = Object.fromEntries(MISSIONS.map((x) => [x.id, 999]));
    expect(meridianHeld(p)).toBe(0);
  });

  it('taken cats are owed to the same act', () => {
    let p = recordCats(defaultProfile(), m('a1m2'), 3, 4);
    expect(p.cats.owed[1]).toBe(4);
    expect(owedCage(p, m('a1m3'))).toBe(4);
    p = takeOwed(p, m('a1m3'));
    expect(owedCage(p, m('a1m4'))).toBe(0);
  });

  it('a veteran or surge battle never owes cats', () => {
    const p = recordCats(defaultProfile(), veteranMission(m('a1m2')), 0, 4);
    expect(p.cats.owed[1] ?? 0).toBe(0);
  });

  it('owed cats roll into the next act', () => {
    const p = recordCats(defaultProfile(), m('a1m9'), 2, 3);
    expect(owedCage(p, m('a1m9'))).toBe(0);
    expect(owedCage(p, m('a2m1'))).toBe(3);
    const q = takeOwed(p, m('a2m1'));
    expect(q.cats.owed[1] ?? 0).toBe(0);
  });

  it('after the last battle owed cats are credited in the ending', () => {
    const p = recordCats(defaultProfile(), m('a5m8'), 4, 2);
    expect(finaleOwed(p)).toBe(2);
  });

  it('the ending credits the owed cats once', () => {
    const p = recordCats(defaultProfile(), m('a5m8'), 4, 2);
    expect(creditFinale(p)).toBe(2);
    expect(p.cats.total).toBe(6);
    expect(finaleOwed(p)).toBe(0);
    expect(creditFinale(p)).toBe(0);
    expect(p.cats.total).toBe(6);
  });

  it('migrates a save from before the cats', () => {
    const won = ['a1m1', 'a1m2', 'a1m3', 'a1m4', 'a1m5', 'a1m6', 'a1m7', 'a1m8', 'a1m9', 'a2m1'];
    const missions = Object.fromEntries(won.map((id) => [id, { stars: 2, wins: 1, plays: 1, bestKills: 50 }]));
    const old = JSON.stringify({ version: 2, recruits: ['dot'], squad: ['dot'], recruitLevels: { dot: 3 }, missions });
    const p = parseProfile(old)!;
    for (const id of won) expect(p.cats.best[id], id).toBe(catsInMission(m(id)));
    expect(p.introSeen).toBe(false);
    expect([...p.recruits].sort()).toEqual(['brick', 'dot', 'mara']);
    expect(p.recruitLevels.dot).toBe(3);
    expect(p.beats).toEqual(['bell']);
  });

  it('keeps cats, the intro and beats through a save and load', () => {
    let p = recordCats(defaultProfile(), m('a1m2'), 3, 4);
    p.introSeen = true;
    p.beats = ['intro'];
    p = parseProfile(JSON.stringify(p))!;
    expect(p.cats).toEqual({ best: { a1m2: 3 }, total: 3, owed: { 1: 4 } });
    expect(p.introSeen).toBe(true);
    expect(p.beats).toEqual(['intro']);
  });

  it('every cat home is recorded only when none were taken', () => {
    const all = catsInMission(m('a1m2'));
    const won = () => ({ stars: 2, wins: 1, plays: 1, bestKills: 10, veteran: false });
    let p = defaultProfile();
    p.missions.a1m2 = won();
    p = recordCats(p, m('a1m2'), all, 2);
    expect(p.missions.a1m2.allCats ?? false).toBe(false);
    p = recordCats(p, m('a1m2'), all - 1, 0);
    expect(p.missions.a1m2.allCats ?? false).toBe(false);
    p = recordCats(p, m('a1m2'), all, 0);
    expect(p.missions.a1m2.allCats).toBe(true);
    p = recordCats(p, m('a1m2'), 0, 3);
    expect(p.missions.a1m2.allCats).toBe(true);
    expect(parseProfile(JSON.stringify(p))!.missions.a1m2.allCats).toBe(true);
  });
});

describe('every slice battle is a rescue', () => {
  const win = (over: Partial<MissionResult> = {}): MissionResult => ({
    victory: true, wavesCleared: 3, totalWaves: 3, kills: 40, headshots: 5, accuracy: 0.5,
    bunkerFraction: 0.2, supportsUsed: [], earned: 0, cats: 8, taken: 0, ...over,
  });
  const bonus = { kind: 'headshots', count: 1 } as const;

  it('the waves end with too few cats home: lost, TOO FEW CATS HOME', () => {
    expect(rescueVerdict(4, 5)).toEqual({ won: false, failReason: 'TOO FEW CATS HOME' });
    expect(rescueVerdict(5, 5).won).toBe(true);
  });

  it('stars: 1 for the win, +1 for every cat home, +1 for the twist', () => {
    expect(starsFor(bonus, win(), { goal: 5, home: 8, total: 8, taken: 0 })).toBe(3);
    expect(starsFor(bonus, win(), { goal: 5, home: 7, total: 8, taken: 0 })).toBe(2);
    expect(starsFor(bonus, win({ twistFailed: true }), { goal: 5, home: 8, total: 8, taken: 0 })).toBe(2);
    expect(starsFor(bonus, win({ victory: false }), { goal: 5, home: 8, total: 8, taken: 0 })).toBe(0);
    // Without cats the old rule stands (the bunker star).
    expect(starsFor(bonus, win({ bunkerFraction: 0.9 }))).toBe(3);
  });

  it('every campaign mission is won with cats home: 60% of its cats, or what a rescue battle names', () => {
    for (const x of MISSIONS) {
      if (x.mode) {
        expect(x.catGoal, x.id).toBeUndefined();
        continue;
      }
      const total = catsInMission(x);
      const want = x.objective.kind === 'rescue' ? Math.min(x.objective.cats, total) : Math.ceil(0.6 * total);
      expect(x.catGoal, x.id).toBe(want);
      expect(x.catGoal!, x.id).toBeGreaterThanOrEqual(1);
      expect(x.catGoal!, x.id).toBeLessThanOrEqual(total);
    }
  });

  it('cats still running when the last wave ends count toward the goal on a win', () => {
    const running = [{ x: 0, z: 20, hiding: false, home: false }, { x: 1, z: 30, hiding: true, home: false }, { x: 0, z: 3, hiding: false, home: true }];
    expect(rescueVerdict(settleCats(running, true), 3).won).toBe(true);
  });

  it('an old save with 3 stars keeps them after a 1-star win', () => {
    const p = defaultProfile();
    p.missions.a1m1 = { stars: 3, wins: 1, plays: 1, bestKills: 10, veteran: false };
    applyResult(p, m('a1m1'), win({ cats: 1, taken: 3, headshots: 0 }));
    expect(p.missions.a1m1.stars).toBe(3);
  });
});
