import type { LevelDefinition } from '../../src/levels/LevelDefinition';
import { bossIndices } from '../../src/progression/Worlds';
import { WORLD1 } from './world1';
import { WORLD2 } from './world2';

/**
 * The campaign of CRAZY KORA: chances, world after world. World 1, THE HOUMA GROUND, teaches on the pitch;
 * World 2, TOWN GROUND, grows the stadium and brings the abilities. (The old walled matches are kept in git, tag
 * `kora-walled-matches-v1`.)
 */
export const LEVELS: readonly LevelDefinition[] = markBosses([...WORLD1, ...WORLD2]);

/** The last level of each world is its boss match. */
function markBosses(list: readonly LevelDefinition[]): readonly LevelDefinition[] {
  const boss = new Set(bossIndices(list.length));
  return list.map((def, i) => (boss.has(i) ? { ...def, boss: true } : def));
}
