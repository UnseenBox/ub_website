import { Ball } from '../ball/Ball';
import { speedForPower, type Shot } from '../ball/ShotController';
import { ChanceState, RECEIVE_HOLD, chanceFacts, nextKick, openMates, receivePass, touchesFor, type Strike } from '../core/Chance';
import { MAX_FLIGHT, STILL_SECONDS, STILL_SPEED } from '../core/flightRules';
import { airSpeed, KICK, launchVz } from '../physics/Flight';
import { FIXED_DT } from '../physics/PhysicsWorld';
import type { RigidBody } from '../physics/RigidBody';
import { BONUS_IDS, bonusMet, type BonusId } from '../scoring/Bonus';
import { scoreShot } from '../scoring/ScoreSystem';
import { ShotAnalyzer, type ShotResult } from '../scoring/ShotAnalyzer';
import { Level } from './Level';
import type { LevelDefinition, Point } from './LevelDefinition';
import type { Kick } from './sweep';

/**
 * Plays a chance without a screen: kick by kick, by the same rules as the game, so every level can be proved
 * winnable. `playChance` replays a list of kicks; `sweepChance` searches for the kicks that win.
 */

/** One kick: where it is aimed (degrees, -90 straight up), how hard, how it is struck, and how long the player waited. */
export interface Leg {
  angle: number;
  power: number;
  kick: Kick;
  delay?: number;
}

export interface KickOutcome {
  kind: 'goal' | 'pass' | 'fail';
  /** The mate who took the pass, by his place in `Level.mates`. */
  to?: number;
  /** Where the ball ended: the receiver's feet for a pass. */
  spot: Point;
  result: ShotResult;
}

/** Strikes `ball` once and runs the street until the kick is over. Changes `level`, `ball` and `chance`. */
export function simulateKick(level: Level, ball: RigidBody, chance: ChanceState, leg: Leg): KickOutcome {
  // The player may wait before kicking: the street goes on moving.
  for (let t = 0; t < (leg.delay ?? 0); t += FIXED_DT) level.step(ball, FIXED_DT, false, null, null);
  const strike: Strike = { x: ball.x, y: ball.y, air: leg.kick.air };
  const a = (leg.angle * Math.PI) / 180;
  const dirX = Math.cos(a);
  const dirY = Math.sin(a);
  const speed = leg.kick.air ? airSpeed(leg.power) : speedForPower(leg.power);
  ball.vx = dirX * speed;
  ball.vy = dirY * speed;
  ball.angVel = 0;
  ball.z = leg.kick.air ? 0.01 : 0;
  ball.vz = leg.kick.air ? launchVz(leg.power) : 0;
  ball.bend = leg.kick.bend;
  ball.turned = 0;
  level.arm(leg.kick.boost ?? null, ball);
  const analyzer = new ShotAnalyzer();
  analyzer.begin({ launchX: ball.x, launchY: ball.y, dirX, dirY, power: leg.power, speed, spin: 0 } as Shot, level.goal);
  chance.kicked();

  const goal = level.goal;
  let passed = false;
  const finish = (scored: boolean): ShotResult => analyzer.finish(scored, ball, goal, level.hasKeeper, chanceFacts(level, chance));
  let flight = 0;
  let still = 0;
  for (;;) {
    openMates(level.mates, chance, false);
    level.step(
      ball,
      FIXED_DT,
      true,
      (_body, other, _c, impact) => {
        if (passed) return;
        analyzer.registerContact(other.surface, other.id, impact);
        if (other.surface === 'rival') chance.touchRival();
      },
      (e) => {
        if (passed) return;
        if (e.kind === 'control') {
          if (receivePass(chance, level.mates, e, strike, analyzer.bounces)) {
            analyzer.registerMechanic(e.kind);
            passed = true;
          }
          return;
        }
        analyzer.registerMechanic(e.kind);
      },
    );
    if (passed) return { kind: 'pass', to: chance.kicker, spot: level.mates[chance.kicker].feetSpot(), result: finish(false) };
    analyzer.track(ball, FIXED_DT, goal, level.keeper?.body ?? null);
    flight += FIXED_DT;
    const spot = { x: ball.x, y: ball.y };
    if (goal.contains(ball.x, ball.y)) {
      // A lofted ball above the crossbar goes over, not in.
      return ball.z > KICK.barZ ? { kind: 'fail', spot, result: finish(false) } : { kind: 'goal', spot, result: finish(true) };
    }
    if ((Math.hypot(ball.vx, ball.vy) < STILL_SPEED && ball.z <= 0) || flight > MAX_FLIGHT) {
      still += FIXED_DT;
      if (still >= STILL_SECONDS) return { kind: 'fail', spot, result: finish(false) };
    } else {
      still = 0;
    }
  }
}

interface Played {
  level: Level;
  ball: Ball;
  chance: ChanceState;
  outcomes: KickOutcome[];
}

