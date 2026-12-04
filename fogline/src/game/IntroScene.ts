// The opening and Juniper's story beats, as comic book pages: each page is one to three panels cut
// from a painted picture, with ink borders, halftone dots, a caption bar and a sound word that
// bursts into the panel. Panels slam in one after another; the camera sweeps across them. Fog
// drifts over everything and a sound plays on each page. Any tap or key shows SKIP; a second one
// skips. It plays whichever way a phone is held (it is not a battle).

import Phaser from 'phaser';
import { audio } from '../audio/AudioManager';
import { BEATS, type BeatFrame, type BeatId, type IntroData, beatSeconds, panelShot, shotTransform } from '../data/storyBeats';
import { hasRealPicture } from '../rendering/CatPlaceholders';
import { profile } from '../systems/Profile';
import { telemetry } from '../portal/telemetry';
import { icon } from '../ui/icons';
import { C, STENCIL, text } from '../ui/kit';
import { VIEW } from './config';
import { comicPanels, type Panel } from './comicLayout';
import { type Stage, buildStage } from './introStage';
import { BLEED, MAX_SCREEN } from './screen';

/** Seconds two pages overlap. */
const FADE = 0.6;
/** The black gutter between panels and around the page. */
const GUTTER = 14;
const INK = 0x0b0b0b;
const PAPER = 0xf2ead8;
const HALFTONE = 'comic_dots';

interface PanelView {
  box: Panel;
  img: Phaser.GameObjects.Image;
  start: number;
  revealed: boolean;
  cover: Phaser.GameObjects.Rectangle;
  base: number;
}

interface Page {
  root: Phaser.GameObjects.Container;
  frame: BeatFrame;
  panels: PanelView[];
  /** The live scene, and whether its sound word has burst yet. */
  stage?: Stage;
  said?: boolean;
}

export class IntroScene extends Phaser.Scene {
  private beat: BeatId = 'intro';
  private then: IntroData['then'] = { scene: 'Map' };
  private frames: BeatFrame[] = [];
  private index = -1;
  private t = 0;
  private elapsed = 0;
  private page: Page | null = null;
  private fogs: Phaser.GameObjects.TileSprite[] = [];
  private skip: Phaser.GameObjects.Container | null = null;
  private title: Phaser.GameObjects.Text | null = null;
  private done = false;

  constructor() {
    super('Intro');
  }

  create(data: IntroData): void {
    this.beat = data?.beat ?? 'intro';
    this.then = data?.then ?? { scene: 'Map' };
    this.frames = BEATS[this.beat];
    this.index = -1;
    this.t = 0;
    this.elapsed = 0;
    this.page = null;
    this.skip = null;
    this.title = null;
    this.done = false;
    this.input.setDefaultCursor('default');
    this.cameras.main.setBackgroundColor(0x000000);
    this.makeHalftone();
    // Two fog layers drift across at different speeds over every page.
    this.fogs = [0.28, 0.18].map((alpha, i) => this.add.tileSprite(-BLEED.x, -BLEED.y, MAX_SCREEN.width, MAX_SCREEN.height, 'fog_tile')
      .setOrigin(0).setAlpha(alpha).setDepth(50 + i).setTint(i ? 0x9aa8a0 : 0xc8d0c8).setTileScale(1.4 + i * 0.6));
    // A vignette keeps the eye in the middle.
    const vignette = this.add.graphics().setDepth(60);
    for (let k = 0; k < 6; k++) {
      vignette.lineStyle(70, 0x000000, 0.12).strokeRect(-BLEED.x + k * 30, -BLEED.y + k * 30, MAX_SCREEN.width - k * 60, MAX_SCREEN.height - k * 60);
    }
    this.input.on('pointerdown', () => this.tap());
    this.input.keyboard?.on('keydown', () => this.tap());
    telemetry.track('intro_start', { beat: this.beat });
    this.next();
  }

  override update(_time: number, deltaMs: number): void {
    if (this.done) return;
    const dt = Math.min(0.1, deltaMs / 1000);
    this.t += dt;
    this.elapsed += dt;
    this.fogs.forEach((f, i) => { f.tilePositionX += dt * (14 + i * 22); f.tilePositionY += dt * (i ? -3 : 2); });
    const frame = this.frames[this.index];
    if (this.page && frame) this.animate(this.page, Math.min(frame.seconds, this.t));
    if (frame && this.t >= frame.seconds - FADE) {
      if (this.index < this.frames.length - 1) this.next();
      else if (this.t >= frame.seconds) this.finish(false);
    }
  }

  /** The dot texture the comic panels are shaded with (made once). */
  private makeHalftone(): void {
    if (this.textures.exists(HALFTONE)) return;
    const g = this.make.graphics({}, false);
    g.fillStyle(INK, 1);
    g.fillCircle(2, 2, 1.6);
    g.generateTexture(HALFTONE, 4, 4);
    g.destroy();
  }

