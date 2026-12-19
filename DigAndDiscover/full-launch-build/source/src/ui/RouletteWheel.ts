import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';

export interface WheelSlice {
  label: string;
  color: number;
  /** Texture key of a small picture. */
  icon?: string;
  /** How many copies of the picture (coin prizes show 1 to 4 bills by size). */
  count?: number;
  rare?: boolean;
}

const INK = 0x3b2616;
const GOLD = 0xf2b83a;
const SPIN_MS = 4200;
const EXTRA_TURNS = 5;
const TICK_GAP_MS = 70;

/**
 * The prize wheel of the Special Offers tab. The caller picks the prize first (a weighted random pick); the wheel only
 * animates and lands exactly on the chosen slice. Slice i is centred (i + 0.5) * 360 / n degrees clockwise from the top.
 * The fixed pointer is at the top; the wheel body turns under it.
 */
export class RouletteWheel extends Phaser.GameObjects.Container {
  private readonly turner: Phaser.GameObjects.Container;
  private readonly pointer: Phaser.GameObjects.Graphics;
  private readonly bulbsA: Phaser.GameObjects.Graphics;
  private readonly bulbsB: Phaser.GameObjects.Graphics;
  private readonly sparkles: Phaser.GameObjects.Image[] = [];
  private readonly radius: number;
  private readonly sliceCount: number;
  private angleDeg = 0;
  private turning = false;
  private lastTickIndex = 0;
  private lastTickAt = 0;
  private spinTween: Phaser.Tweens.Tween | null = null;
  private bulbTween: Phaser.Tweens.Tween | null = null;
  private finish: (() => void) | null = null;

