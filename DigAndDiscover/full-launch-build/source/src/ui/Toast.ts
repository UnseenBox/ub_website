import Phaser from 'phaser';
import { PALETTE, textStyle } from '../config/Theme';

/** A single reusable message bubble. */
export class Toast extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private readonly icon: Phaser.GameObjects.Image;
  private hideTimer: Phaser.Time.TimerEvent | null = null;
  private baseY = 0;
  private maxW = Infinity;
  private boxW = 0;
  private boxH = 0;

  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0);
    this.bg = scene.add.graphics();
    this.text = scene.add.text(0, 0, '', textStyle(18)).setOrigin(0.5);
    this.icon = scene.add.image(0, 0, '__DEFAULT').setVisible(false);
    this.add([this.bg, this.text, this.icon]);
    this.setAlpha(0).setVisible(false);
    scene.add.existing(this);
  }

  /** `maxWidth`: the bubble never gets wider than this (long messages wrap onto a second line). */
  place(x: number, y: number, fontSize: number, maxWidth = Infinity): void {
    this.baseY = y;
    this.maxW = maxWidth;
    this.setPosition(x, y);
    this.text.setFontSize(fontSize);
  }

  /** Screen rectangle of the bubble while it is up (null when hidden). */
  get box(): Phaser.Geom.Rectangle | null {
    if (!this.visible || this.alpha < 0.05) return null;
    return new Phaser.Geom.Rectangle(this.x - this.boxW / 2, this.baseY - this.boxH / 2, this.boxW, this.boxH);
  }

  /** Takes the bubble away at once (another message needs the room). */
  hideNow(): void {
    this.hideTimer?.remove();
    this.scene.tweens.killTweensOf(this);
    this.setVisible(false).setAlpha(0);
  }

  /** `iconKey` (a texture key) puts a small painted picture in front of the message. */
  show(message: string, durationMs = 1800, iconKey?: string): void {
    const repeat = this.visible && this.text.text === message;
    this.text.setText(message).setWordWrapWidth(null).setAlign('center');
    const iconRoom = iconKey ? this.text.height * 1.15 + 6 : 0;
    if (this.text.width + 36 + iconRoom > this.maxW) this.text.setWordWrapWidth(Math.max(80, this.maxW - 36 - iconRoom), true);
    const h = this.text.height + 16;
    const isz = Math.min(this.text.height, 30) * 1.15;
    if (iconKey) this.icon.setTexture(iconKey).setDisplaySize(isz, isz).setVisible(true);
    else this.icon.setVisible(false);
    const extra = iconKey ? isz + 6 : 0;
    const w = this.text.width + 36 + extra;
    this.boxW = w;
    this.boxH = h;
    this.text.setX(extra / 2);
    this.icon.setPosition(-this.text.width / 2 - 3, 0);
    this.bg.clear();
    this.bg.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -h / 2 + 3, w, h, h / 2);
    this.bg.fillStyle(PALETTE.tray, 0.92).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    this.bg.lineStyle(2, PALETTE.gold, 0.8).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    this.scene.tweens.killTweensOf(this);
    this.setVisible(true);
    if (repeat) {
      this.setAlpha(1).setY(this.baseY);
      this.scene.tweens.add({ targets: this, scale: { from: 1.1, to: 1 }, duration: 200 });
    } else {
      this.setScale(1).setY(this.baseY - 12).setAlpha(0);
      this.scene.tweens.add({ targets: this, y: this.baseY, alpha: 1, duration: 220, ease: 'Back.easeOut' });
    }
    this.hideTimer?.remove();
    this.hideTimer = this.scene.time.delayedCall(durationMs, () => {
      this.scene.tweens.add({ targets: this, alpha: 0, duration: 250, onComplete: () => this.setVisible(false) });
    });
  }
}
