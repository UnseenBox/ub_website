import Phaser from 'phaser';
import { paintStrata } from '../art/StrataArt';
import type { LayerBand } from '../systems/ExcavationSystem';

/** Field units per tile. Many phones cap a texture at 4096 px; tiles keep every texture far below that. */
const TILE_H = 1024;

interface Tile {
  top: number;
  h: number;
  key: string;
  under: Phaser.GameObjects.Image;
  soil: Phaser.GameObjects.RenderTexture;
}

/**
 * The ground of the dig site, cut into horizontal tiles.
 *
 * Each tile has a painted source texture (the strata, deterministic) that also serves as the darker back wall of
 * the shaft, and a RenderTexture copy that holes are erased from. `res` is pixels per field unit: phones use a
 * lower resolution (the dirt is soft and the view is small there), which with the tiles keeps memory low even
 * though the ground is much deeper than before. Once a source tile is on the GPU (WebGL), its canvas is shrunk
 * to free the CPU copy.
 */
export class Terrain {
  private readonly tiles: Tile[] = [];
  private readonly helper: Phaser.GameObjects.Image;

  constructor(
    scene: Phaser.Scene,
    readonly width: number,
    readonly totalH: number,
    surfaceY: number,
    bands: readonly LayerBand[],
    readonly res: number,
    underParent: Phaser.GameObjects.Container,
    soilParent: Phaser.GameObjects.Container,
  ) {
    const R = res;
    const pw = Math.ceil(width * R);
    // One deterministic painting of the whole ground at the target resolution, sliced into tiles, then dropped.
    const full = document.createElement('canvas');
    full.width = pw;
    full.height = Math.ceil(totalH * R);
    const fctx = full.getContext('2d');
    if (fctx) {
      fctx.scale(R, R);
      paintStrata(fctx, { width, height: totalH, surfaceY, bands: bands as LayerBand[] });
    }
    const webgl = scene.sys.game.renderer.type === Phaser.WEBGL;
    for (let top = 0, i = 0; top < totalH; top += TILE_H, i++) {
      const h = Math.min(TILE_H, totalH - top);
      const key = `strata-${i}`;
      const T = scene.textures;
      if (T.exists(key)) T.remove(key);
      const ph = Math.max(1, Math.ceil(h * R));
      const tex = T.createCanvas(key, pw, ph);
      if (!tex) throw new Error(`Could not create ${key}`);
      tex.getContext().drawImage(full, 0, Math.floor(top * R), pw, ph, 0, 0, pw, ph);
      tex.refresh();

      // The back wall: the same strata, darkened. The first tile is cropped so the grass is not repeated.
      const under = scene.add.image(0, top, key).setOrigin(0, 0).setScale(1 / R).setTint(0x5d5a6c);
      if (top === 0) under.setCrop(0, Math.ceil((surfaceY + 6) * R), pw, ph - Math.ceil((surfaceY + 6) * R));
      underParent.add(under);
      const soil = scene.add.renderTexture(0, top, pw, ph).setOrigin(0, 0).setScale(1 / R);
      soil.draw(key, 0, 0);
      soilParent.add(soil);
      this.tiles.push({ top, h, key, under, soil });
      if (webgl) {
        // The pixels now live on the GPU; the CPU copy is only needed by the Canvas renderer.
        const canvas = tex.getCanvas();
        canvas.width = 1;
        canvas.height = 1;
      }
    }
    full.width = 0;
    full.height = 0;
    this.helper = scene.make.image({ key: this.tiles[0].key, add: false }).setOrigin(0, 0);
  }

  setTint(tint: number): void {
    for (const t of this.tiles) t.soil.setTint(tint);
  }

  /**
   * Erases a hole stamp (an image whose scale is already in field units, centred on cx, cy) from every tile it
   * touches. `reach` is the stamp's half height in field units.
   */
  eraseStamp(stamp: Phaser.GameObjects.Image, cx: number, cy: number, reach: number): void {
    const R = this.res;
    const sx = stamp.scaleX;
    const sy = stamp.scaleY;
    stamp.setScale(sx * R, sy * R);
    for (const t of this.tiles) {
      if (cy + reach < t.top - 2 || cy - reach > t.top + t.h + 2) continue;
      t.soil.erase(stamp, cx * R, (cy - t.top) * R);
    }
    stamp.setScale(sx, sy);
  }

  /** Erases any shape drawn in field units (a Graphics), from every tile it touches between yMin and yMax. */
  eraseShape(shape: Phaser.GameObjects.Graphics, yMin: number, yMax: number): void {
    const R = this.res;
    shape.setScale(R);
    for (const t of this.tiles) {
      if (yMax < t.top || yMin > t.top + t.h) continue;
      t.soil.erase(shape, 0, -t.top * R);
    }
  }

  /** Paints the original ground back into a strip (holes that slowly refill). Field units. */
  restoreStrip(x: number, y: number, w: number, h: number): void {
    const R = this.res;
    for (const t of this.tiles) {
      const y0 = Math.max(y, t.top);
      const y1 = Math.min(y + h, t.top + t.h);
      if (y1 <= y0) continue;
      this.helper.setTexture(t.key).setCrop(Math.floor(x * R), Math.floor((y0 - t.top) * R), Math.ceil(w * R), Math.ceil((y1 - y0) * R));
      // A cropped image keeps its place in the picture, so it is drawn at the origin: the strip lands exactly where it was.
      t.soil.draw(this.helper, 0, 0);
    }
  }

  destroy(): void {
    this.helper.destroy();
  }
}
