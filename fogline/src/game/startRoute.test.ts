import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../data/missions';
import { defaultProfile } from '../systems/Profile';
import { startRoute } from './startRoute';

const first = { scene: 'Game', data: { missionId: MISSIONS[0].id } };

describe('where the game opens', () => {
  it('a new player on CrazyGames gets the intro, then the first fight', () => {
    expect(startRoute(defaultProfile(), true)).toEqual({ scene: 'Intro', data: { beat: 'intro', then: first } });
  });

  it('once the intro is seen, a player who has not finished a fight goes straight to it', () => {
    const p = defaultProfile();
    p.introSeen = true;
    expect(startRoute(p, true)).toEqual(first);
  });

  it('anyone who has played, or is not on CrazyGames, starts at the menu', () => {
    const p = defaultProfile();
    p.missions.a1m1 = { stars: 1, wins: 1, plays: 1, bestKills: 10, veteran: false };
    expect(startRoute(p, true)).toEqual({ scene: 'Menu' });
    expect(startRoute(defaultProfile(), false)).toEqual({ scene: 'Menu' });
  });
});
