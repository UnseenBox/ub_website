import type Phaser from 'phaser';
import { makeCanvasTexture } from './paint';
import { paintObstacle } from './ObstacleArt';
import { OBSTACLE_ASPECT, type Obstacle } from '../systems/Underground';

/**
 * The painted art leaves a margin around the object; the collision ellipse is this share of the canvas (measured on the
 * paintings): the sprite is drawn that much larger, so what blocks the shovel is what the player sees.
 */
export const OBSTACLE_FILL: Record<Obstacle['kind'], number> = {
  boulder: 0.78, tire: 0.8, wheel: 0.8, door: 0.82, engine: 0.78, column: 0.86,
};

/** Display size of an obstacle sprite in field units. */
export function obstacleDisplaySize(o: Obstacle): { w: number; h: number } {
  const w = (o.rx * 2) / OBSTACLE_FILL[o.kind];
  return { w, h: w / OBSTACLE_ASPECT[o.kind] };
}

/** Paints (once) the texture of one obstacle. `res` is pixels per field unit. */
export function ensureObstacleTexture(textures: Phaser.Textures.TextureManager, o: Obstacle, res: number): string {
  const key = `ob-${o.kind}-${o.seed}`;
  if (textures.exists(key)) return key;
  const { w } = obstacleDisplaySize(o);
  const pw = Math.round(Math.min(420, w * res * 1.2));
  const ph = Math.round(pw / OBSTACLE_ASPECT[o.kind]);
  makeCanvasTexture(textures, key, pw, ph, (ctx, cw, ch) => paintObstacle(ctx, o.kind, cw, ch, o.seed));
  return key;
}
