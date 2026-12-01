import type { LevelDefinition } from '../../src/levels/LevelDefinition';
import { generateChance } from '../../src/levels/generate';
import { stageDef } from '../career';
import type { ClubId } from '../clubs';
import { CAREER_SEEDS } from './careerSeeds';

/** Your keeper's speed in each stage: the bigger the venue, the quicker the keeper. */
const KEEPER: Readonly<Record<3 | 4 | 5, number>> = { 3: 210, 4: 220, 5: 230 };

const two = (n: number): string => String(n).padStart(2, '0');

type Pick = { seed: number; target: number };

/**
 * The n-th chance (1 to 10) of a career stage, from its proved seed: the generator's layout on the stage's pitch, with
 * the stage's name, and the second star at the seed's honest target.
 */
export function careerChance(stage: 3 | 4 | 5, n: number, name: string, pick: Pick): LevelDefinition {
  const s = stageDef(stage);
  const def = generateChance(pick.seed, 3, { tier: stage, keeper: KEEPER[stage], opponents: s.rivals, stage });
  return { ...def, id: `w${stage}-${two(n)}`, name, hint: '', world: s.name, stars: [pick.target, pick.target] };
}

/** How many opponents a chance puts on the pitch. */
const defenders = (def: LevelDefinition): number => def.mechanics.filter((m) => m.type === 'rival').length;

/**
 * A stage's ten chances from its ten proved seeds: the one with the most defenders is the boss, played under the final's
 * name and hint against its own club, and the other nine lead up to it in order. Naming and the club change no physics,
 * so the boss stays as proved as the rest.
 */
export function careerStage(stage: 3 | 4 | 5, names: readonly string[], boss: { name: string; hint: string; rival: ClubId }): LevelDefinition[] {
  const picks = CAREER_SEEDS[stage];
  if (picks.length === 0) return [];
  const crowd = picks.map((pick) => defenders(careerChance(stage, 1, '', pick)));
  const hardest = crowd.indexOf(Math.max(...crowd));
  const lead = picks.filter((_, i) => i !== hardest).map((pick, i) => careerChance(stage, i + 1, names[i], pick));
  const last = careerChance(stage, picks.length, boss.name, picks[hardest]);
  return [...lead, { ...last, hint: boss.hint, rival: boss.rival, boss: true }];
}