  /** Builds the next page and brings it in over the last one. */
  private next(): void {
    this.index++;
    this.t = 0;
    const frame = this.frames[this.index];
    const old = this.page;
    const page = this.buildPage(frame, this.index);
    page.root.setAlpha(0);
    this.tweens.add({ targets: page.root, alpha: 1, duration: this.index === 0 ? 900 : FADE * 1000, onComplete: () => old?.root.destroy() });
    if (old) this.tweens.add({ targets: old.root, alpha: 0, duration: FADE * 1000 });
    this.page = page;
    if (frame.sound) audio.play(frame.sound, { volume: 0.7 });
    if (frame.title) this.showTitle(frame.title);
  }

  /** One page: the black gutter, each panel's picture with its ink border and halftone, and the caption bar. */
  private buildPage(frame: BeatFrame, depth: number): Page {
    // A live scene plays the page, unless a supplied picture has taken its place.
    if (frame.vignette && !hasRealPicture(this.textures, frame.key)) return this.buildLivePage(frame, depth);
    const root = this.add.container(0, 0).setDepth(depth);
    root.add(this.add.rectangle(-BLEED.x, -BLEED.y, MAX_SCREEN.width, MAX_SCREEN.height, INK));
    const boxes = comicPanels(frame.panels, VIEW.width, VIEW.height, GUTTER);
    const src = this.textures.get(frame.key).getSourceImage() as { width: number; height: number };
    const panels: PanelView[] = boxes.map((box, i) => {
      const mask = this.make.graphics({}, false);
      mask.fillStyle(0xffffff).fillRect(box.x, box.y, box.w, box.h);
      const img = this.add.image(box.x, box.y, frame.key).setOrigin(0.5);
      img.setMask(mask.createGeometryMask());
      const dots = this.add.tileSprite(box.x, box.y, box.w, box.h, HALFTONE).setOrigin(0).setAlpha(0.16);
      dots.setMask(mask.createGeometryMask());
      const ink = this.add.graphics();
      ink.lineStyle(8, INK, 1).strokeRect(box.x, box.y, box.w, box.h);
      ink.lineStyle(2, PAPER, 0.85).strokeRect(box.x + 5, box.y + 5, box.w - 10, box.h - 10);
      const cover = this.add.rectangle(box.x, box.y, box.w, box.h, 0xffffff, 0).setOrigin(0);
      root.add([img, dots, ink, cover]);
      const view: PanelView = { box, img, start: (i * frame.seconds) / boxes.length, revealed: false, cover, base: 1 };
      // The picture is scaled to its panel from its first shot; the page moves it from there.
      const t = shotTransform(panelShot(frame, i), src.width, src.height, box.w, box.h);
      img.setPosition(box.x + t.x, box.y + t.y).setScale(t.scale);
      view.base = t.scale;
      return view;
    });
    // The narration: a yellow caption box in the corner of the first panel.
    root.add(this.makeNarration(boxes[0], frame.caption));
    return { root, frame, panels };
  }

  /** A page acted out live: the scene, an ink frame round it and the narration. */
  private buildLivePage(frame: BeatFrame, depth: number): Page {
    const stage = buildStage(this, frame.vignette!);
    const root = this.add.container(0, 0, [stage.root]).setDepth(depth);
    const ink = this.add.graphics();
    ink.lineStyle(GUTTER * 2, INK, 1).strokeRect(0, 0, VIEW.width, VIEW.height);
    ink.lineStyle(2, PAPER, 0.85).strokeRect(GUTTER + 4, GUTTER + 4, VIEW.width - 2 * (GUTTER + 4), VIEW.height - 2 * (GUTTER + 4));
    root.add([ink, this.makeNarration({ x: GUTTER + 8, y: GUTTER + 8, w: VIEW.width - 4 * GUTTER, h: 200 }, frame.caption)]);
    stage.update(0);
    return { root, frame, panels: [], stage, said: false };
  }

  /** A comic narration box: yellow, inked, with a hard shadow, in the top left of a panel. */
  private makeNarration(box: Panel, caption: string): Phaser.GameObjects.Container {
    const t = text(this, 0, 0, caption, { size: 28, bold: true, color: 0x16120f, wrap: Math.min(box.w - 80, 760) }).setOrigin(0);
    const w = Math.ceil(t.width + 28), h = Math.ceil(t.height + 20);
    t.setPosition(14, 10);
    const g = this.add.graphics();
    g.fillStyle(INK, 1).fillRect(5, 5, w, h);
    g.fillStyle(0xffd24a, 1).fillRect(0, 0, w, h);
    g.lineStyle(3, INK, 1).strokeRect(0, 0, w, h);
    return this.add.container(box.x + 18, box.y + 18, [g, t]).setDepth(5);
  }

