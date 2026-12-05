import { box, Layer } from '../physics/Collider';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { createBody, type RigidBody } from '../physics/RigidBody';
import { Mechanic } from './Mechanic';

export const LASER = {
  /** How thick the beam is to the ball, in world units. */
  thickness: 10,
  /** Seconds lit and dark when the level does not say. */
  on: 1.2,
  off: 1.0,
  /** The beam flickers for this long before it lights. */
  warnFor: 0.25,
} as const;

/**
 * A security laser between two emitters, switching on and off on a fixed rhythm. Lit, the ball bounces off it like a
 * wall; dark, the ball goes straight through. Its clock starts at zero on every reset and runs whether or not the ball
 * is in play, so the same kick at the same moment always meets the same beam. It never lights on top of the ball.
 */
export class Laser extends Mechanic {
  readonly body: RigidBody;
  lit = false;
  /** The last moments before it lights: drawn as a flicker, so the player is never caught out. */
  warn = false;
  private clock = 0;
  private readonly on: number;
  private readonly off: number;
  private readonly phase: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly ux: number;
  private readonly uy: number;
  private readonly half: number;

  constructor(
    readonly def: { x1: number; y1: number; x2: number; y2: number; on?: number; off?: number; phase?: number },
    world: PhysicsWorld,
  ) {
    super();
    this.on = def.on ?? LASER.on;
    this.off = def.off ?? LASER.off;
    this.phase = def.phase ?? 0;
    const dx = def.x2 - def.x1;
    const dy = def.y2 - def.y1;
    const length = Math.hypot(dx, dy) || 1;
    this.cx = (def.x1 + def.x2) / 2;
    this.cy = (def.y1 + def.y2) / 2;
    this.ux = dx / length;
    this.uy = dy / length;
    this.half = length / 2;
    this.body = world.addStatic(createBody({ shape: box(length, LASER.thickness), surface: 'laser', x: this.cx, y: this.cy, angle: Math.atan2(dy, dx), restitution: 0.85, friction: 0 }));
    this.bodies.push(this.body);
    this.sortY = Math.max(def.y1, def.y2);
    this.reset();
  }

  override reset(): void {
    this.clock = 0;
    this.set(this.wantsLight(0), null);
  }

  /** Where `t` falls in the rhythm: the first `on` seconds of each cycle are lit. */
  private wantsLight(t: number): boolean {
    const cycle = this.on + this.off;
    return (((t + this.phase) % cycle) + cycle) % cycle < this.on;
  }

  /** True when the ball's body overlaps the beam. */
  private covers(ball: RigidBody): boolean {
    const rx = ball.x - this.cx;
    const ry = ball.y - this.cy;
    const along = rx * this.ux + ry * this.uy;
    const across = -rx * this.uy + ry * this.ux;
    const r = ball.shape.kind === 'circle' ? ball.shape.r : 0;
    return Math.abs(along) <= this.half + r && Math.abs(across) <= LASER.thickness / 2 + r;
  }

  private set(lit: boolean, ball: RigidBody | null): void {
    // Lighting up around the ball would trap it inside the beam: it waits until the ball is clear.
    if (lit && !this.lit && ball && this.covers(ball)) lit = false;
    this.lit = lit;
    this.body.layer = lit ? Layer.Solid : 0;
    this.warn = !lit && this.wantsLight(this.clock + LASER.warnFor);
  }

  override move(dt: number, ball: RigidBody): void {
    this.clock += dt;
    this.set(this.wantsLight(this.clock), ball);
  }
}
