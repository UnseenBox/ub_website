import type { Goal } from '../goal/Goal';
import type { Point, RunDef } from '../levels/LevelDefinition';
import type { RigidBody } from '../physics/RigidBody';
import { Mechanic, type MechSink, type StepInfo } from './Mechanic';

export const MATE = {
  radius: 22,
  /** He takes a ball this close to him, up to this fast and this high. */
  control: 44,
  maxSpeed: 1100,
  maxHeight: 70,
  /** How far from him the ball rests at his feet. */
  feet: 26,
} as const;

/** The spot `dist` units from `p` on the line to the middle of the goal mouth; a negative `dist` is away from it. */
export function towardGoal(p: Point, goal: Goal, dist: number): Point {
  const dx = goal.cx - p.x;
  const dy = goal.lineY - p.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: p.x + (dx / d) * dist, y: p.y + (dy / d) * dist };
}

/**
 * A teammate. He has no body: while he is open (`enabled`), a ball that reaches him slow and low enough stops
 * at his feet, and one that is too hot runs past him. A runner sets off once the first kick is struck, and stops
 * for good where he takes the ball.
 */
export class Mate extends Mechanic {
  x: number;
  y: number;
  /** Open for a pass. Whoever runs the chance decides it. */
  enabled = false;
  /** On his way along his run. Clearing it stops him where he is until the next reset. */
  running = false;
  private readonly home: Point;
  private readonly run: RunDef | null;
  private setOff = false;
  private calledHot = false;
  private readonly ahead = { x: 0, y: 0 };

  constructor(
    def: { x: number; y: number; run?: RunDef },
    /** His place in the level's `mates`; events carry it as `ref`. */
    readonly index: number,
    private readonly goal: Goal,
  ) {
    super();
    this.home = { x: def.x, y: def.y };
    this.run = def.run ?? null;
    this.x = def.x;
    this.y = def.y;
    this.sortY = def.y;
  }

  /** Whether his level sends him on a run. */
  get runner(): boolean {
    return this.run !== null;
  }

  /**
   * Where he will be `t` seconds after the coming strike (or, once on his way, from now): a runner sets off at the
   * first strike and runs straight to his spot. Anyone else stays. The point is reused by the next call.
   */
  positionAt(t: number): Point {
    const run = this.run;
    const waiting = !this.setOff;
    if (!run || (!waiting && !this.running)) return this;
    const dx = run.x - this.x;
    const dy = run.y - this.y;
    const left = Math.hypot(dx, dy);
    const k = left === 0 ? 0 : Math.min(left, run.speed * t) / left;
    this.ahead.x = this.x + dx * k;
    this.ahead.y = this.y + dy * k;
    return this.ahead;
  }

  /** Whether a ball here, this high and this fast, is one he can take. It does not ask if he is open. */
  canControl(bx: number, by: number, z: number, speed: number): boolean {
    return this.reaches(bx, by, z) && speed <= MATE.maxSpeed;
  }

  /** Where the ball rests when he has it: just in front of him, on the side facing the goal. */
  feetSpot(): Point {
    return towardGoal(this, this.goal, MATE.feet);
  }

  override reset(): void {
    this.x = this.home.x;
    this.y = this.home.y;
    this.sortY = this.y;
    this.enabled = false;
    this.running = false;
    this.setOff = false;
    this.calledHot = false;
  }

  /** A new kick inside the same chance. He stays where he has got to. */
  override touch(_ball: RigidBody): void {
    this.calledHot = false;
  }

  override move(dt: number, _ball: RigidBody, live: boolean, _sink?: MechSink | null): void {
    const run = this.run;
    if (!run) return;
    if (live && !this.setOff) {
      this.setOff = true;
      this.running = true;
    }
    if (!this.running) return;
    const dx = run.x - this.x;
    const dy = run.y - this.y;
    const left = Math.hypot(dx, dy);
    const stride = run.speed * dt;
    if (stride >= left) {
      this.x = run.x;
      this.y = run.y;
      this.running = false;
    } else {
      this.x += (dx / left) * stride;
      this.y += (dy / left) * stride;
    }
    this.sortY = this.y;
  }

  override after(ball: RigidBody, _info: StepInfo, sink: MechSink | null): void {
    if (!this.enabled) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (this.canControl(ball.x, ball.y, ball.z, speed)) {
      const feet = this.feetSpot();
      ball.x = feet.x;
      ball.y = feet.y;
      ball.vx = 0;
      ball.vy = 0;
      ball.z = 0;
      ball.vz = 0;
      ball.bend = 0;
      // He has it: his run, begun or not, is over until the next reset.
      this.setOff = true;
      this.running = false;
      sink?.({ kind: 'control', x: ball.x, y: ball.y, strength: speed / MATE.maxSpeed, ref: this.index });
    } else if (!this.calledHot && this.reaches(ball.x, ball.y, ball.z)) {
      // In reach, so it is the pace that beats him.
      this.calledHot = true;
      sink?.({ kind: 'hot', x: ball.x, y: ball.y, strength: 1, ref: this.index });
    }
  }

  private reaches(bx: number, by: number, z: number): boolean {
    return z <= MATE.maxHeight && Math.hypot(bx - this.x, by - this.y) <= MATE.control;
  }
}
