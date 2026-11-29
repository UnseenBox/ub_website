import { describe, expect, it } from 'vitest';
import { CLUBS, NATIONS, OPPONENTS } from '../../data/clubs';
import { CHAMPION_TITLE, STAGES, stageDef, teamKit } from '../../data/career';
import { LEVELS } from '../../data/levels/matches';

describe('the five stages', () => {
  it('run from the neighbourhood to the World Final', () => {
    expect(STAGES.map((s) => s.name)).toEqual(['THE NEIGHBOURHOOD', 'THE DIRT PITCH', 'THE CITY STADIUM', 'THE NATIONAL TEAM', 'THE WORLD FINAL']);
    expect(STAGES.map((s) => s.title)).toEqual(['STREET KID', 'SUNDAY LEAGUER', 'KORA FC PRO', 'NATIONAL STAR', 'NATIONAL CAPTAIN']);
    expect(STAGES.map((s) => [s.stage, s.venue, s.tier, s.chances])).toEqual([
      [1, 'street', 1, 12],
      [2, 'dirt', 2, 12],
      [3, 'stadium', 3, 10],
      [4, 'arena', 4, 10],
      [5, 'final', 5, 10],
    ]);
    expect(CHAMPION_TITLE).toBe('WORLD CHAMPION');
  });

  it('need a ticket from stage 2 on, and pay more each stage', () => {
    expect(STAGES.map((s) => s.ticket?.price ?? 0)).toEqual([0, 150, 300, 450, 600]);
    expect(STAGES.map((s) => s.reward)).toEqual([150, 250, 350, 500, 1000]);
    expect(STAGES.map((s) => s.story !== null)).toEqual([false, true, true, true, true]);
  });

  it('dress your team in KORA FC yellow at the city stadium and outside the career', () => {
    expect(teamKit(3)).toEqual(CLUBS.kora.kit);
    expect(teamKit(undefined)).toEqual(CLUBS.kora.kit);
  });

  it('keeps the opponents of the other modes to the ten clubs', () => {
    expect(OPPONENTS).toHaveLength(10);
    expect(OPPONENTS.some((id) => NATIONS.includes(id))).toBe(false);
  });

  it('marks every chance of the first two stages', () => {
    for (const def of LEVELS.slice(0, 12)) expect([def.stage, def.venue, def.world]).toEqual([1, 'street', 'THE NEIGHBOURHOOD']);
    for (const def of LEVELS.slice(12, 24)) expect([def.stage, def.venue, def.world]).toEqual([2, 'dirt', 'THE DIRT PITCH']);
  });

  it('gives each stage its own opponents', () => {
    expect(stageDef(1).rivals.slice().sort()).toEqual(['corniche', 'derb-lions', 'medina-united', 'port-sharks', 'souk-stars']);
    expect(stageDef(2).rivals.slice().sort()).toEqual(['atlas-city', 'derb-lions', 'north-star', 'oasis-rovers', 'riverside']);
    expect(stageDef(4).rivals).toEqual(NATIONS);
  });
});
