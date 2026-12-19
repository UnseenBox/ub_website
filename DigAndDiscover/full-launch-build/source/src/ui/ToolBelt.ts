import Phaser from 'phaser';
import { PALETTE } from '../config/Theme';
import { storeIconKey } from '../art/StoreArt';

/**
 * The tool belt on the dig screen: a column of round slots, one tool each, the tool in the hands ringed in gold.
 * A tap takes that tool. The game state decides what is in the belt (see GameState.beltTools).
 */
export class ToolBelt extends Phaser.GameObjects.Container {
  private slots: Array<{ bg: Phaser.GameObjects.Graphics; icon: Phaser.GameObjects.Image; id: string }> = [];
  private r = 24;
  private maxR = 24;
  private maxH = Infinity;
  private key = '';
  private readonly bounds = new Phaser.Geom.Rectangle();

  constructor(scene: Phaser.Scene, private readonly onPick: (id: string) => void) {
    super(scene, 0, 0);
    scene.add.existing(this);
  }

  /** Lays the slots out from the bottom-left corner (x, bottom) upward. Returns nothing; call `sync` after. */
  place(x: number, bottom: number, radius: number, maxHeight = Infinity): void {
    this.maxR = radius;
    this.maxH = maxHeight;
    this.setPosition(x, bottom);
    this.key = '';
  }

  /** Redraws when the tools or the one in the hands changed (cheap otherwise). */
  sync(tools: readonly string[], equipped: string, locked: boolean): void {
    const key = `${tools.join(',')}|${equipped}|${locked}|${this.maxR}|${this.maxH}`;
    if (key === this.key) return;
    this.key = key;
    // Smaller slots when the column would not fit the free height (short landscape phones).
    const n = Math.max(1, tools.length);
    this.r = Math.max(15, Math.min(this.maxR, Math.floor(this.maxH / (n * 2 + (n - 1) * 0.35))));
    for (const s of this.slots) {
      s.bg.destroy();
      s.icon.destroy();
    }
    this.slots = [];
    const r = this.r;
    const gap = Math.round(r * 0.35);
    tools.forEach((id, i) => {
      const y = -r - i * (r * 2 + gap);
      const on = id === equipped;
      const bg = this.scene.add.graphics();
      bg.fillStyle(0x000000, 0.28).fillCircle(0, y + 3, r);
      bg.fillStyle(on ? 0x5a3a1c : PALETTE.tray, on ? 0.95 : 0.82).fillCircle(0, y, r);
      bg.lineStyle(on ? Math.max(3, r * 0.14) : 2, on ? PALETTE.gold : 0xffffff, on ? 1 : 0.25).strokeCircle(0, y, r - 1);
      const icon = this.scene.add.image(0, y, storeIconKey(id));
      icon.setScale((r * 1.45) / Math.max(icon.width, icon.height, 1)).setAlpha(locked && !on ? 0.45 : 1);
      this.add([bg, icon]);
      this.slots.push({ bg, icon, id });
    });
    const h = tools.length * (r * 2 + gap) - gap;
    this.bounds.setTo(this.x - r - 4, this.y - h - 4, r * 2 + 8, h + 8);
    this.setVisible(tools.length > 0);
  }

  /** Screen rectangle of the belt (the dig site ignores presses here). */
  hits(x: number, y: number): boolean {
    return this.visible && this.bounds.contains(x, y);
  }

  /** A press at (x, y) in screen px: picks the slot under it, if any. */
  press(x: number, y: number): boolean {
    if (!this.hits(x, y)) return false;
    const r = this.r;
    const gap = Math.round(r * 0.35);
    for (let i = 0; i < this.slots.length; i++) {
      const cy = this.y - r - i * (r * 2 + gap);
      if (Math.abs(y - cy) <= r + gap / 2 && Math.abs(x - this.x) <= r + 4) {
        this.onPick(this.slots[i].id); // the belt redraws itself (the new tool gets the gold ring)
        return true;
      }
    }
    return true;
  }

  /** The tool after the one in the hands (Q key). */
  nextTool(equipped: string): string | null {
    if (this.slots.length < 2) return null;
    const i = this.slots.findIndex((s) => s.id === equipped);
    return this.slots[(i + 1) % this.slots.length].id;
  }
}
