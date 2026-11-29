import type { GuideDef } from '../levels/LevelDefinition';

/**
 * The curl slider and the lob buttons are not on the screen until the game has a use for them: a chance that teaches one
 * brings it in (`reveal` names the newcomer), and it stays once the player has scored with it.
 */
export function controlsShown(taught: { bend: boolean; air: boolean }, guide: GuideDef | undefined): { bend: boolean; air: boolean; reveal: 'bend' | 'air' | null } {
  const lesson = guide?.move === 'bend' || guide?.move === 'air' ? guide.move : null;
  return {
    bend: taught.bend || lesson === 'bend',
    air: taught.air || lesson === 'air',
    reveal: lesson && !taught[lesson] ? lesson : null,
  };
}