/** A fresh level played leg by leg, holding between kicks exactly as the game does. Stops at a goal or a miss. */
function replay(def: LevelDefinition, legs: readonly Leg[]): Played {
  const level = new Level(def);
  const ball = new Ball(def.ballStart.x, def.ballStart.y);
  ball.reset(def.ballStart.x, def.ballStart.y);
  const chance = new ChanceState(touchesFor(def));
  const outcomes: KickOutcome[] = [];
  for (const leg of legs) {
    if (outcomes.length > 0) {
      if (outcomes[outcomes.length - 1].kind !== 'pass') break;
      for (let t = 0; t < RECEIVE_HOLD; t += FIXED_DT) {
        openMates(level.mates, chance, false);
        level.step(ball.body, FIXED_DT, false, null, null);
      }
      nextKick(level, ball, chance);
    }
    outcomes.push(simulateKick(level, ball.body, chance, leg));
  }
  return { level, ball, chance, outcomes };
}

export function playChance(def: LevelDefinition, legs: readonly Leg[]): { goal: boolean; outcomes: KickOutcome[] } {
  const { outcomes } = replay(def, legs);
  return { goal: outcomes.some((o) => o.kind === 'goal'), outcomes };
}

/** A way to win: the kicks, the Crazy Score and the tasks it meets. */
export interface ChanceRoute {
  legs: Leg[];
  score: number;
  tasks: BonusId[];
}

export interface SweepOptions {
  stepDeg?: number;
  powers?: readonly number[];
  /** How many different passes to each mate are followed up. */
  keepPerMate?: number;
  maxRoutes?: number;
  /** Seconds waited before each kick, tried in turn (for moving defenders). */
  delays?: readonly number[];
}

const KICKS: readonly Kick[] = [
  { air: false, bend: 0 },
  { air: false, bend: -1 },
  { air: false, bend: 1 },
  { air: true, bend: 0 },
];
/** How far either side of the straight line to a target the search aims. */
const GOAL_WINDOW = 75;
const MATE_WINDOW = 60;
/** Goals recorded from one spot before the search moves on, so one easy position cannot fill the list. */
const GOALS_PER_SPOT = 16;

/** The aim angles within `window` degrees of the line from `from` to `to`, nearest the line first. */
function around(from: Point, to: Point, window: number, step: number): number[] {
  const mid = Math.round((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI / step) * step;
  const out = [mid];
  for (let d = step; d <= window; d += step) out.push(mid - d, mid + d);
  return out;
}

/**
 * Depth-first search for winning routes: from each kick spot, shots aimed round the goal are tried for goals and
 * shots aimed round each open mate for passes; a few different passes to each mate are then followed up. If the aimed
 * search finds nothing at all, it is run once more over the whole circle (for banks off the far boards).
 */
export function sweepChance(def: LevelDefinition, o: SweepOptions = {}): ChanceRoute[] {
  const aimed = search(def, o, false);
  return aimed.length > 0 ? aimed : search(def, o, true);
}

function search(def: LevelDefinition, o: SweepOptions, wholeCircle: boolean): ChanceRoute[] {
  const step = o.stepDeg ?? 3;
  const powers = o.powers ?? [0.35, 0.5, 0.65, 0.8, 1];
  const keepPerMate = o.keepPerMate ?? 3;
  const maxRoutes = o.maxRoutes ?? 60;
  const delays = o.delays ?? [0];
  const circle: number[] = [];
  if (wholeCircle) for (let a = -180; a < 180; a += step) circle.push(a);
  const routes: ChanceRoute[] = [];

  const visit = (prefix: Leg[]): void => {
    if (routes.length >= maxRoutes) return;
    // Where this kick is struck from, and who may take it.
    const at = replay(def, prefix);
    if (prefix.length > 0) nextKick(at.level, at.ball, at.chance);
    const from = { x: at.ball.body.x, y: at.ball.body.y };
    const passable = at.chance.touchesLeft > 1;
    const goalPoint = { x: def.goal.x, y: def.goal.lineY };
    const targets = passable ? at.level.mates.filter((mate) => mate.index !== at.chance.kicker).map((mate) => ({ x: mate.x, y: mate.y })) : [];
    const angles = wholeCircle ? circle : [...new Set([...around(from, goalPoint, GOAL_WINDOW, step), ...targets.flatMap((t) => around(from, t, MATE_WINDOW, step))])];

    const passes = new Map<number, Leg[]>();
    let goalsHere = 0;
    for (const delay of delays) {
      for (const kick of KICKS) {
        for (const power of powers) {
          for (const angle of angles) {
            if (routes.length >= maxRoutes) return;
            const leg: Leg = delay > 0 ? { angle, power, kick, delay } : { angle, power, kick };
            const played = replay(def, [...prefix, leg]);
            const last = played.outcomes[played.outcomes.length - 1];
            if (last.kind === 'goal' && goalsHere < GOALS_PER_SPOT) {
              goalsHere++;
              const result = last.result;
              routes.push({ legs: [...prefix, leg], score: scoreShot(result, 0, def.stars).total, tasks: BONUS_IDS.filter((id) => bonusMet(id, result)) });
            } else if (last.kind === 'pass' && passable && last.to !== undefined) {
              const kept = passes.get(last.to) ?? [];
              // Keep passes that differ: another way of striking it, or aimed well apart.
              const similar = kept.some((k) => k.kick === leg.kick && Math.abs(k.angle - leg.angle) < 9);
              if (kept.length < keepPerMate && !similar) passes.set(last.to, [...kept, leg]);
            }
          }
        }
      }
    }
    for (const legs of passes.values()) for (const leg of legs) visit([...prefix, leg]);
  };

  visit([]);
  return routes;
}
