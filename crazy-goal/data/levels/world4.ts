import type { LevelDefinition } from '../../src/levels/LevelDefinition';
import { careerStage } from './careerChance';

/**
 * STAGE 4, THE NATIONAL TEAM (tier 4, the arena): your country's shirt. Nine chances and the boss, all from proved seeds
 * (careerSeeds.ts).
 */
const NAMES = [
  'CALL-UP',
  'FIRST CAP',
  'TRAINING CAMP',
  'FRIENDLY',
  'QUALIFIER',
  'GROUP STAGE',
  'ROUND OF 16',
  'QUARTER FINAL',
  'LAST FOUR',
] as const;

export const WORLD4: readonly LevelDefinition[] = careerStage(4, NAMES, { name: 'CONTINENTAL FINAL', hint: 'THE WHOLE COUNTRY IS WATCHING.', rival: 'red-falcons' });
