import { AWAY_KEEPER, CLUBS, type Kit } from '../../data/clubs';
import { teamKit } from '../../data/career';
import type { Ball } from '../ball/Ball';
import type { ChanceState } from '../core/Chance';
import type { GameState } from '../core/GameState';
import { clamp, damp } from '../core/math';
import type { Level } from '../levels/Level';
import { Cat } from '../mechanics/Cat';
import { Keeper } from '../mechanics/Keeper';
import { Mate } from '../mechanics/Mate';
import type { Mechanic } from '../mechanics/Mechanic';
import { Rival } from '../mechanics/Rival';
import { isHeist } from './HeistArt';
import type { Footballer, Outfit, Pose } from './PlayerArt';

/**
 * How each player on the pitch looks this frame, read from what his mechanic is doing. Nothing here is gameplay: what
 * it remembers between frames only smooths the picture (a turn, a landing, a step back off the ball).
 */

export interface PitchScene {
  level: Level;
  ball: Ball;
  /** The chance in hand and the state of play: together they say who can receive the next kick. */
  chance: ChanceState;
  state: GameState;
  /** The mate the aim line lights up (his place in `Level.mates`), or -1. */
  aimed: number;
}

/** The man on the ball is drawn at least this far from it, so that he never covers it. */
export const HOLD_GAP = 44;
/** A ball slower than this, on the ground and that close, is at his feet. */
const HELD_SPEED = 60;
/** The starter is the number 10. */
const MATE_NUMBERS = [10, 7, 9, 8, 11] as const;
const RIVAL_NUMBERS = [4, 5, 2, 3, 6, 8] as const;
/** How far a diving keeper leans out of the line, towards the shooter, in radians. */
export const DIVE_TILT = 0.22;
/** He is seen to dive only once he crosses faster than this share of his foot speed, more than any pacing or braking. */
const DIVE_LEAN = 0.5;
/** How far to either side an upright keeper turns to watch the ball, in radians. */
const KEEPER_TURN = 0.6;
/** A gap longer than this between two frames, or a hop further than `LEAP`, and nothing is eased. */
const STALE = 0.25;
const LEAP = 90;
const DOWN = Math.PI / 2;

interface Memory {
  time: number;
  x: number;
  y: number;
  facing: number;
  air: number;
  /** The step back off the ball. */
  ox: number;
  oy: number;
  /** The way a slide or a dive set off, held until it is over. */
  held: number | null;
}

const memories = new WeakMap<Mechanic, Memory>();

/** The crew: a dark striped top. The guards: a navy uniform with gold trim. */
export const CREW_KIT: Kit = { shirt: '#1f2230', trim: '#f4f4f4', shorts: '#2a2d3d', number: '#ffffff' };
const GUARD_KIT: Kit = { shirt: '#24365e', trim: '#f2c14a', shorts: '#1a2744', number: '#f2c14a' };

/** What a frame asks of the picture, before any easing. */
interface Want {
  x: number;
  y: number;
  pose: Pose;
  kit: Kit;
  num: number;
  /** In a heist: what he wears instead of a football kit. */
  outfit?: Outfit;
  /** Given how far he moved since the last frame: the way to face, or null to stay as he was. */
  facing: (dx: number, dy: number) => number | null;
  /** Where to face when there is nothing to carry on from. */
  rest: number;
  /** Face one way from the first frame of the pose to its last. */
  hold?: boolean;
  ox?: number;
  oy?: number;
}

function wantOfMate(m: Mate, scene: PitchScene): Want {
  const { ball, level } = scene;
  const dx = ball.renderX - m.x;
  const dy = ball.renderY - m.y;
  const d = Math.hypot(dx, dy);
  const toGoal = Math.atan2(level.goal.lineY - m.y, level.goal.cx - m.x);
  // He watches the ball; with it right on top of him, the goal.
  const watch = d > 4 ? Math.atan2(dy, dx) : toGoal;
  const back = !m.running && d < HOLD_GAP && ball.body.z <= 0 && ball.speed < HELD_SPEED ? HOLD_GAP - d : 0;
  return {
    x: m.x,
    y: m.y,
    pose: m.running ? 'run' : scene.chance.canReceive(m.index, scene.state) ? 'call' : 'idle',
    kit: isHeist(level.def) ? CREW_KIT : teamKit(scene.level.def.stage),
    num: MATE_NUMBERS[m.index % MATE_NUMBERS.length],
    outfit: isHeist(level.def) ? 'crew' : undefined,
    facing: (mx, my) => (!m.running ? watch : Math.hypot(mx, my) > 0.01 ? Math.atan2(my, mx) : null),
    rest: watch,
    ox: -Math.cos(watch) * back,
    oy: -Math.sin(watch) * back,
  };
}

