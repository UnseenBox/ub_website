import { describe, expect, it } from 'vitest';
import { surgeMission } from '../systems/Retention';
import { defaultProfile } from '../systems/Profile';
import { MISSIONS } from './missions';
import { SIDE_QUESTS } from './quests';
import { MISSION_VIEWS, VIEWS, viewFor } from './viewpoints';

describe('where a battle is fought from', () => {
  it('names a real place for every mission and side quest', () => {
    for (const m of [...MISSIONS, ...SIDE_QUESTS.map((q) => q.mission)]) {
      expect(MISSION_VIEWS[m.id], m.id).toBeDefined();
      expect(VIEWS[viewFor(m)].name).toBeTruthy();
    }
  });

  it('never uses the same place two missions running', () => {
    for (let i = 1; i < MISSIONS.length; i++) {
      expect(viewFor(MISSIONS[i]), `${MISSIONS[i - 1].id} then ${MISSIONS[i].id}`).not.toBe(viewFor(MISSIONS[i - 1]));
    }
  });

  it('shows every place in the first act, and the bunker only now and then', () => {
    const first = new Set(MISSIONS.filter((m) => m.act === 1).map(viewFor));
    expect(first.size).toBe(Object.keys(VIEWS).length);
    const bunkers = MISSIONS.filter((m) => viewFor(m) === 'bunker').length;
    expect(bunkers / MISSIONS.length).toBeLessThan(0.25);
  });

  it('puts a fog surge where its mission was fought', () => {
    const p = defaultProfile();
    for (const m of MISSIONS.slice(0, 20)) p.missions[m.id] = { stars: 3, wins: 1, plays: 1, bestKills: 0, veteran: false };
    const surge = surgeMission(p, '2027-03-01')!;
    const bases = MISSIONS.filter((m) => m.location === surge.location && m.place === surge.place);
    expect(surge.view).toBeDefined();
    expect(bases.map(viewFor)).toContain(viewFor(surge));
  });
});
