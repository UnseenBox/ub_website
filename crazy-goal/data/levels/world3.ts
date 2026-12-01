import type { LevelDefinition } from '../../src/levels/LevelDefinition';
import { careerStage } from './careerChance';

/**
 * STAGE 3, THE CITY STADIUM (tier 3, night): BOLA FC's own ground. Nine chances and the boss, all from proved seeds
 * (careerSeeds.ts).
 */
const NAMES = [
  'FIRST START',
  'UNDER THE LIGHTS',
  'AWAY DAY',
  'THE DERBY',
  'COUNTER PUNCH',
  'HOLD THE LINE',
  'TITLE RACE',
  'CUP RUN',
  'SEMI FINAL',
] as const;

export const WORLD3: readonly LevelDefinition[] = careerStage(3, NAMES, { name: 'CITY CUP FINAL', hint: 'WIN IT FOR THE CITY.', rival: 'atlas-city' });
