import { nextKick } from '../core/Chance';
import { MATE } from '../mechanics/Mate';
import { RIVAL } from '../mechanics/Rival';
import { replayChance, type ChanceRoute } from './chanceSweep';
import type { LevelDefinition } from './LevelDefinition';

export { layoutProblems } from './layout';

/** The rules every chance must keep, apart from being winnable. Used by the validator and its tests. */

/** Where a kick after a pass would start inside someone: a defender within his press gap, or another teammate. */
export function passSpotProblems(def: LevelDefinition, routes: readonly ChanceRoute[]): string[] {
  const problems = new Set<string>();
  for (const route of routes) {
    for (let k = 1; k < route.legs.length; k++) {
      const at = replayChance(def, route.legs.slice(0, k));
      nextKick(at.level, at.ball, at.chance);
      const ball = at.ball.body;
      for (const r of at.level.rivals) {
        const d = Math.hypot(r.body.x - ball.x, r.body.y - ball.y);
        if (d < RIVAL.pressGap - 0.5) problems.add(`a kick from mate ${at.chance.kicker} starts ${Math.round(d)} from a defender`);
      }
      for (const m of at.level.mates) {
        if (m.index === at.chance.kicker) continue;
        const d = Math.hypot(m.x - ball.x, m.y - ball.y);
        if (d < MATE.control) problems.add(`a kick from mate ${at.chance.kicker} starts ${Math.round(d)} from mate ${m.index}`);
      }
    }
  }
  return [...problems];
}

/** The value `p` of the way (0 to 1) along the sorted scores. */
export function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
}
