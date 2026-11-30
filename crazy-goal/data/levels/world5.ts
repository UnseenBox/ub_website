import type { LevelDefinition } from '../../src/levels/LevelDefinition';
import { careerStage } from './careerChance';

/**
 * STAGE 5, THE WORLD FINAL (tier 5, sunset and gold): the last tournament. Nine chances and the boss, all from proved seeds
 * (careerSeeds.ts).
 */
const NAMES = [
  'OPENING GAME',
  'GROUP OF DEATH',
  'KNOCKOUT',
  'EXTRA TIME',
  'LAST SIXTEEN',
  'LAST EIGHT',
  'LAST FOUR NIGHTS',
  'THE TUNNEL',
  'ANTHEMS',
] as const;

export const WORLD5: readonly LevelDefinition[] = careerStage(5, NAMES, { name: 'THE WORLD FINAL', hint: 'ONE KICK FROM THE DREAM.', rival: 'sun-tigers' });
