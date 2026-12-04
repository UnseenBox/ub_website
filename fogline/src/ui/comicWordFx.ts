// Pops comic sound words in battle (see comicWords.ts for which word): it grows in, tilted,
// rises and fades; at most six are on screen, the oldest goes first.

import Phaser from 'phaser';
import { DEPTH } from '../game/depths';
import { INK, PAL } from '../rendering/comic/ink';
import { STENCIL } from './kit';

const MAX_WORDS = 6;
const pools = new WeakMap<Phaser.Scene, Phaser.GameObjects.Text[]>();

/** Pops `word` at (x, y): it grows in, tilted, rises 30 px and fades. */
export function showWord(scene: Phaser.Scene, x: number, y: number, word: string): void {
  const pool = pools.get(scene) ?? [];
  pools.set(scene, pool);
  while (pool.length >= MAX_WORDS) pool.shift()?.destroy();
  const t = scene.add.text(x, y, word, {
    fontFamily: STENCIL, fontSize: '44px', color: PAL.lamp, stroke: INK, strokeThickness: 9,
  }).setOrigin(0.5).setRotation(-0.12).setScale(0.4).setDepth(DEPTH.crosshair - 1);
  pool.push(t);
  scene.tweens.add({
    targets: t, scale: 1.1, duration: 160, ease: 'Back.Out',
    onComplete: () => scene.tweens.add({ targets: t, scale: 1, duration: 100 }),
  });
  scene.tweens.add({
    targets: t, y: y - 30, alpha: 0, delay: 260, duration: 500,
    onComplete: () => {
      const i = pool.indexOf(t);
      if (i >= 0) pool.splice(i, 1);
      t.destroy();
    },
  });
}