function wantOfRival(m: Rival, scene: PitchScene): Want {
  const i = Math.max(0, scene.level.rivals.indexOf(m));
  return {
    x: m.body.x,
    y: m.body.y,
    pose: m.anim,
    kit: isHeist(scene.level.def) ? GUARD_KIT : CLUBS[scene.level.def.rival ?? 'derb-lions'].kit,
    num: RIVAL_NUMBERS[i % RIVAL_NUMBERS.length],
    outfit: isHeist(scene.level.def) ? 'guard' : undefined,
    facing: () => m.facing,
    rest: m.facing,
    // The mechanic goes on turning a fallen slider towards the ball; the body on the grass does not.
    hold: m.anim === 'slide',
  };
}

function wantOfKeeper(m: Keeper, scene: PitchScene, down: boolean): Want {
  const b = m.body;
  const dx = scene.ball.renderX - b.x;
  const dy = scene.ball.renderY - b.y;
  // A dive goes where the ball will cross his line, as his own legs do: he may still be drifting the other way as it
  // starts. With nothing to tell from that, the way he leans, or else the side the ball is on.
  const { x: bx, y: by, vx, vy } = scene.ball.body;
  const across = vy < 0 && by > b.y ? bx + vx * ((b.y - by) / vy) - b.x : 0;
  const side = Math.sign(Math.abs(across) > 4 ? across : Math.abs(m.lean) > 0.1 ? m.lean : dx) || 1;
  // A shot straight at him takes him nowhere, and he meets it on his feet. Once he has gone down, he stays down.
  const diving = m.dive > 0 && (down || m.lean * side > DIVE_LEAN);
  const watch = dy > 0 ? clamp(Math.atan2(dy, dx), DOWN - KEEPER_TURN, DOWN + KEEPER_TURN) : DOWN;
  const facing = !diving ? watch : side > 0 ? DIVE_TILT : Math.PI - DIVE_TILT;
  return { x: b.x, y: b.y, pose: diving ? 'dive' : 'idle', kit: AWAY_KEEPER, num: 1, facing: () => facing, rest: facing, hold: diving };
}

/** Whether this mechanic is drawn as a footballer. Mimi, a keeper by trade, stays a cat. */
export function isFootballer(m: Mechanic): boolean {
  return m instanceof Mate || m instanceof Rival || (m instanceof Keeper && !(m instanceof Cat));
}

/** The footballer to draw for `m` at `time` (real seconds), or null if it is not one. */
export function footballerFor(m: Mechanic, scene: PitchScene, time: number): Footballer | null {
  let k = memories.get(m);
  let want: Want;
  if (m instanceof Mate) want = wantOfMate(m, scene);
  else if (m instanceof Rival) want = wantOfRival(m, scene);
  // A held facing is how a keeper who is already down is remembered.
  else if (m instanceof Keeper && !(m instanceof Cat)) want = wantOfKeeper(m, scene, k !== undefined && k.held !== null);
  else return null;

  const air = want.pose === 'jump' ? 1 : 0;
  const ox = want.ox ?? 0;
  const oy = want.oy ?? 0;
  if (!k || time < k.time || time - k.time > STALE || Math.hypot(want.x - k.x, want.y - k.y) > LEAP) {
    // First sight, or he was put somewhere else (a restart): start from how things are.
    k = { time, x: want.x, y: want.y, facing: want.rest, air, ox, oy, held: want.hold ? want.rest : null };
    memories.set(m, k);
  } else {
    const dt = time - k.time;
    const target = want.facing(want.x - k.x, want.y - k.y);
    if (want.hold) {
      k.held ??= target ?? k.facing;
      k.facing = k.held;
    } else {
      k.held = null;
      // The short way round.
      if (target !== null) k.facing = damp(k.facing, k.facing + Math.atan2(Math.sin(target - k.facing), Math.cos(target - k.facing)), 14, dt);
    }
    k.air = damp(k.air, air, 18, dt);
    k.ox = damp(k.ox, ox, 16, dt);
    k.oy = damp(k.oy, oy, 16, dt);
    k.time = time;
    k.x = want.x;
    k.y = want.y;
  }
  return { x: want.x + k.ox, y: want.y + k.oy, facing: k.facing, kit: want.kit, pose: want.pose, t: time, num: want.num, air: k.air, outfit: want.outfit };
}
