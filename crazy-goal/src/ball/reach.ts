import type { Point } from '../levels/LevelDefinition';

/** Something on the move: where it will be `t` seconds from now. */
export interface Moving {
  positionAt(t: number): Point;
}

/**
 * The first target a path reaches: going along `path`, the first of `targets` any of its points comes within `radius`
 * of, as its index, or -1. Of two in reach of the same point, the one listed first. A moving target is judged where it
 * will be when the ball gets to the point. It allocates nothing.
 */
export function reachTarget(path: readonly (Point & { t?: number })[], targets: readonly (Point | Moving)[], radius: number): number {
  const reach = radius * radius;
  for (let i = 0; i < path.length; i++) {
    for (let k = 0; k < targets.length; k++) {
      const target = targets[k];
      const at = 'positionAt' in target ? target.positionAt(path[i].t ?? 0) : target;
      const dx = at.x - path[i].x;
      const dy = at.y - path[i].y;
      if (dx * dx + dy * dy <= reach) return k;
    }
  }
  return -1;
}
