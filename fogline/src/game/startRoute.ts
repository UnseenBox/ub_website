// Where the game opens once loading is done.

import { MISSIONS } from '../data/missions';
import type { IntroData } from '../data/storyBeats';
import type { ProfileData } from '../systems/Profile';

export interface Route {
  scene: string;
  data?: object;
}

/**
 * On CrazyGames a new player lands straight in the first fight, by way of the opening the first
 * time. Everyone else starts at the menu.
 */
export function startRoute(p: ProfileData, crazy: boolean): Route {
  const fresh = !Object.values(p.missions).some((r) => r.plays > 0);
  if (!crazy || !fresh) return { scene: 'Menu' };
  const fight: Route = { scene: 'Game', data: { missionId: MISSIONS[0].id } };
  return p.introSeen ? fight : { scene: 'Intro', data: { beat: 'intro', then: fight } satisfies IntroData };
}
