import { Goal } from '../goal/Goal';
import { MATE, towardGoal } from '../mechanics/Mate';
import { Level } from './Level';
import type { LevelDefinition, MechanicDef, Point } from './LevelDefinition';

/** Where the players of a chance may stand. Used by the validator, and by the game when it builds a chance of its own. */

/** Closest two players may stand. */
const PLAYER_GAP = 60;
/** Two defenders may stand shoulder to shoulder, as in a wall: just not inside each other. */
const WALL_GAP = 44;
/** Closest two teammates may stand: farther, so one ball can never be in both their reaches at once. */
const MATE_GAP = 70;
/** How far inside the boards every player stands. */
const EDGE_GAP = 40;
/** How far a patrolling defender's beat stays from where a teammate takes the ball. */
const PATROL_GAP = 40;

interface Spot {
  who: string;
  mate: boolean;
  rival?: boolean;
  at: Point;
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Shortest distance from `p` to the segment `a`-`b`. */
function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

const side = (a: Point, b: Point, c: Point): number => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

/** Shortest distance between two segments (0 when they cross). */
function betweenSegments(a: Point, b: Point, c: Point, d: Point): number {
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0;
  return Math.min(toSegment(a, c, d), toSegment(b, c, d), toSegment(c, a, b), toSegment(d, a, b));
}

function inside(p: Point, outline: readonly Point[]): boolean {
  let hit = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i];
    const b = outline[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

const edgeDistance = (p: Point, outline: readonly Point[]): number => Math.min(...outline.map((a, i) => toSegment(p, a, outline[(i + 1) % outline.length])));

type RivalDef = Extract<MechanicDef, { type: 'rival' }>;
type MateDef = Extract<MechanicDef, { type: 'mate' }>;

/** Everything wrong with where the players stand, before a ball is kicked. */
export function layoutProblems(def: LevelDefinition): string[] {
  const level = new Level(def);
  const goal = new Goal(def.goal);
  const problems: string[] = [];
  const mates = def.mechanics.filter((m): m is MateDef => m.type === 'mate');
  const rivals = def.mechanics.filter((m): m is RivalDef => m.type === 'rival');

  const spots: Spot[] = level.mates.map((m) => ({ who: m.index === 0 ? 'starter' : `mate ${m.index}`, mate: true, at: { x: m.x, y: m.y } }));
  rivals.forEach((r, i) => spots.push({ who: `rival ${i + 1}`, mate: false, rival: true, at: { x: r.x, y: r.y } }));
  if (level.keeper) spots.push({ who: 'keeper', mate: false, at: { x: level.keeper.body.x, y: level.keeper.body.y } });

  const apart = (a: Spot, b: Spot): void => {
    const min = a.mate && b.mate ? MATE_GAP : a.rival && b.rival ? WALL_GAP : PLAYER_GAP;
    const d = distance(a.at, b.at);
    if (d < min) problems.push(`${a.who} and ${b.who} stand ${Math.round(d)} apart (need ${min})`);
  };
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) apart(spots[i], spots[j]);
  // Where each runner ends up, against everyone who stands still.
  mates.forEach((m, i) => {
    if (!m.run) return;
    const end: Spot = { who: `mate ${i + 1} after his run`, mate: true, at: { x: m.run.x, y: m.run.y } };
    for (const other of spots) if (other.who !== `mate ${i + 1}`) apart(end, other);
    spots.push(end);
  });
  rivals.forEach((r, i) => {
    if (r.act === 'patrol' && r.to) spots.push({ who: `rival ${i + 1} at the end of his beat`, mate: false, rival: true, at: r.to });
  });
  for (const s of spots) {
    const d = edgeDistance(s.at, level.playable);
    if (!inside(s.at, level.playable) || d < EDGE_GAP) problems.push(`${s.who} is ${inside(s.at, level.playable) ? Math.round(d) : 'outside,'} from the edge (need ${EDGE_GAP} inside)`);
  }

  // A patrol never walks over the spot where a teammate takes the ball, or over a runner's path.
  const feet = (p: Point): Point => towardGoal(p, goal, MATE.feet);
  rivals.forEach((r, i) => {
    if (r.act !== 'patrol' || !r.to) return;
    for (const [j, m] of mates.entries()) {
      const end = m.run ? { x: m.run.x, y: m.run.y } : { x: m.x, y: m.y };
      const d = betweenSegments(r, r.to, feet({ x: m.x, y: m.y }), feet(end));
      if (d < PATROL_GAP) problems.push(`rival ${i + 1}'s patrol passes ${Math.round(d)} from mate ${j + 1}'s feet (need ${PATROL_GAP})`);
    }
  });
  return problems;
}
