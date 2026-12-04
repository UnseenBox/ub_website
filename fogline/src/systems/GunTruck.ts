// Diesel's gun truck: every so often it tears across the near field, its gun hammering
// whatever is closest to the wall. The rules (path, rate, aim) are in truckRules.ts.

import Phaser from 'phaser';
import { audio } from '../audio/AudioManager';
import { recruitById, recruitPower } from '../data/squad';
import { depthForZ } from '../entities/Zombie';
import { project } from '../game/perspective';
import { VIEW } from '../game/config';
import type { CombatSystem } from './CombatSystem';
import type { EnemyManager } from './EnemyManager';
import type { Fx } from './Fx';
import { TRUCK, shotsDue, truckTarget, truckX } from './truckRules';

/** The truck's length on screen, metres. */
const TRUCK_LEN = 5.2;
/** Gun height above the road, metres. */
const GUN_H = 1.9;

const tmp = { x: 0, y: 0 };

export class GunTruck {
  private readonly img: Phaser.GameObjects.Image;
  private t = -1;
  private level = 1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemies: EnemyManager,
    private readonly combat: CombatSystem,
    private readonly fx: Fx,
  ) {
    this.img = scene.add.image(0, 0, 'gun_truck').setOrigin(0.5, 1).setVisible(false);
  }

  get driving(): boolean {
    return this.t >= 0;
  }

  /** Start a pass at Diesel's `level`. */
  pass(level: number): void {
    this.level = level;
    this.t = 0;
    this.img.setVisible(true);
    audio.play('truck_horn', { volume: 0.4 });
    this.place();
  }

  update(dt: number): void {
    if (this.t < 0) return;
    const t0 = this.t;
    this.t = Math.min(TRUCK.duration, this.t + dt);
    this.place();
    const def = recruitById('diesel');
    for (let i = shotsDue(t0, this.t); i > 0 && def; i--) {
      const z = truckTarget(this.enemies.live, truckX(this.t), def.range);
      if (!z) break;
      this.shoot(z, recruitPower(def, this.level));
    }
    if (this.t >= TRUCK.duration) this.stop();
  }

  clear(): void {
    this.stop();
    this.img.destroy();
  }

  private stop(): void {
    this.t = -1;
    this.img.setVisible(false);
  }

  private place(): void {
    const p = project(truckX(this.t), TRUCK.z);
    const bounce = Math.sin(this.scene.time.now / 45) * 0.03 * p.ppm;
    this.img.setPosition(p.sx, p.sy - Math.abs(bounce)).setScale((TRUCK_LEN * p.ppm) / 640).setDepth(depthForZ(TRUCK.z) + 0.5);
  }

  private shoot(z: Parameters<CombatSystem['damage']>[0], dmg: number): void {
    const p = project(truckX(this.t), TRUCK.z);
    const gx = p.sx - 0.6 * p.ppm;
    const gy = p.sy - GUN_H * p.ppm;
    z.chestScreen(tmp);
    this.fx.tracer(gx, gy, tmp.x + (Math.random() - 0.5) * 8, tmp.y, 0.8);
    audio.play('shot_m249', { volume: 0.16, pan: (gx - VIEW.centerX) / VIEW.centerX, rate: 1.1 });
    this.combat.damage(z, dmg * z.def.zoneMultiplier.torso, 'torso', gx < z.sx ? 1 : -1, 'squad', 0xffffff);
  }
}
