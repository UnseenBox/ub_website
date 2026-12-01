import type { Level } from '../levels/Level';
import { circle, Layer } from '../physics/Collider';
import { FIXED_DT, type ContactListener } from '../physics/PhysicsWorld';
import { launchVz } from '../physics/Flight';
import { copyMotion, createBody, type RigidBody } from '../physics/RigidBody';

/** A dot of the aim line: its place on the ground and when the ball gets there. */
export interface PathPoint {
  x: number;
  y: number;
  t: number;
}

const MAX_POINTS = 64;
/** One dot every 1/30 s of flight, so the gaps between dots show the pace. */
const STEPS_PER_POINT = 8;

/**
 * A short, honest look ahead: the real physics run on a ghost ball for a fraction of a second.
 * It shows the start of the shot and the first touch, never the whole answer.
 */
export class TrajectoryPreview {
  readonly points = new Float32Array(MAX_POINTS * 2);
  /** The height of the ball at each dot (a lofted shot), so the dots can float above their shadow. */
  readonly zs = new Float32Array(MAX_POINTS);
  /** The speed of the ball along the ground at each dot. */
  readonly speeds = new Float32Array(MAX_POINTS);
  /** Seconds after the strike at which the ball is at each dot. */
  readonly times = new Float32Array(MAX_POINTS);
  count = 0;
  hasHit = false;
  hitX = 0;
  hitY = 0;
  hitNx = 0;
  hitNy = 0;

  private readonly ghost: RigidBody;
  /** One point for each dot there can be, and the list `catchable` fills with them: both made once. */
  private readonly pool: readonly PathPoint[] = Array.from({ length: MAX_POINTS }, () => ({ x: 0, y: 0, t: 0 }));
  private readonly caught: PathPoint[] = [];
  private pendingHit = false;
  private readonly onContact: ContactListener = (body, _other, c, impact) => {
    if (this.hasHit || impact < 40) return;
    this.hasHit = true;
    this.pendingHit = true;
    this.hitX = body.x;
    this.hitY = body.y;
    this.hitNx = c.nx;
    this.hitNy = c.ny;
  };

  constructor(radius: number) {
    this.ghost = createBody({ shape: circle(radius), surface: 'ball', x: 0, y: 0, isStatic: false, layer: Layer.Ball, mask: Layer.Solid | Layer.Net });
  }

  clear(): void {
    this.count = 0;
    this.hasHit = false;
  }

  /**
   * The dots (their places on the ground) where the ball is no higher than `maxHeight` and no faster than `maxSpeed`,
   * in the order the line runs. The list and its points are used again by the next call.
   */
  catchable(maxHeight: number, maxSpeed: number): readonly PathPoint[] {
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.zs[i] > maxHeight || this.speeds[i] > maxSpeed) continue;
      const p = this.pool[n];
      p.x = this.points[i * 2];
      p.y = this.points[i * 2 + 1];
      p.t = this.times[i];
      this.caught[n++] = p;
    }
    this.caught.length = n;
    return this.caught;
  }

  /** Ends the line at the first dot `taken` says someone gets, as the pass in a lesson ends at the teammate's feet. */
  stopAt(taken: (x: number, y: number, t: number, z: number, speed: number) => boolean): void {
    for (let i = 0; i < this.count; i++) {
      if (!taken(this.points[i * 2], this.points[i * 2 + 1], this.times[i], this.zs[i], this.speeds[i])) continue;
      this.count = i + 1;
      // A bounce further along the line never happens.
      this.hasHit = false;
      return;
    }
  }

  /** `field`, when given, is applied to the ghost before every step (the magnet's pull). */
  compute(level: Level, ball: RigidBody, dirX: number, dirY: number, speed: number, power: number, field: ((b: RigidBody) => void) | null = null, kick: { air: boolean; bend: number } = { air: false, bend: 0 }, full = false, reach = 1): void {
    const g = this.ghost;
    const world = level.world;
    copyMotion(ball, g);
    g.vx = dirX * speed;
    g.vy = dirY * speed;
    g.angVel = 0;
    g.z = kick.air ? 0.01 : 0;
    g.vz = kick.air ? launchVz(power) : 0;
    g.bend = kick.bend;
    g.turned = 0;
    this.count = 0;
    this.hasHit = false;
    this.pendingHit = false;

    // A lofted shot is shown all the way to where it comes down; a ground shot only to its first touch.
    // `full` (the lesson's dotted path) follows the whole shot, bounces included, until it is in the goal or has stopped.
    // `reach` is the store's AIM GUIDE upgrade: the line runs on further.
    const seconds = full ? 2.1 : (kick.air ? 1.25 : 0.3 + 0.24 * power) * reach;
    const steps = Math.round(seconds / FIXED_DT);
    // After the first touch, show only a stub of the rebound.
    let afterHit = Math.round(0.11 / FIXED_DT);
    for (let i = 1; i <= steps; i++) {
      level.applyFields(g, FIXED_DT);
      if (field) field(g);
      world.stepBody(g, FIXED_DT, this.onContact);
      // A lofted shot that has come back down has shown all there is.
      if (kick.air && !full && g.z <= 0 && i > 20) break;
      if (full && (level.goal.contains(g.x, g.y) || (i > 30 && g.z <= 0 && Math.hypot(g.vx, g.vy) < 20))) break;
      if (!full && this.hasHit && --afterHit <= 0) break;
      if ((i % STEPS_PER_POINT === 0 || this.pendingHit) && this.count < MAX_POINTS) {
        this.pendingHit = false;
        this.points[this.count * 2] = g.x;
        this.points[this.count * 2 + 1] = g.y;
        this.zs[this.count] = g.z;
        this.speeds[this.count] = Math.hypot(g.vx, g.vy);
        this.times[this.count] = i * FIXED_DT;
        this.count++;
      }
    }
  }
}