  /** Reveals each panel when its time comes, then moves its picture: a pan over one panel, a slow push in over several. */
  private animate(page: Page, t: number): void {
    const { frame } = page;
    if (page.stage) {
      page.stage.update(t);
      if (!page.said && frame.word && t >= page.stage.wordAt) {
        page.said = true;
        // Under the title on the last page, so they do not collide.
        this.burst(page, frame.word, VIEW.width * 0.7, VIEW.height * (frame.title ? 0.52 : 0.3));
        this.cameras.main.shake(140, 0.003);
      }
      return;
    }
    page.panels.forEach((p, i) => {
      if (!p.revealed && t >= p.start) this.reveal(page, p, i);
      if (!p.revealed) return;
      const span = Math.max(0.01, frame.seconds - p.start);
      const k = Math.min(1, (t - p.start) / span);
      if (frame.panels === 1) {
        const e = Phaser.Math.Easing.Sine.InOut(Math.min(1, t / frame.seconds));
        const lerp = (a: number, b: number): number => a + (b - a) * e;
        const shot = { x: lerp(frame.from.x, frame.to.x), y: lerp(frame.from.y, frame.to.y), zoom: lerp(frame.from.zoom, frame.to.zoom) };
        const src = p.img.texture.getSourceImage() as { width: number; height: number };
        const tr = shotTransform(shot, src.width, src.height, p.box.w, p.box.h);
        p.img.setPosition(p.box.x + tr.x, p.box.y + tr.y).setScale(tr.scale);
      } else {
        p.img.setScale(p.base * (1 + 0.03 * k));
      }
    });
  }

  /** A panel slams in: a white flash, the picture settles from a little larger, a sound word bursts out. */
  private reveal(page: Page, p: PanelView, i: number): void {
    p.revealed = true;
    this.tweens.add({ targets: p.cover, alpha: { from: 0.9, to: 0 }, duration: 220 });
    this.tweens.add({ targets: p.img, scale: { from: p.base * 1.12, to: p.base }, duration: 280, ease: 'Cubic.Out' });
    this.cameras.main.shake(120, 0.002);
    const word = i === 0 ? page.frame.word : undefined;
    if (!word) return;
    this.burst(page, word, p.box.x + p.box.w * 0.5, p.box.y + p.box.h * 0.3);
  }

  /** A sound word bursting into the page. */
  private burst(page: Page, word: string, x: number, y: number): void {
    const t = text(this, x, y, word, { size: 84, font: STENCIL, color: C.title, shadow: 8 }).setOrigin(0.5).setRotation(-0.12).setScale(0.3).setDepth(10);
    page.root.add(t);
    this.tweens.add({ targets: t, scale: 1.1, duration: 200, ease: 'Back.Out', onComplete: () => this.tweens.add({ targets: t, scale: 1, duration: 120 }) });
  }

  private showTitle(word: string): void {
    this.title = text(this, VIEW.centerX, VIEW.height * 0.3, word, { size: 120, font: STENCIL, color: C.title, shadow: 8 })
      .setOrigin(0.5).setDepth(70).setAlpha(0).setScale(1.25);
    this.tweens.add({ targets: this.title, alpha: 1, scale: 1, duration: 900, ease: 'Cubic.Out' });
    this.cameras.main.shake(260, 0.004);
  }

  /** First tap shows SKIP; a second one skips. */
  private tap(): void {
    void audio.unlock();
    if (this.done) return;
    if (this.skip) {
      this.finish(true);
      return;
    }
    const x = VIEW.width - 60, y = 46;
    const pad = this.add.rectangle(0, 0, 96, 48, 0x000000, 0.55).setStrokeStyle(2, C.lineStrong);
    const label = text(this, -10, 0, 'SKIP', { size: 18, bold: true, spacing: 2 }).setOrigin(0.5);
    const arrow = icon(this, 'play', 30, 0, 18, C.text);
    this.skip = this.add.container(x, y, [pad, label, arrow]).setDepth(80).setAlpha(0);
    this.tweens.add({ targets: this.skip, alpha: 1, duration: 200 });
  }

  private finish(skipped: boolean): void {
    if (this.done) return;
    this.done = true;
    if (skipped) telemetry.track('intro_skip', { beat: this.beat, at: Math.round(this.elapsed * 10) / 10 });
    else telemetry.track('intro_end', { beat: this.beat, seconds: beatSeconds(this.beat) });
    profile.update((p) => {
      if (this.beat === 'intro') p.introSeen = true;
      if (!p.beats.includes(this.beat)) p.beats.push(this.beat);
    });
    this.cameras.main.fadeOut(skipped ? 250 : 600, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(this.then.scene, this.then.data));
  }
}
