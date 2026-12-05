import { clamp } from '../core/math';
import type { Point } from '../levels/LevelDefinition';
import { circle } from '../physics/Collider';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { createBody, type RigidBody } from '../physics/RigidBody';
import { Mechanic, type MechSink } from './Mechanic';

/** What a defender does when the ball comes. */
export type RivalAct = 'stand' | 'patrol' | 'press' | 'jump' | 'slide';

export const RIVAL_RADIUS = 22;

export const RIVAL = {
  /** The height he blocks up to on his feet, and with a jump. */
  clear: 62,
  jumpClear: 96,
  /** How long a jump lasts. */
  jumpFor: 0.35,
  /** A ball in the air this close makes a jumper jump. */
  jumpRange: 170,
  /** A ball on the ground this close makes a slider lunge, after `slideReaction` seconds. */
  slideRange: 90,
  slideReach: 60,
  slideSpeed: 650,
  slideReaction: 0.15,
  /** A presser closes on the ball over this long, and never ends nearer to it than `pressGap`. */
  pressTime: 0.4,
  pressGap: 48,
} as const;

/** A guard's flashlight: how far it reaches, and half the angle of its cone, in radians. */
export interface Sight {
  range: number;
  spread: number;
}

/** Seconds spent turning round at each end of a patrol. */
const TURN_PAUSE = 0.45;
/** After a slide he lies there this long before he counts as up again. */
const SLIDE_RECOVER = 0.3;
const DEFAULT_PATROL_SPEED = 70;
const DEFAULT_PRESS_STEP = 80;

/**
 * A defender. A body the ball bounces off, with one behaviour: he stands, patrols between two points,
 * presses the ball a step closer on every new kick, jumps for a ball in the air or slides at one on the ground.
 * He plays fair like the keeper: he only reacts to what the ball is doing now.
 *
 * A guard with `sight` carries a flashlight: he keeps looking his own way, and a live ball low enough to see that
 * crosses his cone alerts him. Alerted, he rushes the ball on every later kick, like a presser, until a retry.
 */
export class Rival extends Mechanic {
  readonly body: RigidBody;
  readonly act: RivalAct;
  readonly sight: Sight | null;
  /** He has seen the ball this chance. */
  alerted = false;
  /** The way he looks, in radians (0 is right, PI/2 is down the pitch, away from the goal). */
  facing = Math.PI / 2;
  anim: 'idle' | 'run' | 'jump' | 'slide' = 'idle';
  private readonly home: Point;
  private readonly to: Point | null;
  private readonly speed: number;
  private readonly step: number;
  private readonly length: number;
  private readonly ux: number;
  private readonly uy: number;
  // Patrol.
  private t = 0;
  private heading = 1;
  private pause = 0;
  // Press.
  private from: Point = { x: 0, y: 0 };
  private target: Point | null = null;
  private pressT = 0;
  // Jump.
  private jumpLeft = 0;
  private jumped = false;
  // Slide.
  private reactT = 0;
  private slid = false;
  private slideLeft = 0;
  private slideTravel = 0;
  private slideUx = 0;
  private slideUy = 0;
  // Contact.
  private tackled = false;

  constructor(def: { x: number; y: number; act?: RivalAct; to?: Point; speed?: number; step?: number; sight?: Sight }, world: PhysicsWorld) {
    super();
    this.act = def.act ?? 'stand';
    this.sight = def.sight ?? null;
    this.home = { x: def.x, y: def.y };
    this.to = def.to ?? null;
    this.speed = def.speed ?? DEFAULT_PATROL_SPEED;
    this.step = def.step ?? DEFAULT_PRESS_STEP;
    const dx = (def.to?.x ?? def.x) - def.x;
    const dy = (def.to?.y ?? def.y) - def.y;
    this.length = Math.hypot(dx, dy) || 1;
    this.ux = dx / this.length;
    this.uy = dy / this.length;
    this.body = world.addMover(createBody({ shape: circle(RIVAL_RADIUS), surface: 'rival', x: def.x, y: def.y, restitution: 0.5, friction: 0.3, clear: RIVAL.clear }));
    this.bodies.push(this.body);
    this.sortY = def.y;
  }

