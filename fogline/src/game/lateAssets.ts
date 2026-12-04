// Pictures a first-time player does not need to see the first fight (the other guns, the
// monsters that come later, the menu buttons, the map). In the CrazyGames build they are put
// off, so the game reaches play on a lighter download, and brought in once play has begun.
// Anything that needs them (the results, the menu) waits on `lateReady()` first.

import type Phaser from 'phaser';
import { fillPlaceholder } from '../rendering/CatPlaceholders';

export interface LateImage {
  key: string;
  url: string;
}

type Loader = (item: LateImage) => Promise<void>;

let queue: LateImage[] = [];
let running: Promise<void> | null = null;
let whenIn: () => void = () => undefined;
let textures: Phaser.Textures.TextureManager | null = null;

/** Puts these pictures off. `then` runs once they are all in (it sets up what needs them). */
export function deferImages(items: LateImage[], then: () => void, manager: Phaser.Textures.TextureManager | null = null): void {
  queue = items;
  running = null;
  whenIn = then;
  textures = manager;
}

/** Fetches one picture into the game's textures. A picture that will not come is skipped. */
const fromNetwork: Loader = (item) =>
  new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      if (textures && !textures.exists(item.key)) textures.addImage(item.key, image);
      else if (textures) fillPlaceholder(textures.get(item.key) as Phaser.Textures.CanvasTexture, image);
      resolve();
    };
    image.onerror = () => {
      console.warn(`[fogline] could not load ${item.url}`);
      resolve();
    };
    image.src = item.url;
  });

/** Brings in everything put off (once). */
export function startLate(load: Loader = fromNetwork): Promise<void> {
  running ??= Promise.all(queue.map((item) => load(item).catch(() => undefined))).then(() => {
    queue = [];
    whenIn();
  });
  return running;
}

/** Whether any put-off picture has still to arrive. */
export function lateWaiting(): boolean {
  return queue.length > 0;
}

/** Runs `then` at once when nothing is waiting, else when the pictures are in. */
export function whenLate(then: () => void): void {
  if (lateWaiting()) void startLate().then(then);
  else then();
}

/** Resolves when nothing is still to arrive: at once if nothing was put off, else after fetching it. */
export function lateReady(load?: Loader): Promise<void> {
  return running || queue.length ? startLate(load) : Promise.resolve();
}
