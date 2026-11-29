import { describe, expect, it } from 'vitest';
import { shot, pass } from '../scoring/shot.fixture';
import { advanceMissions, bonusCoins, ensureMissions, freshMissions, missionCoins, type MissionGate, type MissionsState } from './Missions';

const days = Array.from({ length: 30 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
const allOpen: MissionGate = { bend: true, air: true, pass: true, rush: true, chancesLeft: 9, starsLeft: 30 };
const nothingTaught: MissionGate = { bend: false, air: false, pass: false, rush: false, chancesLeft: 9, starsLeft: 30 };

describe('today\'s missions', () => {
  it('are three, the first always the goals, and the same for the same day', () => {
    const a = freshMissions('2026-12-01', 1, allOpen);
    expect(a.list).toHaveLength(3);
    expect(a.list[0]).toMatchObject({ id: 'goals', target: 5, progress: 0, done: false });
    expect(new Set(a.list.map((m) => m.id)).size).toBe(3);
    expect(freshMissions('2026-12-01', 1, allOpen)).toEqual(a);
  });

  it('never ask for a trick the player has not learnt, or a rush they cannot play yet', () => {
    for (const day of days) {
      const ids = freshMissions(day, 1, nothingTaught).list.map((m) => m.id);
      expect(ids.some((id) => ['bend', 'lob', 'pass', 'rush'].includes(id)), day).toBe(false);
    }
  });

  it('never ask for new chances when none are left, and never both new chances and new stars', () => {
    const none: MissionGate = { ...allOpen, chancesLeft: 0 };
    for (const day of days) {
      const ids = freshMissions(day, 1, none).list.map((m) => m.id);
      expect(ids).not.toContain('clears');
      expect(ids.includes('clears') && ids.includes('stars')).toBe(false);
    }
  });

  it('varies from day to day, when everything is open', () => {
    const seen = new Set(days.flatMap((d) => freshMissions(d, 1, allOpen).list.map((m) => m.id)));
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  it('keeps the saved set on the same day, and makes a fresh one on the next', () => {
    const saved: MissionsState = freshMissions('2026-12-01', 1, allOpen);
    expect(ensureMissions(saved, '2026-12-01', 1, allOpen)).toEqual(saved);
    const next = ensureMissions(saved, '2026-12-02', 1, allOpen);
    expect(next.day).toBe('2026-12-02');
    expect(next.list.every((m) => m.progress === 0 && !m.done)).toBe(true);
    expect(next.bonus).toBe(false);
  });
});

describe('advancing missions', () => {
  const state = (list: MissionsState['list']): MissionsState => ({ day: '2026-12-01', stage: 1, list, bonus: false });

  it('finishes the goals mission once, on the fifth goal', () => {
    let s = state([
      { id: 'goals', target: 5, progress: 0, done: false },
      { id: 'rocket', target: 1, progress: 0, done: false },
      { id: 'post', target: 1, progress: 0, done: false },
    ]);
    for (let i = 0; i < 4; i++) {
      const r = advanceMissions(s, { kind: 'goal', facts: shot() });
      expect(r.done).toEqual([]);
      s = r.state;
    }
    const fifth = advanceMissions(s, { kind: 'goal', facts: shot() });
    expect(fifth.done.map((m) => m.id)).toEqual(['goals']);
    expect(advanceMissions(fifth.state, { kind: 'goal', facts: shot() }).done).toEqual([]);
  });

  it('counts a curled goal for curl, and a goal after a pass for the pass mission', () => {
    const s = state([
      { id: 'goals', target: 5, progress: 0, done: false },
      { id: 'bend', target: 1, progress: 0, done: false },
      { id: 'pass', target: 1, progress: 0, done: false },
    ]);
    const r = advanceMissions(s, { kind: 'goal', facts: shot({ turned: 0.5, passes: [pass(0, 1)] }) });
    expect(r.done.map((m) => m.id).sort()).toEqual(['bend', 'pass']);
  });

  it('takes the best run of the rush, not the sum of runs', () => {
    const s = state([
      { id: 'goals', target: 5, progress: 0, done: false },
      { id: 'rush', target: 5, progress: 0, done: false },
      { id: 'matchday', target: 1, progress: 0, done: false },
    ]);
    const first = advanceMissions(s, { kind: 'rush-over', goals: 2 });
    const second = advanceMissions(first.state, { kind: 'rush-over', goals: 5 });
    expect(second.state.list.find((m) => m.id === 'rush')).toMatchObject({ progress: 5, done: true });
    expect(second.done.map((m) => m.id)).toEqual(['rush']);
  });

  it('pays the bonus once, when the last of the three is finished', () => {
    const s = state([
      { id: 'goals', target: 5, progress: 4, done: false },
      { id: 'matchday', target: 1, progress: 0, done: false },
      { id: 'post', target: 1, progress: 1, done: true },
    ]);
    const finished = advanceMissions(s, { kind: 'goal', facts: shot() });
    expect(finished.bonus).toBe(false);
    const last = advanceMissions(finished.state, { kind: 'matchday-done' });
    expect(last.bonus).toBe(true);
    expect(advanceMissions(last.state, { kind: 'matchday-done' }).bonus).toBe(false);
  });

  it('pays coins that grow with the stage', () => {
    expect([missionCoins(1), missionCoins(5)]).toEqual([30, 70]);
    expect([bonusCoins(1), bonusCoins(5)]).toEqual([100, 200]);
  });
});