  override reset(): void {
    const b = this.body;
    b.x = this.home.x;
    b.y = this.home.y;
    b.vx = 0;
    b.vy = 0;
    b.clear = RIVAL.clear;
    this.t = 0;
    this.heading = 1;
    this.pause = 0;
    this.target = null;
    this.pressT = 0;
    this.facing = Math.PI / 2;
    this.anim = 'idle';
    this.alerted = false;
    this.newKick();
    this.sortY = b.y;
  }

  /** A new kick inside the same chance: every reaction may fire again, and a presser steps up. */
  override touch(ball: RigidBody): void {
    this.newKick();
    const act = this.acting;
    if (act !== 'press' && act !== 'slide') return;
    this.giveGround(ball);
    if (act !== 'press') return;
    const b = this.body;
    const dx = ball.x - b.x;
    const dy = ball.y - b.y;
    const d = Math.hypot(dx, dy);
    // Step towards the ball, but never end nearer than the gap.
    const end = Math.max(RIVAL.pressGap, d - this.step);
    const ux = dx / d;
    const uy = dy / d;
    this.from = { x: b.x, y: b.y };
    this.target = { x: ball.x - ux * end, y: ball.y - uy * end };
    this.pressT = 0;
  }

  /** Nearer the ball than `pressGap`, he is moved out to it at once: the next kick must not start inside him. */
  private giveGround(ball: RigidBody): void {
    const b = this.body;
    const dx = b.x - ball.x;
    const dy = b.y - ball.y;
    const d = Math.hypot(dx, dy);
    if (d >= RIVAL.pressGap) return;
    // With the ball right under him there is no line to back along, so he goes towards the goal.
    const under = d < 1e-6;
    b.x = ball.x + (under ? 0 : dx / d) * RIVAL.pressGap;
    b.y = ball.y + (under ? -1 : dy / d) * RIVAL.pressGap;
    b.vx = 0;
    b.vy = 0;
    this.sortY = b.y;
  }

  private newKick(): void {
    this.tackled = false;
    this.jumped = false;
    this.jumpLeft = 0;
    this.body.clear = RIVAL.clear;
    this.reactT = 0;
    this.slid = false;
    this.slideLeft = 0;
    this.slideTravel = 0;
  }

  /** What he does now: an alerted guard rushes the ball whatever his post was. */
  private get acting(): RivalAct {
    return this.alerted ? 'press' : this.act;
  }

  /** True when `ball` is inside his lit cone and not above his reach. */
  sees(ball: { x: number; y: number; z: number }): boolean {
    const s = this.sight;
    if (!s || ball.z > RIVAL.clear) return false;
    const dx = ball.x - this.body.x;
    const dy = ball.y - this.body.y;
    const d = Math.hypot(dx, dy);
    if (d > s.range) return false;
    if (d < RIVAL_RADIUS) return true;
    const off = Math.atan2(dy, dx) - this.facing;
    return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= s.spread;
  }

  override move(dt: number, ball: RigidBody, live: boolean, sink?: MechSink | null): void {
    const b = this.body;
    b.vx = 0;
    b.vy = 0;
    let moving = false;
    const act = this.acting;

    switch (act) {
      case 'patrol':
        moving = this.patrol(dt);
        break;
      case 'press':
        moving = this.press(dt);
        break;
      case 'jump':
        this.jump(dt, ball, live);
        break;
      case 'slide':
        moving = this.slide(dt, ball, live);
        break;
      case 'stand':
        break;
    }

    // A guard on watch keeps looking his own way: turning to the ball would mean he always sees it.
    const watching = this.sight !== null && !this.alerted;
    if (live && !moving && act !== 'patrol' && !watching) this.facing = Math.atan2(ball.y - b.y, ball.x - b.x);
    if (live && watching && this.sees(ball)) {
      this.alerted = true;
      sink?.({ kind: 'spotted', x: b.x, y: b.y, strength: 1 });
    }
    if (act === 'jump' && this.jumpLeft > 0) this.anim = 'jump';
    else if (act === 'slide' && this.slideLeft > 0) this.anim = 'slide';
    else this.anim = moving ? 'run' : 'idle';
    this.sortY = b.y;
  }

