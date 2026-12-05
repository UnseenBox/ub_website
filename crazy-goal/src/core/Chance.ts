import type { Ball } from '../ball/Ball';
import { reachTarget } from '../ball/reach';
import type { TrajectoryPreview } from '../ball/TrajectoryPreview';
import type { Level } from '../levels/Level';
import type { LevelDefinition, Point } from '../levels/LevelDefinition';
import { Cat } from '../mechanics/Cat';
import { MATE, type Mate } from '../mechanics/Mate';
import { RIVAL, Rival } from '../mechanics/Rival';
import type { MechEvent } from '../mechanics/Mechanic';
import type { ChanceFacts } from '../scoring/ShotAnalyzer';
import type { GameState } from './GameState';

/**
 * A chance is one level played as several kicks: pass, receive, shoot. These are its count and its rules, kept apart
 * from Game so that Game and a headless script play it the same way.
 */

/** Seconds the ball rests with a teammate, while the camera glides to him, before the next kick is offered. */
export const RECEIVE_HOLD = 0.45;
/** The most kicks a chance ever gives. */
const MAX_TOUCHES = 5;

/** One completed pass, kept for the score of the goal it leads to. */
export interface PassFact {
  /** The kicker and the receiver, by their places in `Level.mates` (0 is the starter). */
  from: number;
  to: number;
  /** The kick was lofted. */
  air: boolean;
  /** From where it was struck to where it was taken, in world units. */
  distance: number;
  /** Bounces counted for that kick. */
  bounces: number;
  /** The receiver is a runner. */
  runner: boolean;
}

/** Where a kick was struck from, and how. */
export interface Strike {
  x: number;
  y: number;
  air: boolean;
}

/** The kicks a level allows, the shot included. A level without a `tier` is not a chance: it has its one shot. */
export function touchesFor(def: LevelDefinition): number {
  if (def.tier === undefined) return 1;
  return Math.min(MAX_TOUCHES, def.touches ?? 1 + def.mechanics.filter((m) => m.type === 'mate').length);
}

/** The count of one chance, from its first kick until it is won or restarted. */
export class ChanceState {
  touchesLeft: number;
  /** Who is on the ball, by his place in `Level.mates`. */
  kicker = 0;
  /** The passes completed so far, in order. */
  readonly passes: PassFact[] = [];
  /** The last kick struck has been taken by a teammate. */
  private taken = false;
  /** Touches on defenders since the chance began. */
  rivalTouches = 0;

  constructor(readonly touches: number) {
    this.touchesLeft = touches;
  }

  /** No kick struck yet: the next one starts an attempt. */
  get fresh(): boolean {
    return this.touchesLeft === this.touches;
  }

  /** A touch is left, so the ball may still be passed. */
  get passOpen(): boolean {
    return this.touchesLeft > 0;
  }

  /** Whether mate `index` may take the ball: a pass is open, he is not the one on it, and nobody has taken this kick. */
  open(index: number): boolean {
    return this.passOpen && !this.taken && index !== this.kicker;
  }

  /**
   * Whether mate `index` can receive the next kick, as the player is shown it: his ring, the aim line lighting it, his
   * arm up. While a kick waits to be struck that is any mate but the man on the ball, if a touch will be left after it
   * (nobody is `open` yet then). In flight it is whoever is open. At any other time, nobody.
   */
  canReceive(index: number, state: GameState): boolean {
    if (state === 'ready' || state === 'aiming') return this.touchesLeft > 1 && index !== this.kicker;
    return state === 'flight' && this.open(index);
  }

  /** The ball touched a defender. */
  touchRival(): void {
    this.rivalTouches++;
  }

  kicked(): void {
    this.touchesLeft--;
    this.taken = false;
  }

  received(fact: PassFact): void {
    this.passes.push(fact);
    this.kicker = fact.to;
    this.taken = true;
  }

  reset(): void {
    this.touchesLeft = this.touches;
    this.kicker = 0;
    this.passes.length = 0;
    this.taken = false;
    this.rivalTouches = 0;
  }
}

