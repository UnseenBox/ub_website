import Phaser from 'phaser';
import { px, py, view } from './dpr';
import { PALETTE, outlinedStyle } from '../config/Theme';
import { state } from '../core/GameState';

/**
 * A paper card over the paused game (settings, what's new): dims the screen, swallows taps under the card, pauses the
 * dig site or workshop underneath, scales the card to fit and follows window resizes. Subclasses fill `content` in
 * `buildContent()` and return the card height.
 */
export abstract class CardScene extends Phaser.Scene {
  protected dim!: Phaser.GameObjects.Rectangle;
  protected card!: Phaser.GameObjects.Container;
  protected content!: Phaser.GameObjects.Container;
  protected cardW = 440;
  protected cardH = 360;
  private pausedKey: string | null = null;
  protected closing = false;

  /** Builds everything inside the card (below the ribbon at y = 92). Returns the card height. */
  protected abstract buildContent(): number;

  /** Ribbon title colour. */
  protected ribbonColor = 0xff8a3d;

  create(): void {
    this.closing = false;
    const { width: w, height: h } = view(this);
    this.pausedKey = state.mode === 'dig' ? 'Dig' : 'Workshop';
    if (this.scene.isActive(this.pausedKey)) this.scene.pause(this.pausedKey);
    else this.pausedKey = null;

    this.dim = this.add.rectangle(0, 0, w, h, 0x120a04, 0).setOrigin(0, 0).setInteractive();
    this.tweens.add({ targets: this.dim, fillAlpha: 0.72, duration: 200 });
    this.dim.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
      if (!this.insideCard(p)) this.close();
    });

    this.card = this.add.container(0, 0);
    const panel = this.add.graphics();
    this.content = this.add.container(0, 0);
    this.card.add([panel, this.content]);
    this.cardH = this.buildContent();
    const ph = this.cardH - 8;
    panel.fillStyle(0x000000, 0.3).fillRoundedRect(4, 12, this.cardW, ph, 24);
    panel.fillStyle(0xfff3dc).fillRoundedRect(0, 4, this.cardW, ph, 24);
    panel.lineStyle(4, 0x3b2616, 0.9).strokeRoundedRect(0, 4, this.cardW, ph, 24);
    panel.lineStyle(2, PALETTE.gold, 0.5).strokeRoundedRect(8, 12, this.cardW - 16, ph - 16, 18);

    this.fit();
    const scale = this.card.scale;
    this.card.setAlpha(0).setScale(scale * 0.9);
    this.tweens.add({ targets: this.card, alpha: 1, scale, duration: 240, ease: 'Back.easeOut' });

    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
      if (this.pausedKey && this.scene.isPaused(this.pausedKey)) this.scene.resume(this.pausedKey);
      this.pausedKey = null;
    });
  }

  /** The coloured ribbon at the top with a title (an icon key or a word). */
  protected ribbon(label: string, icon?: string): void {
    const parts: Phaser.GameObjects.GameObject[] = [];
    let width = 0;
    let img: Phaser.GameObjects.Image | null = null;
    let text: Phaser.GameObjects.Text | null = null;
    if (icon) {
      img = this.add.image(0, 40, icon).setDisplaySize(40, 40);
      width += 44;
    }
    if (label) {
      text = this.add.text(0, 40, label, outlinedStyle(30)).setOrigin(0, 0.5);
      width += text.width;
    }
    const rw = width + 56;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(this.cardW / 2 - rw / 2, 20, rw, 54, 14);
    g.fillStyle(this.ribbonColor).fillRoundedRect(this.cardW / 2 - rw / 2, 14, rw, 54, 14);
    g.fillStyle(0xffffff, 0.22).fillRoundedRect(this.cardW / 2 - rw / 2 + 8, 18, rw - 16, 16, 8);
    g.lineStyle(3, 0x3b2616, 0.9).strokeRoundedRect(this.cardW / 2 - rw / 2, 14, rw, 54, 14);
    parts.push(g);
    let x = this.cardW / 2 - width / 2;
    if (img) {
      img.setX(x + 20);
      x += 44;
      parts.push(img);
    }
    if (text) {
      text.setX(x);
      parts.push(text);
    }
    this.content.add(parts);
  }

  protected close(): void {
    if (this.closing) return;
    this.closing = true;
    this.tweens.add({ targets: this.card, alpha: 0, duration: 150 });
    this.tweens.add({ targets: this.dim, fillAlpha: 0, duration: 170, onComplete: () => this.scene.stop() });
  }

  protected fit(): void {
    const { width: w, height: h } = view(this);
    const s = Math.min(1.15, (w - 16) / this.cardW, (h - 16) / this.cardH);
    this.card.setScale(s);
    this.card.setPosition((w - this.cardW * s) / 2, (h - this.cardH * s) / 2);
  }

  private insideCard(p: Phaser.Input.Pointer): boolean {
    const s = this.card.scaleX;
    const x = px(p);
    const y = py(p);
    return x >= this.card.x && x <= this.card.x + this.cardW * s && y >= this.card.y && y <= this.card.y + this.cardH * s;
  }

  private onResize(): void {
    const { width: w, height: h } = view(this);
    this.dim.setSize(w, h);
    (this.dim.input?.hitArea as Phaser.Geom.Rectangle | undefined)?.setTo(0, 0, w, h);
    this.fit();
  }
}
