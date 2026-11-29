import type { Point } from '../levels/LevelDefinition';

/**
 * The first target a path reaches: going along `path`, the first of `targets` any of its points comes within `radius`
 * of, as its index, or -1. Of two in reach of the same point, the one listed first. It allocates nothing.
 */
export function reachTarget(path: readonly Point[], targets: readonly Point[], radius: number): number {
  const reach = radius * radius;
  for (let i = 0; i < path.length; i++) {
    for (let k = 0; k < targets.length; k++) {
      const dx = targets[k].x - path[i].x;
      const dy = targets[k].y - path[i].y;
      if (dx * dx + dy * dy <= reach) return k;
    }
  }
  return -1;
}