/** What the goal's score needs to know about the whole chance. The passes are copied: a restart empties the live list. */
export function chanceFacts(level: Level, chance: ChanceState): ChanceFacts {
  return {
    passes: [...chance.passes],
    matesTotal: Math.max(0, level.mates.length - 1),
    firstKick: chance.passes.length === 0,
    rivalTouches: chance.rivalTouches,
    mimi: level.keeper === null || level.keeper instanceof Cat,
    spotted: level.mechanics.some((m) => m instanceof Rival && m.alerted),
  };
}

/** The mates the aim line is tried against: one list, since the question is asked on every frame. */
const receivers: Mate[] = [];

/**
 * The mate the aim line lights up, by his place in `Level.mates`, or -1: the first one who can receive the kick that
 * the line passes within his reach while the ball is low and slow enough for him to take it there.
 */
export function mateOnLine(mates: readonly Mate[], chance: ChanceState, state: GameState, preview: TrajectoryPreview): number {
  let n = 0;
  for (let i = 0; i < mates.length; i++) if (chance.canReceive(mates[i].index, state)) receivers[n++] = mates[i];
  receivers.length = n;
  if (n === 0 || preview.count === 0) return -1;
  const hit = reachTarget(preview.catchable(MATE.maxHeight, MATE.maxSpeed), receivers, MATE.control);
  return hit < 0 ? -1 : receivers[hit].index;
}

/** Before every physics step: who is open for the pass. Once the ball is in the net (`scored`) nobody takes it out. */
export function openMates(mates: readonly Mate[], chance: ChanceState, scored: boolean): void {
  for (const mate of mates) mate.enabled = !scored && chance.open(mate.index);
}

/**
 * Whether `e`, heard during a kick, is the pass: only the first `control` of a kick counts (a mate goes on saying it
 * for as long as the ball rests at his feet). If it is, the pass is recorded and every mate is closed at once, so a
 * second one in reach cannot take the ball off the receiver, not even in the same physics step.
 */
export function receivePass(chance: ChanceState, mates: readonly Mate[], e: MechEvent, strike: Strike, bounces: number): boolean {
  if (e.kind !== 'control' || e.ref === undefined || !chance.open(e.ref)) return false;
  const distance = Math.hypot(e.x - strike.x, e.y - strike.y);
  chance.received({ from: chance.kicker, to: e.ref, air: strike.air, distance, bounces, runner: mates[e.ref].runner });
  for (const mate of mates) mate.enabled = false;
  return true;
}

/** Where the next kick is struck from: the level's ball spot, or the feet of the teammate the ball was passed to. */
export function kickSpot(level: Level, chance: ChanceState): Point {
  return chance.passes.length === 0 ? level.def.ballStart : level.mates[chance.kicker].feetSpot();
}

/**
 * The spot pushed out to the press gap from any defender standing too close to it, so a kick never starts inside a body.
 * A defender only steps away on a touch if he presses or slides; a standing one stays where the level put him.
 */
export function clearOf(spot: Point, rivals: readonly { body: { x: number; y: number } }[]): Point {
  let p = { x: spot.x, y: spot.y };
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const r of rivals) {
      const dx = p.x - r.body.x;
      const dy = p.y - r.body.y;
      const d = Math.hypot(dx, dy);
      if (d >= RIVAL.pressGap) continue;
      // Right on his centre there is no line to step along: the spot goes straight down the pitch.
      const ux = d < 1e-6 ? 0 : dx / d;
      const uy = d < 1e-6 ? 1 : dy / d;
      p = { x: r.body.x + ux * RIVAL.pressGap, y: r.body.y + uy * RIVAL.pressGap };
      moved = true;
    }
    if (!moved) break;
  }
  return p;
}

/**
 * Ends the hold after a pass: the ball is set at the receiver's feet, and every mechanic may react to the next kick
 * (a presser steps up, the keeper may save again, a boost is spent).
 */
export function nextKick(level: Level, ball: Ball, chance: ChanceState): void {
  const spot = clearOf(kickSpot(level, chance), level.rivals);
  ball.reset(spot.x, spot.y);
  // It has been lying there in sight, so it does not pop in again.
  ball.spawn = 1;
  level.nextTouch(ball.body);
}

/** Whether the ball is being simulated, and the street may react to it. Not while a teammate holds it. */
export function isLive(state: GameState): boolean {
  return state === 'flight' || state === 'goal';
}