  private patrol(dt: number): boolean {
    if (!this.to) return false;
    const b = this.body;
    if (this.pause > 0) {
      this.pause -= dt;
      return false;
    }
    this.t += (this.heading * this.speed * dt) / this.length;
    if (this.t >= 1 || this.t <= 0) {
      this.t = this.t >= 1 ? 1 : 0;
      this.heading = -this.heading;
      this.pause = TURN_PAUSE;
    }
    b.x = this.home.x + this.ux * this.length * this.t;
    b.y = this.home.y + this.uy * this.length * this.t;
    if (this.pause > 0) return false;
    b.vx = this.ux * this.speed * this.heading;
    b.vy = this.uy * this.speed * this.heading;
    this.facing = Math.atan2(b.vy, b.vx);
    return true;
  }

  private press(dt: number): boolean {
    const tg = this.target;
    if (!tg || this.pressT >= RIVAL.pressTime) return false;
    const b = this.body;
    const before = { x: b.x, y: b.y };
    this.pressT = Math.min(RIVAL.pressTime, this.pressT + dt);
    const k = this.pressT / RIVAL.pressTime;
    b.x = this.from.x + (tg.x - this.from.x) * k;
    b.y = this.from.y + (tg.y - this.from.y) * k;
    b.vx = (b.x - before.x) / dt;
    b.vy = (b.y - before.y) / dt;
    if (b.vx !== 0 || b.vy !== 0) this.facing = Math.atan2(b.vy, b.vx);
    return this.pressT < RIVAL.pressTime;
  }

  private jump(dt: number, ball: RigidBody, live: boolean): void {
    const b = this.body;
    if (this.jumpLeft > 0) {
      this.jumpLeft = Math.max(0, this.jumpLeft - dt);
      if (this.jumpLeft === 0) b.clear = RIVAL.clear;
      return;
    }
    if (!live || this.jumped || ball.z <= 0) return;
    if (Math.hypot(ball.x - b.x, ball.y - b.y) > RIVAL.jumpRange) return;
    this.jumped = true;
    this.jumpLeft = RIVAL.jumpFor;
    b.clear = RIVAL.jumpClear;
  }

  /** Returns true while he is lunging. */
  private slide(dt: number, ball: RigidBody, live: boolean): boolean {
    const b = this.body;
    if (this.slideLeft > 0) {
      this.slideLeft = Math.max(0, this.slideLeft - dt);
      const left = RIVAL.slideReach - this.slideTravel;
      if (left <= 0) return false;
      const stride = Math.min(left, RIVAL.slideSpeed * dt);
      this.slideTravel += stride;
      b.x += this.slideUx * stride;
      b.y += this.slideUy * stride;
      b.vx = (this.slideUx * stride) / dt;
      b.vy = (this.slideUy * stride) / dt;
      return true;
    }
    if (!live || this.slid || ball.z > 0) {
      this.reactT = 0;
      return false;
    }
    const dx = ball.x - b.x;
    const dy = ball.y - b.y;
    const d = Math.hypot(dx, dy);
    // Only a ball that is rolling is worth the lunge.
    if (d > RIVAL.slideRange || Math.hypot(ball.vx, ball.vy) < 20) {
      this.reactT = 0;
      return false;
    }
    this.reactT += dt;
    if (this.reactT < RIVAL.slideReaction) return false;
    this.slid = true;
    this.slideUx = dx / (d || 1);
    this.slideUy = dy / (d || 1);
    this.slideTravel = 0;
    this.slideLeft = RIVAL.slideReach / RIVAL.slideSpeed + SLIDE_RECOVER;
    this.facing = Math.atan2(this.slideUy, this.slideUx);
    return false;
  }

  override contact(_other: RigidBody, impact: number, ball: RigidBody, sink: MechSink | null): void {
    if (impact < 40 || this.tackled) return;
    this.tackled = true;
    sink?.({ kind: 'tackle', x: ball.x, y: ball.y, strength: clamp(impact / 1200, 0, 1) });
  }
}
