import Phaser from 'phaser';
import m1aViewUrl from '../assets/m1a-view.webp';
import m4ViewUrl from '../assets/m4-view.webp';
import m249ViewUrl from '../assets/m249-view.webp';
import m32ViewUrl from '../assets/m32-view.webp';
import shotgunViewUrl from '../assets/shotgun-view.webp';
import m82ViewUrl from '../assets/m82-view.webp';
import teslaViewUrl from '../assets/tesla-view.webp';
import menuBgUrl from '../assets/main-menu.webp';
import mapValleyUrl from '../assets/map-valley.webp';
import menuButtonsUrl from '../assets/menu-buttons.webp';
import zombieSheetUrl from '../assets/zombie-parts.webp';
import { audio } from '../audio/AudioManager';
import { buildEnvironmentTextures } from '../rendering/EnvironmentArt';
import { buildFxTextures } from '../rendering/FxArt';
import { buildAct3Textures } from '../rendering/Act3Art';
import { buildAct4Textures } from '../rendering/Act4Art';
import { portal } from '../portal/Portal';
import { telemetry } from '../portal/telemetry';
import { CRAZY } from '../portal/flags';
import { completionPercent } from '../systems/Campaign';
import { loadGameFonts } from '../ui/fonts';
import { buildLocationTextures } from '../rendering/LocationArt';
import { buildWeaponTextures } from '../rendering/WeaponArt';
import { ZOMBIE_ATLAS, buildZombieAtlas } from '../rendering/ZombieArt';
import { FIGURES } from '../rendering/figures';
import { CREATURES, atlasKey } from '../puppet/index';
import { profile } from '../systems/Profile';
import { VIEW } from './config';
import { type LateImage, deferImages, lateReady, startLate } from './lateAssets';
import { isTestMode } from './testMode';
import { MAP_VALLEY_ART, MENU_BG_TEXTURE, MENU_BUTTON_FRAMES, MENU_BUTTONS_TEXTURE } from './textureKeys';
import { buildValleyMap } from '../rendering/ValleyMap';
import { CAT_ART, CAT_PICTURES } from '../data/catArt';
import { makeCatPlaceholders } from '../rendering/CatPlaceholders';
import { buildCatAnimSheets } from '../rendering/catAnim';
import { startRoute } from './startRoute';
import { sheetRequested } from './sheetKeys';

