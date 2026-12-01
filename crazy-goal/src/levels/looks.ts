import type { MechanicDef, MechLook } from './LevelDefinition';

/** The crazy elements are old mechanics in new clothes: which mechanic each look may dress. */
export const LOOK_TYPE: Readonly<Record<MechLook, MechanicDef['type']>> = {
  mimi: 'rival',
  invader: 'rival',
  mower: 'scooter',
  camera: 'scooter',
  drum: 'bumper',
  sprinkler: 'spinner',
  rebounder: 'tyre',
  mud: 'sand',
  tunnel: 'pipe',
};
