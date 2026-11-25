import type { ArenaDef, BoundaryDef, GoalDef, Point, Tier } from '../../src/levels/LevelDefinition';
import { roundedRect } from './shapes';

/** The five pitch sizes. Tier 1 fits one screen; tiers 2 to 5 are bigger than the view and the camera follows the ball. */
export const PITCH: Readonly<Record<Tier, { w: number; h: number; name: string; follow: boolean }>> = {
  1: { w: 760, h: 1000, name: 'THE HOUMA GROUND', follow: false },
  2: { w: 1000, h: 1400, name: 'TOWN GROUND', follow: true },
  3: { w: 1200, h: 1800, name: 'CITY STADIUM', follow: true },
  4: { w: 1400, h: 2100, name: 'NATIONAL ARENA', follow: true },
  5: { w: 1600, h: 2400, name: 'WORLD FINAL', follow: true },
};

/** Metres from the goal centre: `y` runs out from the goal line. 40 world units to the metre. */
export const m = (x: number, y: number): Point => ({ x: 800 + x * 40, y: 170 + y * 40 });

/** A fresh arena, goal and rounded boundary for a tier. */
export function pitchOf(tier: Tier): { arena: ArenaDef; goal: GoalDef; boundary: BoundaryDef } {
  const { w, h } = PITCH[tier];
  const arena: ArenaDef = { x: 800 - w / 2, y: 170, w, h };
  const goal: GoalDef = { x: 800, lineY: 170, width: 220, depth: 64 };
  return { arena, goal, boundary: roundedRect(arena, goal) };
}
