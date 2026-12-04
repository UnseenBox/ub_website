// The opening's live scenes, one per page: the game's own field, sandbags, monsters and cats
// acting out the story, so it reads at a glance. Each scene returns its root and an update for the
// seconds into its page.

import Phaser from 'phaser';
import { audio } from '../audio/AudioManager';
import { CREATURES } from '../puppet/index';
import { PuppetBody } from '../puppet/body';
import { ANIMS, CELL, type CatAnim, animKey, frameAt, frameName } from '../rendering/catAnim';
import { COVER_TOP } from '../rendering/ViewArt';
import type { Vignette } from '../data/storyBeats';
import { VIEW } from './config';
import { project } from './perspective';
import { BLEED, MAX_SCREEN } from './screen';

export interface Stage {
  root: Phaser.GameObjects.Container;
  update(t: number): void;
  /** Seconds into the page when its sound word bursts out. */
  wordAt: number;
}

const FEET = (CELL.h - 6) / CELL.h;

interface Cat {
  s: Phaser.GameObjects.Sprite;
  play(anim: CatAnim, t: number): void;
}

function cat(scene: Phaser.Scene, root: Phaser.GameObjects.Container, letter: string): Cat {
  const s = scene.add.sprite(0, 0, animKey(letter), frameName('sit', 0)).setOrigin(0.5, FEET);
  root.add(s);
  return { s, play: (anim, t) => s.setFrame(frameName(anim, Math.min(ANIMS[anim].frames - 1, frameAt(anim, t)))) };
}

/** Puts a cat on the field at (x, z): 1.25 m a cell tall. */
function onGround(c: Cat, x: number, z: number, lift = 0, flip = x > 0): void {
  const p = project(x, z);
  c.s.setPosition(p.sx, p.sy - lift * p.ppm).setScale((1.25 * p.ppm) / CELL.h).setFlipX(flip);
}

function field(scene: Phaser.Scene, root: Phaser.GameObjects.Container): void {
  root.add(scene.add.rectangle(-BLEED.x, -BLEED.y, MAX_SCREEN.width, MAX_SCREEN.height, 0x15201e).setOrigin(0));
  root.add(scene.add.image(0, 0, 'backdrop').setOrigin(0));
  root.add(scene.add.image(0, VIEW.horizonY, 'ground').setOrigin(0));
}

function sandbags(scene: Phaser.Scene, root: Phaser.GameObjects.Container): void {
  root.add(scene.add.image(0, COVER_TOP, 'parapet').setOrigin(0));
}

function fogLayer(scene: Phaser.Scene, root: Phaser.GameObjects.Container, alpha: number): Phaser.GameObjects.TileSprite {
  const f = scene.add.tileSprite(0, 150, VIEW.width, 380, 'fog_tile').setOrigin(0).setAlpha(alpha).setTileScale(1.6, 4).setTint(0xaec8c0);
  root.add(f);
  return f;
}

function darkness(scene: Phaser.Scene, root: Phaser.GameObjects.Container, alpha: number): Phaser.GameObjects.Rectangle {
  const r = scene.add.rectangle(-BLEED.x, -BLEED.y, MAX_SCREEN.width, MAX_SCREEN.height, 0x04100e).setOrigin(0).setAlpha(alpha);
  root.add(r);
  return r;
}

interface Monster {
  at(x: number, z: number, t: number, walking: boolean): void;
}

/** A monster puppet from the game, `heightM` tall, walking where it is put. */
function monster(scene: Phaser.Scene, root: Phaser.GameObjects.Container, look: string, heightM: number, flip = false): Monster {
  const body = new PuppetBody(scene, CREATURES[look], look);
  const c = scene.add.container(0, 0, [...body.images, ...body.glows]);
  root.add(c);
  return {
    at: (x, z, t, walking) => {
      const p = project(x, z);
      const s = (heightM * p.ppm) / body.height;
      c.setPosition(p.sx, p.sy).setScale(flip ? -s : s, s);
      body.pose({ time: t, walk: walking ? t * 5 : 0, moving: walking ? 1 : 0, attack: -1, channel: -1, release: -1, hit: 0, hitDir: 1, death: -1, deathDir: 1 });
    },
  };
}

interface Cage {
  at(x: number, z: number, t: number, lift?: number): { x: number; y: number };
  open(): void;
  cats: Cat[];
}

