import Phaser from 'phaser';
import type { IntroData } from '../data/storyBeats';
import { audio } from '../audio/AudioManager';
import { profile } from '../systems/Profile';
import { slider, toggleFullscreen, touchSliders } from '../ui/widgets';
import { C, STENCIL, box, pushButton, text } from '../ui/kit';
import { icon } from '../ui/icons';
import { backdrop } from '../rendering/Margins';
import { VIEW } from './config';
import { isTouchDevice } from './touchControls';
import { CRAZY } from '../portal/flags';

/** Menu-only settings: volume, aim sensitivity on a phone and, outside CrazyGames, full screen. */
export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }

  create(): void {
    this.scene.pause('Menu');
    this.input.setDefaultCursor('default');
    backdrop(this, 0x000000, 0.7).setInteractive();

    // CrazyGames supplies full screen itself, so its build has one button fewer.
    const touch = isTouchDevice();
    // A phone has two sensitivity sliders under the volumes.
    const extra = touch ? 104 : 0;
    const w = 460, h = (CRAZY ? 404 : 464) + extra;
    const x0 = (VIEW.width - w) / 2;
    const y0 = (VIEW.height - h) / 2;
    box(this, x0, y0, w, h, C.night, C.lineStrong);
    icon(this, 'gear', VIEW.centerX - 108, y0 + 42, 36, C.text);
    text(this, VIEW.centerX + 22, y0 + 42, 'SETTINGS', { size: 40, font: STENCIL, color: C.title }).setOrigin(0.5);

    const save = profile.get();
    const set = (key: 'master' | 'sfx' | 'music', value: number): void => {
      audio.setVolumes({ [key]: value });
      profile.update((d) => { d.volumes[key] = value; });
    };
    const sx = x0 + 60;
    slider(this, sx, y0 + 110, 280, 'MASTER', save.volumes.master, (v) => set('master', v), 5);
    slider(this, sx, y0 + 162, 280, 'EFFECTS', save.volumes.sfx, (v) => set('sfx', v), 5);
    slider(this, sx, y0 + 214, 280, 'MUSIC', save.volumes.music, (v) => set('music', v), 5);

    if (touch) touchSliders(this, sx, y0 + 266, 280, 52, 5);
    if (!CRAZY) {
      pushButton(this, VIEW.centerX, y0 + 278 + extra, { w: 340, h: 50, size: 24, icon: 'plus', label: 'FULLSCREEN', key: touch ? undefined : 'F', onClick: () => toggleFullscreen(this) });
      this.input.keyboard!.on('keydown-F', () => toggleFullscreen(this));
    }
    // The opening can be watched again from here.
    pushButton(this, VIEW.centerX, y0 + (CRAZY ? 282 : 342) + extra, { w: 340, h: 50, size: 24, icon: 'play', label: 'WATCH INTRO', onClick: () => this.watchIntro() });
    pushButton(this, VIEW.centerX, y0 + (CRAZY ? 346 : 406) + extra, { w: 340, h: 50, size: 24, icon: 'back', label: 'BACK', key: touch || CRAZY ? undefined : 'ESC', onClick: () => this.close() });

    this.input.keyboard!.on('keydown-ESC', () => this.close());
  }

  private watchIntro(): void {
    this.scene.stop('Menu');
    this.scene.start('Intro', { beat: 'intro', then: { scene: 'Menu' } } satisfies IntroData);
  }

  private close(): void {
    this.scene.stop();
    this.scene.resume('Menu');
  }
}