  constructor(scene: Phaser.Scene, radius: number, slices: readonly WheelSlice[]) {
    super(scene, 0, 0);
    this.radius = radius;
    this.sliceCount = Math.max(1, slices.length);
    const step = (Math.PI * 2) / this.sliceCount;

    // --- the turning body: slices, labels, pictures ---
    this.turner = scene.add.container(0, 0);
    const disc = scene.add.graphics();
    slices.forEach((slice, i) => {
      const a0 = -Math.PI / 2 + i * step;
      const a1 = a0 + step;
      disc.fillStyle(slice.color, 1).slice(0, 0, radius, a0, a1, false).fillPath();
      // a lighter centre gives the slice some body
      disc.fillStyle(0xffffff, 0.16).slice(0, 0, radius * 0.5, a0, a1, false).fillPath();
      disc.lineStyle(3, INK, 0.85).slice(0, 0, radius, a0, a1, false).strokePath();
    });
    this.turner.add(disc);
    slices.forEach((slice, i) => {
      const mid = -Math.PI / 2 + (i + 0.5) * step;
      // No words on the wheel (they could only be tiny on a phone): one clear picture per slice, coin prizes show more
      // bills the bigger they are. The "Prizes and chances" list under the wheel names every slice by its colour.
      if (slice.icon && scene.textures.exists(slice.icon)) {
        const n = Math.max(1, Math.min(4, slice.count ?? 1));
        const size = radius * (n > 2 ? 0.2 : n > 1 ? 0.24 : 0.3);
        const cx = Math.cos(mid) * radius * 0.64;
        const cy = Math.sin(mid) * radius * 0.64;
        // Copies sit side by side across the slice (perpendicular to the radius), slightly fanned.
        const tx = -Math.sin(mid);
        const ty = Math.cos(mid);
        for (let k = 0; k < n; k++) {
          const off = (k - (n - 1) / 2) * size * 0.62;
          const radial = (k % 2 === 0 ? 1 : -1) * (n > 2 ? size * 0.18 : 0);
          const pic = scene.add.image(cx + tx * off + Math.cos(mid) * radial, cy + ty * off + Math.sin(mid) * radial, slice.icon)
            .setDisplaySize(size, size).setRotation(mid + Math.PI / 2);
          this.turner.add(pic);
        }
      }
      if (slice.rare && scene.textures.exists('spark')) {
        // Beside the picture near the rim, never over the label.
        const sa = mid + step * 0.3;
        const sp = scene.add.image(Math.cos(sa) * radius * 0.86, Math.sin(sa) * radius * 0.86, 'spark').setScale(0.5).setAlpha(0.2).setTintFill(0xffffff);
        this.sparkles.push(sp);
        this.turner.add(sp);
        scene.tweens.add({ targets: sp, alpha: { from: 0.1, to: 0.95 }, scale: { from: 0.35, to: 0.8 }, duration: 600 + i * 40, yoyo: true, repeat: -1 });
      }
    });

    // --- rim, bulbs, hub (fixed) ---
    const rim = scene.add.graphics();
    rim.lineStyle(radius * 0.13, INK, 1).strokeCircle(0, 0, radius + radius * 0.06);
    rim.lineStyle(radius * 0.09, GOLD, 1).strokeCircle(0, 0, radius + radius * 0.06);
    rim.lineStyle(3, 0xfff1b8, 0.8).strokeCircle(0, 0, radius + radius * 0.03);
    this.bulbsA = scene.add.graphics();
    this.bulbsB = scene.add.graphics();
    const bulbs = this.sliceCount * 2;
    for (let i = 0; i < bulbs; i++) {
      const a = (i / bulbs) * Math.PI * 2;
      const g = i % 2 === 0 ? this.bulbsA : this.bulbsB;
      g.fillStyle(0xffffff, 1).fillCircle(Math.cos(a) * (radius + radius * 0.06), Math.sin(a) * (radius + radius * 0.06), radius * 0.028);
    }
    this.bulbsB.setAlpha(0.35);
    const hub = scene.add.graphics();
    hub.fillStyle(0x000000, 0.25).fillCircle(0, 3, radius * 0.17);
    hub.fillStyle(GOLD, 1).fillCircle(0, 0, radius * 0.17).lineStyle(3, INK, 0.9).strokeCircle(0, 0, radius * 0.17);
    hub.fillStyle(0xfff1b8, 1).fillCircle(0, -radius * 0.04, radius * 0.07);

    // --- the pointer: a fixed arrow at the top, outside the rim ---
    this.pointer = scene.add.graphics();
    const py = -radius - radius * 0.2;
    this.pointer.fillStyle(0x000000, 0.25).fillTriangle(-radius * 0.1, py + 3, radius * 0.1, py + 3, 0, py + radius * 0.3 + 3);
    this.pointer.fillStyle(0xe5533d, 1).fillTriangle(-radius * 0.1, py, radius * 0.1, py, 0, py + radius * 0.3);
    this.pointer.lineStyle(3, INK, 0.9).strokeTriangle(-radius * 0.1, py, radius * 0.1, py, 0, py + radius * 0.3);
    this.pointer.setPosition(0, 0);

    this.add([this.turner, rim, this.bulbsA, this.bulbsB, hub, this.pointer]);
    scene.add.existing(this);
    this.setSize(radius * 2.4, radius * 2.5);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.stopAll());
  }

  get spinning(): boolean {
    return this.turning;
  }

  /** Dims the wheel while no spin is available. */
  setReady(ready: boolean): void {
    this.turner.setAlpha(ready ? 1 : 0.55);
  }

  /** Spins and resolves once the wheel stopped exactly on slice `index` under the pointer. */
  spinTo(index: number): Promise<void> {
    if (this.turning || !this.scene) return Promise.resolve();
    const step = 360 / this.sliceCount;
    const i = Phaser.Math.Clamp(Math.floor(index), 0, this.sliceCount - 1);
    const base = this.angleDeg;
    // The body must end at an angle R with (R + centre of slice i) = 0 under the pointer: R = -(i + 0.5) * step (mod 360).
    const want = ((-(i + 0.5) * step) % 360 + 360) % 360;
    const have = ((base % 360) + 360) % 360;
    const delta = (want - have + 360) % 360;
    const target = base + EXTRA_TURNS * 360 + delta;
    this.turning = true;
    this.lastTickIndex = Math.floor(base / step);
    this.lastTickAt = 0;
    this.bulbTween = this.scene.tweens.add({
      targets: this.bulbsB, alpha: { from: 0.2, to: 1 }, duration: 160, yoyo: true, repeat: -1,
    });
    return new Promise<void>((resolve) => {
      this.finish = resolve;
      const proxy = { a: base };
      this.spinTween = this.scene.tweens.add({
        targets: proxy,
        a: target,
        duration: SPIN_MS,
        ease: 'Cubic.easeOut',
        onUpdate: () => {
          this.angleDeg = proxy.a;
          this.turner.setAngle(proxy.a);
          const tick = Math.floor(proxy.a / step);
          if (tick !== this.lastTickIndex) {
            this.lastTickIndex = tick;
            const now = this.scene.time.now;
            if (now - this.lastTickAt >= TICK_GAP_MS) {
              this.lastTickAt = now;
              sfx.click();
              this.scene.tweens.add({ targets: this.pointer, angle: { from: 0, to: -9 }, duration: 45, yoyo: true });
            }
          }
        },
        onComplete: () => {
          this.angleDeg = target;
          this.turner.setAngle(target);
          this.stopAll();
        },
      });
    });
  }

  /** Confetti and a glow ring; rare prizes are bigger and golden. */
  celebrate(rare: boolean): void {
    if (!this.scene) return;
    const colors = rare ? [0xffd84d, 0xfff1b8, 0xffffff, 0xf2b83a] : [0xff6b6b, 0x4fb0ff, 0x7be07b, 0xffc83d, 0xb98cff];
    const n = rare ? 40 : 22;
    for (let i = 0; i < n; i++) {
      const piece = this.scene.add.rectangle(0, 0, 8 + Math.random() * 6, 5 + Math.random() * 5, colors[i % colors.length]);
      piece.setRotation(Math.random() * 6.28);
      this.add(piece);
      const ang = Math.random() * Math.PI * 2;
      const dist = this.radius * (0.9 + Math.random() * (rare ? 1.1 : 0.7));
      this.scene.tweens.add({
        targets: piece,
        x: Math.cos(ang) * dist,
        y: Math.sin(ang) * dist + this.radius * 0.35,
        rotation: piece.rotation + (Math.random() * 6 - 3),
        alpha: { from: 1, to: 0 },
        duration: 900 + Math.random() * 500,
        ease: 'Cubic.easeOut',
        onComplete: () => piece.destroy(),
      });
    }
    const ring = this.scene.add.graphics();
    ring.lineStyle(rare ? 12 : 8, rare ? 0xffd84d : 0xffffff, 1).strokeCircle(0, 0, this.radius * 1.12);
    this.add(ring);
    this.scene.tweens.add({ targets: ring, scale: rare ? 1.35 : 1.2, alpha: 0, duration: 700, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
    sfx.discover();
    if (rare) sfx.reveal(5, 400);
  }

  private stopAll(): void {
    this.spinTween?.stop();
    this.spinTween = null;
    this.bulbTween?.stop();
    this.bulbTween = null;
    if (this.bulbsB.active) this.bulbsB.setAlpha(0.35);
    this.turning = false;
    const done = this.finish;
    this.finish = null;
    done?.();
  }
}