function cage(scene: Phaser.Scene, root: Phaser.GameObjects.Container, letters: string[], anim: CatAnim): Cage {
  const cats = letters.map((l) => cat(scene, root, l));
  const bars = scene.add.image(0, 0, 'cage_bars').setOrigin(0.5, 1);
  root.add(bars);
  let open = false;
  return {
    cats,
    at: (x, z, t, lift = 0) => {
      const p = project(x, z);
      const s = (2 * p.ppm) / 256;
      const y = p.sy - lift * p.ppm;
      bars.setPosition(p.sx, y).setScale(s);
      if (!open) cats.forEach((c, i) => {
        const off = cats.length === 1 ? 0 : i ? 46 : -46;
        c.s.setPosition(p.sx + off * s, y - 12 * s).setScale(s * (cats.length === 1 ? 1.7 : 1.35)).setFlipX(i === 1);
        c.play(anim, t + i * 0.4);
      });
      return { x: p.sx, y: y - 128 * s };
    },
    open: () => {
      open = true;
      bars.setTexture('cage_open');
    },
  };
}

type Builder = (scene: Phaser.Scene, root: Phaser.GameObjects.Container) => Omit<Stage, 'root'>;

const SIT_X = 430, SIT_Y = COVER_TOP + 18, SIT_SCALE = 2.7;

