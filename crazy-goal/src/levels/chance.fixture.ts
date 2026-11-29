import { m, pitchOf } from '../../data/levels/pitch';
import type { LevelDefinition } from './LevelDefinition';

/** A fair little chance for the tests: a teammate out to the right, three defenders ahead, a man in goal. */
export const FIXTURE: LevelDefinition = {
  id: 'fixture',
  name: 'fixture',
  hint: '',
  ...pitchOf(1),
  ballStart: m(0, 12),
  walls: [],
  mechanics: [
    { type: 'mate', ...m(5, 8) },
    { type: 'rival', ...m(-1.6, 7) },
    { type: 'rival', ...m(0, 7) },
    { type: 'rival', ...m(1.6, 7) },
    { type: 'keeper', speed: 160 },
  ],
  stars: [4000, 4000],
  task: 'every-mate',
  tier: 1,
};
