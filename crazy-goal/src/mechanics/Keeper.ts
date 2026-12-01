import { clamp } from '../core/math';
import type { Goal } from '../goal/Goal';
import { circle, type Surface } from '../physics/Collider';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { createBody, type RigidBody } from '../physics/RigidBody';
import { Mechanic, type MechSink } from './Mechanic';

export interface KeeperOptions {
  radius: number;
  /** How far in front of the goal line he sits. */
  standOff: number;
  /** His top speed on foot. */
  speed: number;
  /** Seconds between the ball heading his way and his starting to move. */
  reaction: number;
  /** The height he blocks up to. */
  clear: number;
  surface: Surface;
  /** His top speed while diving; 0 means he never dives. */
  diveSpeed: number;
  /** A ball this close to his line, and coming, makes him dive. */
  diveRange: number;
}

/** A goalkeeper in a kit: quicker to react than Mimi, taller, and he dives. */
export const HUMAN_KEEPER = { radius: 24, reaction: 0.2, clear: 72, surface: 'keeper', diveSpeed: 900, diveRange: 150 } as const;
/** Mimi, the neighbourhood cat: the old numbers, and no dive. */
export const MIMI = { radius: 27, standOff: 58, reaction: 0.24, clear: 48, surface: 'cat', diveSpeed: 0, diveRange: 0 } as const;

const ACCELERATION = 1500;
/** How long a dive lasts. */
const DIVE_TIME = 0.3;
/** Dive acceleration is this many times the dive speed per second. */
const DIVE_PUNCH = 6;

/**
 * A goalkeeper. He plays fair: he sees only what the player sees. He watches the ball's current
 * line and runs to where that line crosses his, at a limited speed and after a moment's reaction.
 * He cannot read a bank before it happens, which is how you beat him. A ball coming within
 * `diveRange` of his line makes him dive: a short burst at `diveSpeed`.
 */
export class Keeper extends Mechanic {
  readonly body: RigidBody;
  /** -1 to 1: which way he is leaning, for drawing. */
  lean = 0;
  /** 1 as he blocks a shot, easing to 0. */
  pounce = 0;
  /** 1 as he launches into a dive, falling to 0 as it ends. */
  dive = 0;
  private readonly homeX: number;
  private readonly minX: number;
  private readonly maxX: number;
  private alert = 0;
  private idle = 0;
  private saved = false;
  private diveLeft = 0;
  private dived = false;

  constructor(
    protected readonly o: KeeperOptions,
    world: PhysicsWorld,
    goal: Goal,
  ) {
    super();
    this.homeX = goal.cx;
    this.minX = goal.cx - goal.width / 2 + 6;
    this.maxX = goal.cx + goal.width / 2 - 6;
    this.body = world.addMover(createBody({ shape: circle(o.radius), surface: o.surface, x: goal.cx, y: goal.lineY + o.standOff, restitution: 0.3, friction: 0.3, clear: o.clear }));
    this.bodies.push(this.body);
    this.sortY = this.body.y;
  }

  override reset(): void {
    this.saved = false;
    this.alert = 0;
    this.diveLeft = 0;
    this.dive = 0;
    this.dived = false;
  }

  /** A new kick inside the same chance: he may save again. */
  override touch(_ball: RigidBody): void {
    this.saved = false;
    this.alert = 0;
    this.dived = false;
  }

  override move(dt: number, ball: RigidBody, live: boolean, _sink?: MechSink | null): void {
    const b = this.body;
    this.idle += dt;
    // Between shots he paces about in front of the goal.
    let target = this.homeX + Math.sin(this.idle * 0.9) * 46;
    let top = this.o.speed * 0.3;

    const coming = live && ball.vy < -70 && ball.y > b.y + 10;
    if (coming) {
      this.alert += dt;
      if (this.alert >= this.o.reaction) {
        const t = (b.y - ball.y) / ball.vy;
        target = ball.x + ball.vx * t;
        top = this.o.speed;
        if (this.o.diveSpeed > 0 && !this.dived && ball.y - b.y < this.o.diveRange) {
          this.dived = true;
          this.diveLeft = DIVE_TIME;
        }
      }
    } else {
      this.alert = 0;
    }

    let accel = ACCELERATION;
    if (this.diveLeft > 0) {
      this.diveLeft = Math.max(0, this.diveLeft - dt);
      top = this.o.diveSpeed;
      accel = this.o.diveSpeed * DIVE_PUNCH;
    }
    this.dive = this.diveLeft / DIVE_TIME;

    target = clamp(target, this.minX, this.maxX);
    const want = clamp((target - b.x) * 9, -top, top);
    b.vx += clamp(want - b.vx, -accel * dt, accel * dt);
    b.x += b.vx * dt;
    if (b.x < this.minX || b.x > this.maxX) {
      b.x = clamp(b.x, this.minX, this.maxX);
      b.vx = 0;
    }
    this.lean = clamp(b.vx / this.o.speed, -1, 1);
  }

  override contact(_other: RigidBody, impact: number, ball: RigidBody, sink: MechSink | null): void {
    if (impact < 60) return;
    this.pounce = 1;
    if (this.saved) return;
    this.saved = true;
    // A man says so, so the save is not given Mimi's voice and colours.
    const human = this.body.surface === 'keeper';
    sink?.({ kind: 'save', x: ball.x, y: ball.y, strength: Math.min(1, impact / 1200), ...(human ? { human } : {}) });
  }

  override tick(dt: number): void {
    if (this.pounce > 0) this.pounce = Math.max(0, this.pounce - dt * 2.2);
  }
}