const BUILDERS: Record<Vignette, Builder> = {
  // Juniper on the sandbags in the evening: sitting, washing, saying hello.
  friend: (scene, root) => {
    field(scene, root);
    sandbags(scene, root);
    const j = cat(scene, root, 'j');
    j.s.setPosition(SIT_X, SIT_Y).setScale(SIT_SCALE);
    return {
      wordAt: 3.4,
      update: (t) => {
        if (t < 2) j.play('sit', t);
        else if (t < 3.4) j.play('lick', t);
        else j.play('meow', t);
      },
    };
  },
  // The fog rolls in from the right; Juniper arches; cats run in from the fields.
  fog: (scene, root) => {
    field(scene, root);
    const f = fogLayer(scene, root, 0);
    const dark = darkness(scene, root, 0);
    const runners = [{ c: cat(scene, root, 'a'), x: -7, z: 30 }, { c: cat(scene, root, 'b'), x: 6, z: 24 }, { c: cat(scene, root, 'd'), x: 9, z: 36 }];
    sandbags(scene, root);
    const j = cat(scene, root, 'j');
    j.s.setPosition(SIT_X, SIT_Y).setScale(SIT_SCALE);
    return {
      wordAt: 0.8,
      update: (t) => {
        f.setAlpha(Math.min(0.9, t / 3));
        f.tilePositionX = t * 60;
        dark.setAlpha(Math.min(0.42, t / 6));
        if (t < 1.3) j.play('sit', t);
        else j.play('scared', t);
        runners.forEach(({ c, x, z }, i) => {
          const k = Math.max(0, t - 1.2 - i * 0.3);
          c.s.setVisible(k > 0);
          onGround(c, x * Math.max(0.35, 1 - k * 0.18), Math.max(9, z - k * 8));
          c.play('run', t + i * 0.2);
        });
      },
    };
  },
  // Two monsters stalk out of the fog; frightened cats shake behind bars.
  monsters: (scene, root) => {
    field(scene, root);
    fogLayer(scene, root, 0.55);
    darkness(scene, root, 0.28);
    const brood = monster(scene, root, 'brood', 3.4);
    const hound = monster(scene, root, 'hound', 1.9);
    const left = cage(scene, root, ['a', 'c'], 'scared');
    const right = cage(scene, root, ['b', 'd'], 'hide');
    sandbags(scene, root);
    return {
      wordAt: 1,
      update: (t) => {
        brood.at(4.2, Math.max(13, 30 - t * 4), t, true);
        hound.at(-4.8 + t * 0.25, Math.max(11, 24 - t * 3.2), t + 0.4, true);
        left.at(-1.9, 10.5, t);
        right.at(2.1, 15, t + 0.7);
      },
    };
  },
  // The hound runs off into the fog with Juniper's cage on its back.
  taken: (scene, root) => {
    field(scene, root);
    const dark = darkness(scene, root, 0.2);
    const hound = monster(scene, root, 'hound', 2.4);
    const j = cage(scene, root, ['j'], 'meow');
    const f = fogLayer(scene, root, 0.35);
    sandbags(scene, root);
    return {
      wordAt: 0.5,
      update: (t) => {
        const z = 8 + t * 4.2, x = -0.4 + t * 0.9;
        hound.at(x, z, t, true);
        j.at(x - 0.2, z - 0.05, t, 1.35 + Math.sin(t * 9) * 0.08);
        f.setAlpha(Math.min(0.9, 0.35 + t * 0.13));
        f.tilePositionX = -t * 40;
        dark.setAlpha(Math.min(0.45, 0.2 + t * 0.05));
      },
    };
  },
  // How to free them: the sights find the lock, a shot, the cage bursts open, the cats run.
  lock: (scene, root) => {
    field(scene, root);
    darkness(scene, root, 0.18);
    const c = cage(scene, root, ['a', 'd'], 'meow');
    const flash = scene.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd080).setVisible(false);
    const sights = scene.add.graphics();
    sights.lineStyle(5, 0x16120f, 1).strokeCircle(0, 0, 36);
    sights.lineStyle(3, 0xf4ead2, 1).strokeCircle(0, 0, 36);
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) sights.lineStyle(5, 0xf4ead2, 1).lineBetween(dx * 20, dy * 20, dx * 52, dy * 52);
    const freed = [cat(scene, root, 'a'), cat(scene, root, 'd')];
    for (const f of freed) f.s.setVisible(false);
    sandbags(scene, root);
    root.add([flash, sights]);
    let shot = false;
    const FIRE = 2.1;
    return {
      wordAt: FIRE,
      update: (t) => {
        const lock = c.at(0, 7, t);
        const k = Phaser.Math.Easing.Cubic.Out(Math.min(1, t / (FIRE - 0.3)));
        sights.setPosition(1040 + (lock.x - 1040) * k, 620 + (lock.y - 620) * k).setAlpha(t > FIRE + 0.5 ? 0 : 1);
        if (t >= FIRE && !shot) {
          shot = true;
          c.open();
          for (const x of c.cats) x.s.setVisible(false);
          audio.play('shot_service', { volume: 0.7 });
          audio.play('cage_open', { volume: 0.8 });
          audio.play('meow', { volume: 0.8 });
        }
        flash.setPosition(lock.x, lock.y).setScale(1.4).setVisible(t >= FIRE && t < FIRE + 0.12);
        if (!shot) return;
        const since = t - FIRE;
        freed.forEach((f, i) => {
          const side = i ? 1 : -1;
          const leap = Math.min(1, Math.max(0, since - i * 0.12) / 0.55);
          const away = Math.max(0, since - 0.9 - i * 0.12);
          f.s.setVisible(since > i * 0.12);
          onGround(f, side * (0.4 + leap * 1.5), Math.max(5.6, 6.8 - away * 0.9), Math.sin(leap * Math.PI) * 0.9, side < 0);
          f.play(leap < 1 ? 'leap' : away > 0 ? 'run' : 'meow', leap < 1 ? leap * 0.49 : since);
        });
      },
    };
  },
  // Cats race home and celebrate on the wall.
  home: (scene, root) => {
    field(scene, root);
    fogLayer(scene, root, 0.2);
    sandbags(scene, root);
    const crew = [{ letter: 'a', x: -8, z: 26, wall: 190 }, { letter: 'b', x: 7, z: 21, wall: 1080 }, { letter: 'c', x: -4, z: 32, wall: 330 }, { letter: 'd', x: 3, z: 28, wall: 940 }]
      .map((d, i) => ({ ...d, i, c: cat(scene, root, d.letter) }));
    return {
      wordAt: 2,
      update: (t) => {
        for (const m of crew) {
          const run = Math.min(1, t / (1.5 + m.i * 0.18));
          if (run < 1) {
            onGround(m.c, m.x * (1 - run * 0.6), m.z + (7 - m.z) * run);
            m.c.play('run', t + m.i * 0.2);
            continue;
          }
          const up = Math.min(1, (t - (1.5 + m.i * 0.18)) / 0.45);
          const from = project(m.x * 0.4, 7);
          m.c.s.setPosition(from.sx + (m.wall - from.sx) * up, from.sy + (SIT_Y - from.sy) * up - Math.sin(up * Math.PI) * 70)
            .setScale(1.5).setFlipX(m.wall > VIEW.centerX);
          m.c.play(up < 1 ? 'leap' : 'cheer', up < 1 ? up * 0.49 : t + m.i * 0.15);
        }
      },
    };
  },
};

export function buildStage(scene: Phaser.Scene, kind: Vignette): Stage {
  const root = scene.add.container(0, 0);
  return { root, ...BUILDERS[kind](scene, root) };
}