/** The creature part atlases, by file path. */
const puppetAtlases = import.meta.glob('../assets/puppets/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** The longest the loading screen waits for the CrazyGames SDK. */
const SDK_WAIT_MS = 5000;

/** Paints every procedural texture and synthesizes the sound bank. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  /** A bar that fills as the pictures arrive, so a slow connection never sees a still screen. */
  private showProgress(): void {
    const w = 360, x = VIEW.centerX - w / 2, y = VIEW.height / 2 + 28;
    const frame = this.add.rectangle(x, y, w, 10, 0x1c1d19).setOrigin(0, 0.5).setStrokeStyle(2, 0x55554a);
    const fill = this.add.rectangle(x + 2, y, 0, 6, 0xd3a948).setOrigin(0, 0.5);
    this.load.on('progress', (done: number) => { fill.width = (w - 4) * done; });
    this.load.once('complete', () => {
      frame.destroy();
      fill.destroy();
    });
  }

  /** Some pictures are put off until play has begun (see lateAssets.ts). */
  private deferred = false;

  preload(): void {
    portal.loadingStart();
    telemetry.track('loading_start', { ms: Math.round(performance.now()) });
    this.showProgress();
    // In the CrazyGames build a first-time player needs only the first fight's pictures to start;
    // the rest come once it has begun. Everywhere else everything loads here, as ever.
    const defer = CRAZY && !isTestMode();
    const late: LateImage[] = [];
    const picture = (key: string, url: string, needed: boolean): void => {
      if (needed || !defer) this.load.image(key, url);
      else late.push({ key, url });
    };
    // Supplied bitmaps; everything else is generated below.
    picture('view_service_photo', m1aViewUrl, true);
    picture('view_m4_photo', m4ViewUrl, false);
    picture('view_m249_photo', m249ViewUrl, false);
    picture('view_m32_photo', m32ViewUrl, false);
    picture('view_shotgun_photo', shotgunViewUrl, false);
    picture('view_m82_photo', m82ViewUrl, false);
    picture('view_tesla_photo', teslaViewUrl, false);
    picture(MENU_BG_TEXTURE, menuBgUrl, true);
    picture(MAP_VALLEY_ART, mapValleyUrl, false);
    picture(MENU_BUTTONS_TEXTURE, menuButtonsUrl, false);
    this.load.image(FIGURES.shambler.texture, zombieSheetUrl);
    // The first mission brings the hound and the brood; the rest wait.
    for (const look of Object.keys(CREATURES)) picture(atlasKey(look), puppetAtlases[`../assets/puppets/${look}.webp`], look === 'hound' || look === 'brood');
    // The cat story's pictures that have been supplied; the rest get placeholders in create().
    for (const a of CAT_ART) if (CAT_PICTURES[a.key]) picture(a.key, CAT_PICTURES[a.key], a.eager);
    this.deferred = late.length > 0;
    deferImages(late, () => this.finishLate(), this.textures);
  }

  /** What needs the late pictures: the title screen's buttons and the map's painting. */
  private finishLate(): void {
    this.defineButtons();
    buildValleyMap(this);
  }

  /** Crops the supplied button sheet into five frames. The labels are baked into the art. */
  private defineButtons(): void {
    if (!this.textures.exists(MENU_BUTTONS_TEXTURE)) return;
    const buttons = this.textures.get(MENU_BUTTONS_TEXTURE);
    buttons.add(MENU_BUTTON_FRAMES.continue, 0, 266, 50, 1002, 168);
    buttons.add(MENU_BUTTON_FRAMES.newGame, 0, 266, 269, 1002, 157);
    buttons.add(MENU_BUTTON_FRAMES.armory, 0, 266, 458, 1002, 136);
    buttons.add(MENU_BUTTON_FRAMES.settings, 0, 263, 630, 1005, 130);
    buttons.add(MENU_BUTTON_FRAMES.store, 0, 263, 790, 1005, 128);
  }

  create(): void {
    const t = this.add.text(VIEW.centerX, VIEW.height / 2, 'ESTABLISHING PERIMETER…', {
      fontFamily: '"Saira", sans-serif', fontSize: '18px', color: '#9a9a86',
    }).setOrigin(0.5);
    // let the loading text render before the heavy synchronous work
    // The fonts are loaded before any text or canvas label is drawn, so none falls back.
    void Promise.all([loadGameFonts(), portal.settled(SDK_WAIT_MS)]).then(async () => {
      // A player with progress goes to the title or the map, which need the late pictures: wait for them.
      const returning = Object.values(profile.get().missions).some((r) => r.plays > 0);
      if (returning) await lateReady();
      this.time.delayedCall(40, () => {
      const t0 = performance.now();
      buildEnvironmentTextures(this);
      buildValleyMap(this);
      buildLocationTextures(this);
      buildAct3Textures(this);
      buildAct4Textures(this);
      buildWeaponTextures(this);
      buildFxTextures(this);
      makeCatPlaceholders(this.textures);
      buildCatAnimSheets(this.textures);
      const z = buildZombieAtlas();
      const tex = this.textures.addCanvas(ZOMBIE_ATLAS, z.canvas)!;
      for (const f of z.frames) tex.add(f.name, 0, f.x, f.y, f.w, f.h);
      for (const fig of Object.values(FIGURES)) {
        const figTex = this.textures.get(fig.texture);
        for (const f of Object.values(fig.parts)) figTex.add(f.name, 0, f.x, f.y, f.w, f.h);
      }

      // artButton() draws the button sheet's slices without any text overlay.
      this.defineButtons();

      // Build the audio graph and decode the supplied recordings while the
      // loading screen is up; playback still waits for the first gesture.
      audio.preload();
      console.info(`[fogline] assets generated in ${Math.round(performance.now() - t0)} ms`);
      audio.setVolumes(profile.get().volumes);
      t.destroy();
      portal.reportCompleted(completionPercent(profile.get()));
      portal.loadingStop();
      telemetry.track('loading_stop', { ms: Math.round(performance.now()) });
      // On CrazyGames a new player lands straight in the first fight (after the opening, once).
      // ?sheet=1 opens the style sheet of every drawn picture, for review.
      if (sheetRequested(location.search)) {
        this.scene.start('Sheet');
        return;
      }
      const route = startRoute(profile.get(), CRAZY);
      this.scene.start(route.scene, route.data);
      // The late pictures come once play has begun, so they are not part of getting there.
      if (this.deferred) window.setTimeout(() => { void startLate(); }, 4000);
    });
    });
  }
}
