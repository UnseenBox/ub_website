// The style sheet (?sheet=1): every drawn picture on one comic-paper page, row by row, for review.

import Phaser from 'phaser';
import { PAL } from '../rendering/comic/ink';
import { INK_N } from '../ui/comicStyle';
import { STENCIL, text } from '../ui/kit';
import { VIEW } from './config';
import { SHEET_KEYS } from './sheetKeys';

const ROW_H = 104;
const LABEL_H = 30;

export class SheetScene extends Phaser.Scene {
  constructor() {
    super('Sheet');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(PAL.paper);
    let y = 8;
    for (const group of SHEET_KEYS) {
      text(this, 16, y, group.label, { size: 20, font: STENCIL, color: INK_N });
      let x = 16;
      for (const key of group.keys) {
        if (!this.textures.exists(key)) continue;
        const src = this.textures.get(key).getSourceImage() as { width: number; height: number };
        const k = ROW_H / src.height;
        const w = src.width * k;
        if (x + w > VIEW.width - 16) break;
        this.add.image(x, y + LABEL_H, key).setOrigin(0).setScale(k);
        this.add.rectangle(x, y + LABEL_H, w, ROW_H).setOrigin(0).setStrokeStyle(2, INK_N, 0.4);
        x += w + 10;
      }
      y += LABEL_H + ROW_H + 8;
    }
  }
}
