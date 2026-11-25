import type { Goal } from '../goal/Goal';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { Keeper, MIMI } from './Keeper';

export const CAT_RADIUS = MIMI.radius;

/** Mimi, the neighbourhood cat: a keeper with her own numbers, and no dive. */
export class Cat extends Keeper {
  constructor(def: { speed: number }, world: PhysicsWorld, goal: Goal) {
    super({ ...MIMI, speed: def.speed }, world, goal);
  }
}
