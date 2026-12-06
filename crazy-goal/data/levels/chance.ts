import type { ClubId } from '../clubs';
import type { GuideDef, LevelDefinition, MechanicDef, MechLook, Point, Stage, Theme, Tier, Venue, WallDef } from '../../src/levels/LevelDefinition';
import { stageDef } from '../career';
import type { RivalAct } from '../../src/mechanics/Rival';
import type { BonusId } from '../../src/scoring/Bonus';
import { m, PITCH, pitchOf } from './pitch';
import { roundedRect } from './shapes';

/** How the chances of the worlds are written: positions in metres from the goal (`m`), everything else by name. */
export interface ChanceSpec {
  id: string;
  name: string;
  hint: string;
  tier: Tier;
  /** Where the ball starts. */
  ball: Point;
  /** The Crazy Score for the second star. */
  target: number;
  /** The crazy task for the third. */
  task: BonusId;
  /** The club in the way. */
  rival: ClubId;
  touches?: number;
  mates?: MechanicDef[];
  rivals?: MechanicDef[];
  /** A man in goal (default, faster in bigger stadiums), Mimi, or nobody. */
  keeper?: { speed: number; standOff?: number } | 'mimi' | null;
  walls?: WallDef[];
  /** Anything else on the pitch: puddles, drums, a mower. */
  extras?: MechanicDef[];
  theme?: Theme;
  guide?: GuideDef;
  /** The kicker runs on after the first pass (a one-two). */
  starterRun?: { to: Point; speed: number };
  boss?: boolean;
  /** The career stage: its venue, look and name come from data/career.ts. */
  stage?: Stage;
  /** Where it is played, when no stage says: the museum is a heist. */
  venue?: Venue;
}

const THEMES: Readonly<Record<Tier, Theme>> = { 1: 'stadium', 2: 'stadium', 3: 'night', 4: 'stadium', 5: 'sunset' };

/** How far a heist room's corners are cut, in world units. */
const ROOM_CORNER = 24;

export function chance(s: ChanceSpec): LevelDefinition {
  const speed = 160 + 15 * (s.tier - 1);
  const keeper: MechanicDef[] = s.keeper === null ? [] : s.keeper === 'mimi' ? [{ type: 'cat', speed }] : [{ type: 'keeper', ...(s.keeper ?? { speed }) }];
  const venue = s.venue ?? (s.stage ? stageDef(s.stage).venue : undefined);
  const pitch = pitchOf(s.tier);
  // A heist is played in a room, not on a pitch: square corners, only just cut so the ball never wedges in them.
  if (venue === 'museum') pitch.boundary = roundedRect(pitch.arena, pitch.goal, ROOM_CORNER, 2);
  return {
    id: s.id,
    name: s.name,
    hint: s.hint,
    world: s.stage ? stageDef(s.stage).name : PITCH[s.tier].name,
    venue,
    ...pitch,
    tier: s.tier,
    stage: s.stage,
    ballStart: s.ball,
    theme: s.theme ?? (s.stage ? stageDef(s.stage).theme : THEMES[s.tier]),
    walls: s.walls ?? [],
    // Teammates first, so their places in the level run in the order they are written.
    mechanics: [...(s.mates ?? []), ...(s.rivals ?? []), ...(s.extras ?? []), ...keeper],
    stars: [s.target, s.target],
    task: s.task,
    rival: s.rival,
    touches: s.touches,
    guide: s.guide,
    starterRun: s.starterRun && { ...s.starterRun.to, speed: s.starterRun.speed },
    boss: s.boss,
  };
}

export const mate = (at: Point, run?: { to: Point; speed: number }): MechanicDef => (run ? { type: 'mate', ...at, run: { ...run.to, speed: run.speed } } : { type: 'mate', ...at });

export const rival = (at: Point, act?: RivalAct, o: { to?: Point; speed?: number; step?: number; look?: MechLook; sight?: { range: number; spread: number } } = {}): MechanicDef => ({ type: 'rival', ...at, ...(act ? { act } : {}), ...o });

/** `n` defenders shoulder to shoulder across the way to goal. */
export const wallOf = (centre: Point, n: number, act?: RivalAct): MechanicDef[] => Array.from({ length: n }, (_, i) => rival({ x: Math.round(centre.x + (i - (n - 1) / 2) * 48), y: centre.y }, act));

/** A patch of ground between two corners given in metres. */
export function zone(type: 'water' | 'ice' | 'grass' | 'sand', x1: number, y1: number, x2: number, y2: number, look?: MechLook): MechanicDef {
  const patch = { ...m((x1 + x2) / 2, (y1 + y2) / 2), w: Math.abs(x2 - x1) * 40, h: Math.abs(y2 - y1) * 40, ...(look ? { look } : {}) };
  return type === 'sand' ? { type, ...patch } : { type, ...patch };
}
