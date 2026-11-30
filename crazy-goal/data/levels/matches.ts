import type { LevelDefinition } from '../../src/levels/LevelDefinition';
import { bossIndices } from '../../src/progression/Worlds';
import { WORLD1 } from './world1';
import { WORLD2 } from './world2';
import { WORLD3 } from './world3';
import { WORLD4 } from './world4';
import { WORLD5 } from './world5';

/**
 * The campaign of CRAZY KORA: chances, world after world. World 1, THE HOUMA GROUND, teaches on the pitch;
 * World 2, TOWN GROUND, grows the stadium and brings the abilities; Worlds 3 to 5 are the career stages THE CITY
 * STADIUM, THE NATIONAL TEAM and THE WORLD FINAL. (The old walled matches are kept in git, tag `kora-walled-matches-v1`.)
 */
export const LEVELS: readonly LevelDefinition[] = markBosses([...WORLD1, ...WORLD2, ...WORLD3, ...WORLD4, ...WORLD5]);

/** The last level of each world is its boss match. */
function markBosses(list: readonly LevelDefinition[]): readonly LevelDefinition[] {
  const boss = new Set(bossIndices(list.length));
  return list.map((def, i) => (boss.has(i) ? { ...def, boss: true } : def));
}
