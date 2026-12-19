import Phaser from 'phaser';
import { px, py, view } from '../ui/dpr';
import { GAME_CONFIG } from '../config/GameConfig';
import { PALETTE, outlinedStyle } from '../config/Theme';
import { EVT, state, subscribe } from '../core/GameState';
import { buzz, settings } from '../core/settings';
import { intRange, range } from '../core/Random';
import type { Rock } from '../core/types';
import { ART_RES, ensureRockTextures, releaseRockTextures, rockKeys } from '../art/RockArt';
import { Terrain } from './Terrain';
import { ensureObstacleTexture, obstacleDisplaySize } from '../art/ObstacleTextures';
import { OBSTACLE_JUNK, type Obstacle, type Pocket } from '../systems/Underground';
import { RARITIES } from '../data/rarities';
import { paintHome, paintMine } from '../art/SurfaceArt';
import {
  CLOUDS, RIDGE_FAR, RIDGE_MID, RIDGE_NEAR, RIDGE_W, SKY, SUN_DISC, SUN_RAYS, createScenicTextures,
} from '../art/ScenicArt';
import { HOLE_RADIUS, HOLE_VARIANTS, SHOVEL } from '../art/TextureFactory';
import { makeCanvasTexture } from '../art/paint';
import { sfx } from '../audio/Sfx';
import { generateRock } from '../systems/RockGenerator';
import type { DigBoost, DigResult } from '../systems/ExcavationSystem';
import { REGEN_FRACTION } from '../systems/ExcavationSystem';
import { PLAIN_SWING, type SwingRoll } from '../systems/TraitSystem';
import { TRAIT_EFFECTS } from '../data/traits';
import type { Profile } from '../data/digShapes';
import { ensureFindTexture } from '../art/FindArt';
import { uiIcon } from '../art/UiIcons';
import { depositTint } from '../data/deposits';
import { CATEGORY_STYLE, FIND_BY_ID, type FindDef } from '../data/finds';
import { computeLayout, type Layout } from '../ui/layout';

const WORLD = GAME_CONFIG.world;
const W = WORLD.width;
const SURFACE = WORLD.surfaceY;
const TOTAL_H = state.dig.totalHeight;
const SKY_HEIGHT = 900;
const SHOVEL_SCALE = 1.05 / ART_RES;
const HOME_W = 520;
const HOME_H = 300;

/** Mouse wheel: screen pixels scrolled per wheel pixel. */
const WHEEL_GAIN = 1.5;
/** Arrow keys: screen pixels scrolled per second. */
const KEY_SCROLL_SPEED = 760;
/** A touch that drags further than this (screen px) scrolls the view instead of digging. */
const TOUCH_PAN_THRESHOLD = 10;
/** A touch shorter than this that did not drag is a tap: it marks the digging spot (it does not dig). */
const TAP_MAX_MS = 280;
/**
 * Touch digging: the first tap marks the spot. A press on the mark digs once at once; held past HOLD_REPEAT_MS it keeps
 * digging by itself. A press anywhere else, held past HOLD_FAR_MS, also digs the mark (the finger never hides the hole).
 */
const HOLD_REPEAT_MS = 240;
const HOLD_FAR_MS = 320;
/** A press this close to the mark (field units, sideways) counts as a press on it. */
const MARK_NEAR = 90;
/** Mouse aim: a click just beside diggable ground still digs it, but never a hole further away. */
const MOUSE_AIM = 36;
/** Scrolling keeps gliding after the finger lifts, faster than this (px per ms), fading out. */
const FLING_MIN = 0.06;
const FLING_MAX = 2.4;
const FLING_DECAY_MS = 340;
/** Ground must be this far (field units) below the top of the view to count as diggable: leaves room for the shovel. */
const FLOOR_TOP_PAD = 70;
/** Mouse shovel: how quickly it catches up with the cursor (ms time constant; lower = tighter). */
const SHOVEL_FOLLOW_MS = 35;
/** Mouse shovel: tip rests at least this far above the ground and at most this far above it (field units). */
const SHOVEL_HOVER_MIN = 14;
const SHOVEL_HOVER_MAX = 130;
const SHOVEL_REST_ANGLE = 18;
/** A find texture is 160px; this display size is about 70 field units across. */
const FIND_SIZE = 70;
/** Junk is a little smaller on screen. */
const JUNK_SIZE = 56;
/** Find textures are painted at this many pixels (see ensureFindTexture). */
const FIND_TEXTURE = 160;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Picks, axes and power tools hit buried obstacles twice as hard as a shovel. */
const BREAKER_TOOLS = new Set(['tool-hand-axe', 'tool-pickaxe', 'tool-jackhammer', 'tool-drill']);

/** Linear blend of two 0xRRGGBB colours. */
function mixColor(a: number, b: number, t: number): number {
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return (r << 16) | (g << 8) | bl;
}

/** Sky tint over the working day: warm dawn, clear midday, golden late afternoon. */
const SKY_STOPS: ReadonlyArray<readonly [number, number]> = [
  [0, 0xffddc2],
  [0.2, 0xffffff],
  [0.7, 0xffffff],
  [1, 0xffb98a],
];

function skyTint(p: number): number {
  for (let i = 1; i < SKY_STOPS.length; i++) {
    if (p <= SKY_STOPS[i][0]) {
      const [p0, c0] = SKY_STOPS[i - 1];
      const [p1, c1] = SKY_STOPS[i];
      return mixColor(c0, c1, (p - p0) / (p1 - p0));
    }
  }
  return SKY_STOPS[SKY_STOPS.length - 1][1];
}

/** A pocket in the shaft wall holding a rock - or, now and then, a find. */
interface EmbeddedRock {
  rock: Rock | null;
  find: FindDef | null;
  /** The bobbing "?" over a find that is still a mystery. */
  mark: Phaser.GameObjects.Text | null;
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  glint: Phaser.Time.TimerEvent | null;
}

/**
 * The excavation site: a side-view cross-section dug from the top down.
 * All terrain lives in one RenderTexture we erase craters out of; a darker copy
 * of the same strata behind it becomes the wall of the shaft. The logical depth
 * of every column lives in state.dig (a heightmap), never in game objects.
 * Field coordinates: x across the pit, y downward with the grass line at SURFACE.
 */
export class DigScene extends Phaser.Scene {
  private L!: Layout;
  private sky!: Phaser.GameObjects.Image;
  private sun!: Phaser.GameObjects.Image;
  private sunRays!: Phaser.GameObjects.Image;
  private ridgeFar!: Phaser.GameObjects.Image;
  private ridgeMid!: Phaser.GameObjects.Image;
  private ridgeNear!: Phaser.GameObjects.Image;
  private clouds: Phaser.GameObjects.Image[] = [];
  private wrap!: Phaser.GameObjects.Container;
  private root!: Phaser.GameObjects.Container;
  private rockLayer!: Phaser.GameObjects.Container;
  private popLayer!: Phaser.GameObjects.Container;
  private terrain: Terrain | null = null;
  private stamp!: Phaser.GameObjects.Image;

  private rig!: Phaser.GameObjects.Container;
  private shovel!: Phaser.GameObjects.Image;
  private swingEndsAt = 0;
  private pips!: Phaser.GameObjects.Graphics;
  private hint: Phaser.GameObjects.Container | null = null;
  private tiredText!: Phaser.GameObjects.Image;
  private rings: Phaser.GameObjects.Image[] = [];
  private ringIndex = 0;
  private glints: Phaser.GameObjects.Image[] = [];
  private glintIndex = 0;

  /** One emitter per layer so each geology throws its own kind of debris. */
  private dirtFx: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private dustFx: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private pebbleFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkleFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private crystalFx!: Phaser.GameObjects.Particles.ParticleEmitter;

  private embedded: EmbeddedRock[] = [];
  private bedrockAnnounced = false;
  private restartTimer = 0;
  private aimMark!: Phaser.GameObjects.Image;
  private fieldScale = 1;
  private visL = 0;
  private visR: number = W;
  private scrollY = 0;
  private scrollMin = 0;
  private scrollMax = 0;
  /**
   * Field y the camera wants on the focus line. It only changes when the player
   * scrolls or digs below it - never because a tap landed somewhere else.
   */
  private focusY: number = SURFACE;
  private lastX: number = W / 2;
  private holdPointer: Phaser.Input.Pointer | null = null;
  private gesturePointer: Phaser.Input.Pointer | null = null;
  private panning = false;
  private touchDownAt = 0;
  private touchHolding = false;
  /** Touch: the marked digging spot (field x), null until the first tap. */
  private markX: number | null = null;
  private mark!: Phaser.GameObjects.Container;
  /** The current touch started on the mark (it already dug once). */
  private pressNear = false;
  /** Swings made by holding a finger (the tutorial moves on once the player has held). */
  private heldSwings = 0;
  private swingsStarted = 0;
  private panLastY = 0;
  private panHistory: Array<{ t: number; y: number }> = [];
  private flingV = 0;
  private keyUp: Phaser.Input.Keyboard.Key | null = null;
  private keyDown: Phaser.Input.Keyboard.Key | null = null;
  private nextDigAt = 0;
  private lastFullWarning = 0;
  private lastBottomWarning = 0;
  private lastMissWarning = 0;
  private lastTouch = false;
  private skyProgress = -1;
  private emberFx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private callouts: Phaser.GameObjects.Text[] = [];
  private calloutIndex = 0;
  private ghosts: Phaser.GameObjects.Image[] = [];
  private ghostIndex = 0;
  private shots: Phaser.GameObjects.Image[] = [];
  private shotIndex = 0;
  private rageShown = false;
  private nextRageEmber = 0;
  /** Rocks that popped out and have not yet been handed to the bag; each entry finishes one of them. */
  private pendingPops = new Set<() => void>();

  /** Weather: water and snow in the holes (drawn behind the soil, so the hole's own shape clips it), falling rain or snow. */
  private coverG!: Phaser.GameObjects.Graphics;
  private coverDrawAt = 0;
  private coverShown = false;
  private weatherFx: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private weatherShade!: Phaser.GameObjects.Rectangle;
  private weatherKind = '';

  /** Lighting: darkness over the deep ground with a light circle around the shovel; sparkly rocks glow through it. */
  private darkG!: Phaser.GameObjects.Graphics;
  private lightHole!: Phaser.GameObjects.Image;
  private glows = new Map<EmbeddedRock, Phaser.GameObjects.Image>();
  private darkness = 0;

  /** Buried obstacles on screen (by obstacle id), their health bar, and the scanner's pulse. */
  private obstacleSprites = new Map<number, Phaser.GameObjects.Image>();
  private obBar!: Phaser.GameObjects.Graphics;
  private scanAt = 0;
  private scanMarks = new Map<number, Phaser.GameObjects.Container>();

  /** "Back to the hole" chip, shown while the last dig site is out of view. */
  private chip!: Phaser.GameObjects.Container;
  private chipBg!: Phaser.GameObjects.Graphics;
  private chipText!: Phaser.GameObjects.Text;
  private chipDir = 0;
  private readonly chipRect = new Phaser.Geom.Rectangle();

  constructor() {
    super('Dig');
  }

  create(): void {
    this.embedded = [];
    this.bedrockAnnounced = false;
    this.clouds = [];
    this.rings = [];
    this.glints = [];
    this.dirtFx = [];
    this.dustFx = [];
    this.lastX = W / 2;
    this.focusY = SURFACE;
    this.chipDir = 0;
    this.callouts = [];
    this.ghosts = [];
    this.shots = [];
    this.rageShown = false;
    this.pendingPops = new Set();
    this.markX = null;
    this.pressNear = false;
    this.heldSwings = 0;
    this.obstacleSprites = new Map();
    this.scanMarks = new Map();
    this.glows = new Map();
    this.darkness = 0;
    this.scanAt = 0;
    this.cameras.main.setBackgroundColor(0x232433);

    this.buildField();
    this.buildObstacles();
    this.restoreHole();
    this.buildWeather();
    this.buildLight();
    this.buildEffects();
    this.buildShovel();
    this.buildMark();
    this.buildLayerLabels();
    this.buildReturnChip();
    this.onResize();
    this.snapCamera();
    this.applyTimeOfDay(state.day.clock.progress);
    this.buildHint();

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    this.input.on(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, this.onWheel, this);
    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-SPACE', this.digWithKeyboard, this);
      kb.on('keydown-PAGE_UP', () => this.scrollBy(-this.L.play.h * 0.8));
      kb.on('keydown-PAGE_DOWN', () => this.scrollBy(this.L.play.h * 0.8));
      this.keyUp = kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP);
      this.keyDown = kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN);
    }
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.on(Phaser.Scenes.Events.WAKE, this.onWake, this);
    this.events.on(Phaser.Scenes.Events.SLEEP, this.finishPops, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.finishPops();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
      this.events.off(Phaser.Scenes.Events.WAKE, this.onWake, this);
      this.events.off(Phaser.Scenes.Events.SLEEP, this.finishPops, this);
    });
    subscribe(this, EVT.inventoryChanged, () => this.tryReleaseStuckRocks());
    subscribe(this, EVT.capacityChanged, () => this.onResize());
    subscribe(this, EVT.toolChanged, () => this.applyToolLook());
    subscribe(this, EVT.relocated, () => this.onRelocated());
    subscribe(this, EVT.runReset, () => this.onRelocated()); // a restarted run: the ground starts over too
    subscribe(this, EVT.layerEntered, () => this.cameras.main.shake(260, 0.004));
    subscribe(this, EVT.dayStarted, () => this.onDayStarted());
    this.cameras.main.fadeIn(250, 30, 20, 12);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 100);
    this.sunRays.rotation += dt * 0.00005;
    for (const cloud of this.clouds) {
      cloud.x += cloud.getData('speed') * dt;
      if (cloud.x - cloud.displayWidth / 2 > W + 400) cloud.x = -400 - cloud.displayWidth / 2;
    }
    if (this.holdPointer) {
      // Pointer x/y are device pixels: px()/py() turn them into the CSS pixels every layout uses (DPR > 1 screens).
      if (!this.holdPointer.isDown) this.holdPointer = null;
      else if (this.inPlayArea(py(this.holdPointer))) this.tryDig(this.toFieldX(px(this.holdPointer)));
    }
    if (this.panning && !this.gesturePointer?.isDown) this.panning = false;
    // Touch: a held finger digs the mark by itself; a drag scrolls and keeps gliding after release.
    const gp = this.gesturePointer;
    if (gp && gp.wasTouch && gp.isDown && !this.panning && state.canWork) {
      if (!this.touchHolding && this.time.now - this.touchDownAt >= (this.pressNear ? HOLD_REPEAT_MS : HOLD_FAR_MS)) {
        this.touchHolding = true;
        // No mark yet: the held spot becomes the mark.
        if (this.markX === null && this.inPlayArea(py(gp))) this.placeMark(this.toFieldX(px(gp)), false);
      }
      if (this.touchHolding && this.markX !== null) {
        const before = this.swingsStarted;
        this.digAtMark();
        if (this.swingsStarted > before) this.heldSwings++;
      }
    }
    this.placeMarkSprite();
    if (this.flingV !== 0) {
      this.scrollBy(this.flingV * dt, true);
      this.flingV *= Math.exp(-dt / FLING_DECAY_MS);
      if (Math.abs(this.flingV) < 0.02) this.flingV = 0;
    }
    const keyDir = (this.keyDown?.isDown ? 1 : 0) - (this.keyUp?.isDown ? 1 : 0);
    if (keyDir !== 0) this.scrollBy((keyDir * KEY_SCROLL_SPEED * dt) / 1000);
    this.updateRage();
    this.followCursor(dt);
    this.followCamera(dt);
    this.updateScanner();
    this.updateWeather(dt);
    this.flushDirty();
    this.updateLight();
    this.updateReturnChip();
    const p = state.day.clock.progress;
    if (Math.abs(p - this.skyProgress) > 0.004) this.applyTimeOfDay(p);
  }

  // ---------- construction ----------

  private buildField(): void {
    createScenicTextures(this.textures);
    makeCanvasTexture(this.textures, 'home', HOME_W, HOME_H, (ctx, w, h) => paintHome(ctx, w, h));
    makeCanvasTexture(this.textures, 'mine', HOME_W, HOME_H, (ctx, w, h) => paintMine(ctx, w, h));

    this.sky = this.add.image(-1500, -SKY_HEIGHT, SKY).setOrigin(0, 0).setDisplaySize(W + 3000, SKY_HEIGHT + SURFACE + 2);
    this.sunRays = this.add.image(0, 0, SUN_RAYS).setAlpha(0.5).setScale(1.5);
    this.sun = this.add.image(0, 0, SUN_DISC).setScale(1.55);
    for (let i = 0; i < 4; i++) {
      const cloud = this.add.image(W * (0.06 + i * 0.28), SURFACE - 230 - (i % 2) * 70 - i * 12, CLOUDS[i % CLOUDS.length]);
      cloud.setAlpha(0.96).setScale(1.15 - i * 0.1);
      cloud.setData('speed', 0.005 + i * 0.0035);
      this.clouds.push(cloud);
    }
    // Three ridges, far to near, like cut-paper stage flats; the far ones drift slower as the view scrolls.
    const ridgeX = -(RIDGE_W - W) / 2;
    this.ridgeFar = this.add.image(ridgeX, SURFACE + 8, RIDGE_FAR).setOrigin(0, 1);
    this.ridgeMid = this.add.image(ridgeX, SURFACE + 12, RIDGE_MID).setOrigin(0, 1);
    this.ridgeNear = this.add.image(ridgeX, SURFACE + 18, RIDGE_NEAR).setOrigin(0, 1);
    const home = this.add.image(W / 2 - 215, SURFACE + 6, 'home').setOrigin(0.5, 1).setScale(0.8);
    const mine = this.add.image(W / 2 + 215, SURFACE + 6, 'mine').setOrigin(0.5, 1).setScale(0.8);

    // The ground, in tiles: the back wall of the shaft (the strata, darkened) and the soil that holes are erased from.
    // Phones paint it at a lower resolution (memory; the view is small there anyway).
    const under = this.add.container(0, 0);
    this.rockLayer = this.add.container(0, 0);
    const soil = this.add.container(0, 0);
    const res = this.sys.game.device.os.desktop ? 1 : 0.75;
    this.terrain?.destroy();
    this.terrain = new Terrain(this, W, TOTAL_H, SURFACE, state.dig.bands, res, under, soil);
    // Each deposit has its own colour wash.
    this.terrain.setTint(depositTint(state.progress.deposit));
    this.popLayer = this.add.container(0, 0);

    this.wrap = this.add.container(0, 0);
    this.root = this.add.container(-W / 2, 0);
    this.wrap.add(this.root);
    this.root.add([this.sky, this.sunRays, this.sun, ...this.clouds, this.ridgeFar, this.ridgeMid, this.ridgeNear, home, mine, under, this.rockLayer, soil, this.popLayer]);
    this.stamp = this.make.image({ key: 'hole0', add: false });
  }

  private buildEffects(): void {
    state.layers.forEach((layer) => {
      const f = layer.feel;
      this.dirtFx.push(
        this.add.particles(0, 0, 'chunk', {
          emitting: false,
          lifespan: { min: 450, max: 800 },
          speed: { min: 160, max: 420 },
          angle: { min: 205, max: 335 },
          gravityY: 1300,
          scale: { min: 0.55 * f.chunkScale, max: 1.35 * f.chunkScale },
          rotate: { min: 0, max: 360 },
          alpha: { start: 1, end: 0, ease: 'Expo.easeIn' },
          tint: [...f.chunkTints],
        }),
      );
      this.dustFx.push(
        this.add.particles(0, 0, 'soft', {
          emitting: false,
          lifespan: 600,
          speed: { min: 20, max: 90 },
          angle: { min: 190, max: 350 },
          scale: { start: 0.6, end: 2.2 },
          alpha: { start: 0.45, end: 0 },
          tint: f.dustTint,
        }),
      );
    });
    this.pebbleFx = this.add.particles(0, 0, 'pebble', {
      emitting: false,
      lifespan: 800,
      speed: { min: 260, max: 440 },
      angle: { min: 235, max: 305 },
      gravityY: 1400,
      rotate: { start: 0, end: 540 },
      scale: { min: 0.7, max: 1.2 },
      alpha: { start: 1, end: 0, ease: 'Expo.easeIn' },
    });
    this.sparkleFx = this.add.particles(0, 0, 'star', {
      emitting: false,
      lifespan: 650,
      speed: { min: 80, max: 260 },
      scale: { start: 0.7, end: 0 },
      rotate: { min: 0, max: 180 },
      tint: [0xffffff, 0xfff1a0],
      blendMode: Phaser.BlendModes.ADD,
    });
    this.crystalFx = this.add.particles(0, 0, 'star', {
      emitting: false,
      lifespan: 520,
      speed: { min: 60, max: 240 },
      angle: { min: 200, max: 340 },
      gravityY: 500,
      scale: { start: 0.5, end: 0 },
      rotate: { min: 0, max: 180 },
      tint: [0x6fe6ff, 0xb59bff, 0xffffff],
      blendMode: Phaser.BlendModes.ADD,
    });
    for (let i = 0; i < 3; i++) this.rings.push(this.add.image(0, 0, 'ring').setVisible(false).setTint(0xfff0d0));
    for (let i = 0; i < 4; i++) this.glints.push(this.add.image(0, 0, 'star').setVisible(false).setBlendMode(Phaser.BlendModes.ADD));
    this.pips = this.add.graphics().setAlpha(0);
    this.tiredText = this.add.image(0, 0, uiIcon('zzz')).setDisplaySize(64, 64).setVisible(false);
    this.emberFx = this.add.particles(0, 0, 'soft', {
      emitting: false,
      lifespan: 520,
      speed: { min: 40, max: 200 },
      angle: { min: 235, max: 305 },
      gravityY: -120,
      scale: { start: 0.55, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [0xff5a2a, 0xff9a3a, 0xffd36a],
      blendMode: Phaser.BlendModes.ADD,
    });
    for (let i = 0; i < 3; i++) this.callouts.push(this.add.text(0, 0, '', outlinedStyle(46, '#ffffff')).setOrigin(0.5).setVisible(false));
    for (let i = 0; i < 8; i++) this.shots.push(this.add.image(0, 0, 'pebble').setVisible(false).setTint(0xffe9a8));
    this.popLayer.add([
      ...this.rings, ...this.dustFx, ...this.dirtFx, this.pebbleFx, this.sparkleFx, this.crystalFx, this.emberFx, ...this.glints, this.pips,
      ...this.shots, ...this.callouts,
    ]);
  }

  private buildShovel(): void {
    const tool = state.tool;
    this.shovel = this.add.image(0, 0, tool.textureKey).setOrigin(0.5, SHOVEL.tipY / SHOVEL.height).setScale(SHOVEL_SCALE);
    this.rig = this.add.container(W / 2 + 60, SURFACE - 70, [this.shovel]).setAngle(14);
    // A soft shadow on the ground where the next swing will land.
    this.aimMark = this.add.image(0, 0, 'soft').setTint(0x1a0f08).setScale(0.95, 0.24).setAlpha(0);
    for (let i = 0; i < 3; i++) {
      this.ghosts.push(
        this.add.image(0, 0, tool.textureKey).setOrigin(0.5, SHOVEL.tipY / SHOVEL.height).setScale(SHOVEL_SCALE).setVisible(false).setBlendMode(Phaser.BlendModes.ADD),
      );
    }
    this.popLayer.add([this.aimMark, ...this.ghosts, this.rig, this.tiredText]);
    this.applyToolLook();
    // Gentle idle sway on the inner image so swings (on the rig) never fight it.
    this.tweens.add({ targets: this.shovel, angle: { from: -2.5, to: 2.5 }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** A fresh deposit: fade out, rebuild the ground from scratch, fade back in. */
  private onRelocated(): void {
    const cam = this.cameras.main;
    // `force` matters: a fade already running (the fade-in after waking from the workshop) would otherwise swallow
    // this one, the restart would never happen and the old terrain, with its holes, would stay.
    cam.fade(380, 20, 12, 8, true);
    // A plain timer, not the fade's completion event: a scene that slept in the workshop, or one whose fade was
    // interrupted, never fires it, and then the old terrain (and the hole in it) would stay.
    if (this.restartTimer) window.clearTimeout(this.restartTimer);
    this.restartTimer = window.setTimeout(() => {
      this.restartTimer = 0;
      this.scene.restart();
    }, 420);
  }

  /** Called at the start of each in-game day: holes slowly refill (wind, storms, earth movement). */
  private onDayStarted(): void {
    if (state.inDream) return;

    const dig = state.dig;
    // Check if any column was actually dug (deepest point deeper than surface + 2)
    if (dig.deepestUnits <= 2) return;

    // Build keep ranges: only rocks waiting in their pockets (the whole hole, active shaft included, gets the settling dirt)
    const keep: Array<{ x: number; half: number }> = [];

    for (const b of this.embedded) {
      keep.push({ x: b.x, half: b.r + 24 });
    }

    // Regenerate
    const changed = dig.regenerate(REGEN_FRACTION, keep);
    if (changed.length === 0) return;

    // Repaint: below each hole's new level line the ground is whole again, across the whole width of the hole (the
    // painted hole can reach a little past the floor at its edges). Rocks waiting in their pockets keep their pocket.
    const cw = WORLD.columnWidth;
    const keptAt = (x: number): boolean => keep.some((k) => Math.abs(x - k.x) <= k.half);
    for (const run of dig.lastSettle) {
      const y = run.level;
      const h = run.bottom + 60 - run.level;
      if (h <= 0) continue;
      let c = run.a - 2;
      while (c <= run.b + 2) {
        if (keptAt(c * cw)) {
          c++;
          continue;
        }
        const start = c;
        while (c <= run.b + 2 && !keptAt(c * cw)) c++;
        this.terrain?.restoreStrip(Math.max(0, (start - 0.5) * cw), y, (c - start) * cw, h);
      }
    }
    // Whatever is still open above the level line stays open; nothing floats.
    this.clearAboveFloor(0, dig.columns - 1);

    // Embedded rocks on the floor must stay visible: their columns were kept,
    // so they were not refilled. The floor around them rose, but the rock's
    // sprite y position is already at the old floor level, so it now sits
    // correctly on the new floor. No extra work needed.
  }

  /** A saved hole (after a reload): erase it from the fresh ground and start the view at its deepest point. */
  private restoreHole(): void {
    const dig = state.dig;
    if (!dig.anyDug || !this.terrain) return;
    this.clearAboveFloor(0, dig.columns - 1);
    this.lastX = dig.deepestX;
    this.focusY = dig.floorAt(this.lastX);
  }

  /**
   * Everything above the floor of a dug column is air: erase any soil left there (bits between two craters, slivers
   * that crumbled), so the picture always matches the ground the shovel feels. Columns c0..c1.
   */
  private clearAboveFloor(c0: number, c1: number): void {
    if (!this.terrain) return;
    const floors = state.dig.floorData;
    const cw = WORLD.columnWidth;
    const a0 = Math.max(0, c0);
    const a1 = Math.min(floors.length - 1, c1);
    const g = this.make.graphics({}, false);
    g.fillStyle(0xffffff, 1);
    let deepest: number = SURFACE;
    let any = false;
    let i = a0;
    while (i <= a1) {
      if (floors[i] <= SURFACE + 2) {
        i++;
        continue;
      }
      const a = i;
      while (i <= a1 && floors[i] > SURFACE + 2) i++;
      const b = i - 1;
      const pts: Phaser.Math.Vector2[] = [new Phaser.Math.Vector2((a - 0.5) * cw, SURFACE - 40)];
      for (let c = a; c <= b; c++) {
        pts.push(new Phaser.Math.Vector2(c * cw, floors[c]));
        deepest = Math.max(deepest, floors[c]);
      }
      pts.push(new Phaser.Math.Vector2((b + 0.5) * cw, SURFACE - 40));
      g.fillPoints(pts, true);
      any = true;
    }
    if (any) this.terrain.eraseShape(g, SURFACE - 40, deepest + 2);
    g.destroy();
  }

  /** Columns whose soil must be cleaned up above the floor at the end of this frame. */
  private dirtyFrom = Infinity;
  private dirtyTo = -Infinity;

  private markDirty(x0: number, x1: number): void {
    const cw = WORLD.columnWidth;
    this.dirtyFrom = Math.min(this.dirtyFrom, Math.floor(x0 / cw) - 6);
    this.dirtyTo = Math.max(this.dirtyTo, Math.ceil(x1 / cw) + 6);
  }

  private flushDirty(): void {
    if (this.dirtyFrom > this.dirtyTo) return;
    this.clearAboveFloor(this.dirtyFrom, this.dirtyTo);
    this.dirtyFrom = Infinity;
    this.dirtyTo = -Infinity;
  }

  /** The equipped tool's own in-world sprite. Called at start and whenever the tool changes. */
  private applyToolLook(): void {
    this.shovel.setTexture(state.tool.textureKey);
    if (this.rageShown) this.shovel.setTint(0xff6a4a);
    else this.shovel.clearTint();
  }

  /** Small depth labels where each new layer begins, written into the dirt. */
  private buildLayerLabels(): void {
    for (const band of state.dig.bands) {
      if (band.index === 0) continue;
      const meters = (band.top - SURFACE) / WORLD.unitsPerMeter;
      const label = this.add
        .text(W / 2, band.top + 30, `${Math.round(meters)} m`, outlinedStyle(22, '#fff3dc'))
        .setOrigin(0.5)
        .setAlpha(0.8);
      this.popLayer.add(label);
    }
  }

  private buildHint(): void {
    const arrow = this.add.graphics();
    arrow.fillStyle(0x3b2616).fillTriangle(-17, 4, 17, 4, 0, 30);
    arrow.fillStyle(0xffffff).fillTriangle(-12, 6, 12, 6, 0, 24);
    this.hint = this.add.container(W / 2, SURFACE - 38, [arrow]);
    this.popLayer.add(this.hint);
    this.tweens.add({ targets: this.hint, y: this.hint.y - 12, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ---------- layout & camera ----------

  private onResize(): void {
    const { width: w, height: h } = view(this);
    const L = (this.L = computeLayout(w, h, state.inventory.capacity));
    // Never show empty space beside the pit; never shrink the pit below a readable width.
    const lower = L.play.w / W;
    const upper = Math.min(L.play.w / WORLD.minVisibleWidth, WORLD.maxScale);
    const s = Math.max(lower, Math.min(upper, L.play.h / WORLD.viewHeight));
    this.fieldScale = s;
    this.wrap.setPosition(w / 2, 0).setScale(s);
    this.visL = Math.max(20, W / 2 - w / 2 / s + 20);
    this.visR = Math.min(W - 20, W / 2 + w / 2 / s - 20);

    const startSurfaceScreenY = L.play.y + L.play.h * WORLD.startSurfaceFraction;
    this.scrollMin = SURFACE - startSurfaceScreenY / s;
    this.scrollMax = Math.max(this.scrollMin, TOTAL_H - h / s);
    // Keep looking at the same spot of the ground when the window changes shape.
    this.setFocus(this.focusY, true);
    this.placeReturnChip();
    this.weatherShade?.setSize(w, h);
    if (this.weatherKind === 'rain' || this.weatherKind === 'snow') this.applyWeatherLook(this.weatherKind);
  }

  /** Screen y of the line the camera tries to keep the digging point on. */
  private focusScreenY(): number {
    return this.L.play.y + this.L.play.h * WORLD.cameraFocus;
  }

  private scrollFor(focusY: number): number {
    return clamp(focusY - this.focusScreenY() / this.fieldScale, this.scrollMin, this.scrollMax);
  }

  /** Point the camera at a field y. Eased unless instant. Always stays inside the world. */
  private setFocus(focusY: number, instant = false): void {
    const offset = this.focusScreenY() / this.fieldScale;
    this.focusY = clamp(focusY, this.scrollMin + offset, this.scrollMax + offset);
    if (instant) {
      this.scrollY = this.scrollFor(this.focusY);
      this.applyScroll();
    }
  }

  /** The player scrolls the view by some screen pixels (positive = further down). */
  private scrollBy(screenPx: number, instant = false): void {
    this.setFocus(this.focusY + screenPx / this.fieldScale, instant);
  }

  /** Back to the last dig site: the floor of the hole goes on the focus line. */
  private snapCamera(): void {
    this.setFocus(state.dig.floorAt(this.lastX), true);
  }

  private returnToHole(): void {
    this.setFocus(state.dig.floorAt(this.lastX));
  }

  /**
   * Digging deeper pulls the view down so the hole stays on screen. It never pulls
   * it up or sideways: a tap on some other spot must not make the camera jump.
   */
  private followFloor(floorY: number): void {
    const mode = settings.scroll;
    if (mode === 'off') return; // the player scrolls; the arrow chip shows the way back
    if (mode === 'gentle') {
      // Only when the hole nears the bottom edge: then it is brought back to the middle in one smooth move.
      const sy = (floorY - this.scrollY) * this.fieldScale;
      if (sy > this.L.play.y + this.L.play.h * 0.8) this.setFocus(floorY);
      return;
    }
    if (floorY > this.focusY) this.setFocus(floorY);
  }

  /** Frame-rate independent ease toward the wanted view. */
  private followCamera(dt: number): void {
    const diff = this.scrollFor(this.focusY) - this.scrollY;
    if (Math.abs(diff) < 0.05) return;
    this.scrollY += diff * (1 - Math.exp(-dt / 140));
    this.applyScroll();
  }

  /** Is ground at this field y on screen, with room for the shovel above it? */
  private floorInView(floorY: number): boolean {
    const sy = (floorY - this.scrollY) * this.fieldScale;
    return sy >= this.L.play.y + FLOOR_TOP_PAD * this.fieldScale && sy <= this.L.play.y + this.L.play.h - 6;
  }

  /**
   * The column to dig for a tap at x: the tapped one when its ground is on screen,
   * else the nearest dug-out ground within aimAssist, else null (nothing to dig there).
   */
  private aim(x: number, reach: number = this.lastTouch ? GAME_CONFIG.dig.aimAssist : MOUSE_AIM): number | null {
    const dig = state.dig;
    if (this.floorInView(dig.floorAt(x))) return x;
    const step = WORLD.columnWidth;
    for (let d = step; d <= reach; d += step) {
      for (const cx of [x - d, x + d]) {
        if (cx >= this.visL && cx <= this.visR && this.floorInView(dig.floorAt(cx))) return cx;
      }
    }
    return null;
  }

  // ---------- "back to the hole" chip ----------

  private buildReturnChip(): void {
    this.chipBg = this.add.graphics();
    this.chipText = this.add.text(12, 0, '', outlinedStyle(16, '#fff6e6')).setOrigin(0.5);
    this.chip = this.add.container(0, 0, [this.chipBg, this.chipText]).setDepth(30).setVisible(false);
  }

  /** Shown only while the last dig site is off screen; points toward it. */
  private updateReturnChip(): void {
    const floorY = state.dig.floorAt(this.lastX);
    let dir = 0;
    if (!this.floorInView(floorY)) dir = floorY < this.scrollY + this.L.play.h / (2 * this.fieldScale) ? -1 : 1;
    if (dir === this.chipDir) return;
    this.chipDir = dir;
    this.placeReturnChip();
  }

  private placeReturnChip(): void {
    const dir = this.chipDir;
    this.chip.setVisible(dir !== 0);
    if (dir === 0) return;
    const L = this.L;
    const h = L.compact ? 30 : 34;
    const w = 58; // just an arrow, no words
    const x = L.w / 2;
    const y = dir < 0 ? L.play.y + 70 : L.play.y + L.play.h - 30;
    this.chip.setPosition(x, y);
    const g = this.chipBg;
    g.clear();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -h / 2 + 3, w, h, h / 2);
    g.fillStyle(PALETTE.tray, 0.94).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.lineStyle(2, PALETTE.gold, 0.9).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const ax = 0;
    g.fillStyle(0xffd23f);
    if (dir < 0) g.fillTriangle(ax - 8, 5, ax + 8, 5, ax, -7);
    else g.fillTriangle(ax - 8, -5, ax + 8, -5, ax, 7);
    this.chipRect.setTo(x - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12);
  }

  private chipHit(pointer: Phaser.Input.Pointer): boolean {
    return this.chip.visible && this.chipRect.contains(px(pointer), py(pointer));
  }

  private applyScroll(): void {
    // Snap to whole screen pixels so the terrain never shimmers while scrolling.
    this.root.y = -Math.round(this.scrollY * this.fieldScale) / this.fieldScale;
    // Parallax: the distant ridges lag behind the ground as the view scrolls.
    this.ridgeFar.y = SURFACE + 8 + this.scrollY * 0.5;
    this.ridgeMid.y = SURFACE + 12 + this.scrollY * 0.25;
  }

  private applyTimeOfDay(p: number): void {
    this.skyProgress = p;
    // Grey skies for rain and snow, a hazy warm sky in the heat.
    const wk = state.inDream ? 'sunny' : state.weather.current;
    const base = skyTint(p);
    const tint = wk === 'rain' ? mixColor(base, 0x8a96a6, 0.55) : wk === 'snow' ? mixColor(base, 0xc6d2e0, 0.45) : wk === 'heat' ? mixColor(base, 0xffc48a, 0.35) : base;
    this.sky.setTint(tint);
    const sunColor = mixColor(0xfff3b0, 0xffa94d, Math.max(0, (p - 0.6) / 0.4));
    const sx = Phaser.Math.Linear(W * 0.12, W * 0.88, p);
    const sy = SURFACE - 90 - Math.sin(Math.PI * p) * 150;
    this.sun.setPosition(sx, sy).setTint(sunColor);
    this.sunRays.setPosition(sx, sy).setTint(sunColor);
    // The mountains and hills take the light too, the far ones most.
    this.ridgeFar.setTint(mixColor(0xffffff, tint, 0.8));
    this.ridgeMid.setTint(mixColor(0xffffff, tint, 0.55));
    this.ridgeNear.setTint(mixColor(0xffffff, tint, 0.3));
  }

  private toFieldX(sx: number): number {
    return clamp((sx - this.wrap.x) / this.fieldScale + W / 2, this.visL, this.visR);
  }

  private inPlayArea(sy: number): boolean {
    return sy >= this.L.play.y && sy <= this.L.play.y + this.L.play.h;
  }

  // ---------- input ----------

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.inPlayArea(py(pointer))) return;
    // The tool belt sits over the dig site: its presses are not digs.
    if ((this.scene.get('Hud') as unknown as { beltHits?: (x: number, y: number) => boolean }).beltHits?.(px(pointer), py(pointer))) return;
    this.lastTouch = pointer.wasTouch;
    if (this.chipHit(pointer)) {
      this.returnToHole();
      return;
    }
    this.flingV = 0;
    if (pointer.wasTouch) {
      // Touch: a quick tap marks the digging spot. A press on the mark digs once at once and keeps digging while held;
      // a press held anywhere else digs the mark too; a drag scrolls - so scrolling never swings the shovel by accident.
      if (this.gesturePointer?.isDown && this.gesturePointer !== pointer) return; // one finger at a time
      this.gesturePointer = pointer;
      this.panning = false;
      this.touchHolding = false;
      this.holdPointer = null;
      this.touchDownAt = this.time.now;
      this.panLastY = py(pointer);
      this.panHistory = [];
      this.pressNear = this.markX !== null && Math.abs(this.toFieldX(px(pointer)) - this.markX) <= MARK_NEAR;
      if (this.pressNear) this.digAtMark();
      return;
    }
    this.gesturePointer = pointer;
    this.panning = false;
    this.holdPointer = pointer;
    this.tryDig(this.toFieldX(px(pointer)));
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    this.lastTouch = pointer.wasTouch;
    if (pointer.wasTouch) this.touchPan(pointer);
    // Mouse: the shovel follows the cursor every frame (see followCursor).
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!pointer.wasTouch || pointer !== this.gesturePointer) return;
    const quick = this.time.now - this.touchDownAt < TAP_MAX_MS;
    // A quick tap away from the mark moves the mark there (no swing); a tap on the mark already dug on the press.
    if (!this.panning && !this.touchHolding && quick && !this.pressNear) this.placeMark(this.toFieldX(px(pointer)), true);
    // Let a fast flick keep gliding. Speed comes from the last ~110 ms of the drag, never from one frame.
    if (this.panning) {
      const h = this.panHistory;
      const first = h[0];
      const last = h[h.length - 1];
      const span = first && last ? last.t - first.t : 0;
      if (span >= 30 && this.time.now - last.t < 90) {
        const v = (first.y - last.y) / span;
        if (Math.abs(v) > FLING_MIN) this.flingV = clamp(v, -FLING_MAX, FLING_MAX);
      }
    }
    this.panning = false;
    this.touchHolding = false;
    this.pressNear = false;
  }

  // ---------- touch: the marked digging spot ----------

  /** Marks where the finger wants to dig. Returns false when there is nothing to dig there. */
  private placeMark(fieldX: number, fromTap: boolean): boolean {
    if (!state.canWork) return false;
    const x = this.aim(fieldX, GAME_CONFIG.dig.aimAssist);
    if (x === null) {
      if (fromTap) this.missedAim();
      return false;
    }
    const moved = this.markX === null || Math.abs(x - this.markX) > 4;
    this.markX = x;
    this.lastX = x;
    this.dismissHint(); // the ring and its arrow take over from the "dig here" arrow
    if (moved) {
      this.mark.setVisible(true);
      this.tweens.killTweensOf(this.mark);
      this.mark.setScale(0.4).setAlpha(1);
      this.tweens.add({ targets: this.mark, scale: 1, duration: 220, ease: 'Back.easeOut' });
      if (fromTap) sfx.click();
    }
    this.placeMarkSprite();
    return true;
  }

  /** One swing at the mark if the shovel is ready. Brings the view back when the mark's ground is off screen. */
  private digAtMark(): void {
    if (this.markX === null) return;
    this.tryDig(this.markX, true);
  }

  /** The ring sits on the ground of the marked column (the floor drops as the hole deepens). Touch only. */
  private placeMarkSprite(): void {
    if (!this.mark) return;
    const show = this.markX !== null && this.lastTouch && state.canWork;
    this.mark.setVisible(show);
    if (!show || this.markX === null) return;
    this.mark.setPosition(this.markX, state.dig.floorAt(this.markX) + 2);
  }

  /** For the dream tutorial: where the mark is on screen (CSS px), or null. */
  get markScreen(): { x: number; y: number } | null {
    if (this.markX === null || !this.lastTouch) return null;
    // World coordinates are CSS pixels here (the camera only zooms by DPR, it never scrolls).
    const m = this.mark.getWorldTransformMatrix();
    return { x: m.tx, y: m.ty };
  }

  /** For the dream tutorial: the player has dug by holding a finger. */
  get heldDigs(): number {
    return this.heldSwings;
  }

  private buildMark(): void {
    const g = this.add.graphics();
    g.lineStyle(10, 0x3b2616, 0.55).strokeEllipse(0, 0, 84, 26);
    g.lineStyle(5, 0xffd23f, 1).strokeEllipse(0, 0, 84, 26);
    const arrow = this.add.graphics();
    arrow.fillStyle(0x3b2616).fillTriangle(-15, -86, 15, -86, 0, -62);
    arrow.fillStyle(0xffd23f).fillTriangle(-10, -83, 10, -83, 0, -67);
    this.mark = this.add.container(0, 0, [g, arrow]).setVisible(false);
    this.tweens.add({ targets: arrow, y: -10, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.popLayer.add(this.mark);
  }

  /**
   * With a mouse, the shovel's tip is glued to the cursor: it tracks the pointer
   * (smoothly, ~35 ms behind), leans into the direction of travel, and never goes
   * below the ground or too far above it. It keeps following while you scroll the
   * view or hold the button; only a swing in progress takes it over.
   */
  private followCursor(dt: number): void {
    if (!state.canWork || this.time.now < this.swingEndsAt) {
      this.aimMark.setAlpha(0);
      return;
    }
    // Touch: the shovel follows the finger sideways while it rests on the screen, and stays
    // put (no tug-of-war) while the view scrolls. Mouse: it follows the cursor.
    const touch = this.lastTouch;
    let x: number | null;
    let cursorY = 0;
    if (touch) {
      // Touch: the shovel waits above the marked spot (the ring shows it; no extra shadow).
      this.aimMark.setAlpha(0);
      if (this.markX === null) return;
      x = this.markX;
      cursorY = state.dig.floorAt(x) - 70;
    } else {
      const pointer = this.input.activePointer;
      if (!this.inPlayArea(py(pointer))) return;
      x = this.aim(this.toFieldX(px(pointer)));
      if (x === null) return; // over the bare wall: stay where we are
      cursorY = py(pointer) / this.fieldScale + this.scrollY;
    }
    const floorY = this.groundTop(x);
    // Tip at the cursor, but resting just above the ground and not floating too high.
    const targetY = clamp(cursorY, floorY - SHOVEL_HOVER_MAX, floorY - SHOVEL_HOVER_MIN);
    const k = 1 - Math.exp(-dt / SHOVEL_FOLLOW_MS);
    const dx = (x - this.rig.x) * k;
    this.rig.x += dx;
    this.rig.y += (targetY - this.rig.y) * k;
    this.lastX = x;
    if (!touch) this.aimMark.setPosition(x, floorY + 3).setAlpha(0.3);
    const lean = clamp(dx * 2.2, -14, 14);
    this.rig.angle += (SHOVEL_REST_ANGLE + lean - this.rig.angle) * k;
  }

  /** Dragging a finger scrolls the view: 1:1 with the finger, and it cancels the dig that touch started. */
  private touchPan(pointer: Phaser.Input.Pointer): void {
    if (!pointer.isDown || pointer !== this.gesturePointer || this.touchHolding) return;
    if (!this.panning && Math.abs(py(pointer) - py({ y: pointer.downY })) > TOUCH_PAN_THRESHOLD) {
      this.panning = true;
      this.holdPointer = null;
      this.panLastY = py(pointer); // the view follows the finger from here, no jump
      this.panHistory = [];
    }
    if (!this.panning) return;
    const now = this.time.now;
    const dy = this.panLastY - py(pointer);
    this.panLastY = py(pointer);
    this.panHistory.push({ t: now, y: py(pointer) });
    while (this.panHistory.length > 2 && now - this.panHistory[0].t > 110) this.panHistory.shift();
    this.scrollBy(dy, true);
  }

  private onWheel(pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number): void {
    const lines = (pointer.event as WheelEvent | undefined)?.deltaMode === 1;
    this.scrollBy((lines ? dy * 32 : dy) * WHEEL_GAIN);
  }

  private digWithKeyboard(): void {
    // Space means "dig where I was digging": if that hole is out of view, bring the view back first.
    if (!this.floorInView(state.dig.floorAt(this.lastX))) {
      this.returnToHole();
      return;
    }
    // The shovel is already where the cursor (or the touch mark) is: dig exactly there.
    this.tryDig(clamp(this.lastX, this.visL, this.visR), true);
  }

  // ---------- digging ----------

  /** A tap landed where there is nothing to dig (the wall of the shaft, ground that is out of view). */
  private missedAim(): void {
    const now = this.time.now;
    if (now - this.lastMissWarning < 900) return;
    this.lastMissWarning = now;
    sfx.denied(); // no sentence: the shovel simply does not bite
  }

  /** Touch is imprecise: a tap beside the hole still digs the hole, as long as its floor is on screen. */
  private fallbackAim(): number | null {
    if (!this.lastTouch) return null;
    const x = clamp(this.lastX, this.visL, this.visR);
    return this.floorInView(state.dig.floorAt(x)) ? x : null;
  }

  /** `exact`: dig this very column (the touch mark, the keyboard), bringing the view back to it when it is off screen. */
  private tryDig(tapX: number, exact = false): void {
    if (!state.canWork) return;
    const now = this.time.now;
    if (now < this.nextDigAt) return;
    let x: number | null;
    if (exact) {
      x = clamp(tapX, this.visL, this.visR);
      const floorY = state.dig.floorAt(x);
      if (!this.floorInView(floorY) && settings.scroll !== 'off') this.setFocus(floorY);
    } else {
      x = this.aim(tapX) ?? this.fallbackAim();
    }
    if (x === null) {
      this.nextDigAt = now + 350;
      this.missedAim();
      return;
    }
    const dig = state.dig;
    if (dig.isBottom(x)) {
      this.nextDigAt = now + 500;
      if (now - this.lastBottomWarning > 2500) {
        this.lastBottomWarning = now;
        state.bus.emit(EVT.bedrock);
      }
      return;
    }
    const layer = dig.layerAt(x);
    const traits = state.traits;
    // Heat makes swings tiring; scooping water or snow is lighter work than digging.
    const soft = this.coverAt(x) !== null ? 0.6 : 1;
    const cost = state.tool.staminaMult * layer.staminaMult * traits.staminaMult(now) * state.weatherStaminaMult * soft;
    let paid = state.stamina.trySpend(cost);
    if (!paid) {
      // Second Wind: once a day, running dry gives a breather instead.
      const wind = traits.trySecondWind(state.day.day);
      if (wind > 0) {
        state.stamina.restore(state.stamina.max * wind);
        sfx.wind();
        this.callout('SECOND WIND!', x, dig.floorAt(x) - 120, '#8dff9a');
        paid = state.stamina.trySpend(cost);
      }
    }
    if (!paid) {
      this.nextDigAt = now + 450;
      this.showTired(x);
      return;
    }
    const roll = traits.rollSwing(x, now);
    // Hard ground makes the swing heavier and slower, not just less effective; a rage makes it faster.
    this.nextDigAt = now + state.tool.swingCooldownMs * (1 + 0.5 * layer.feel.clang) * traits.cooldownMult(now);
    this.swing(x, layer.feel.clang, roll);
  }

  /** Gameplay timing runs on the scene clock; tweens are purely cosmetic. */
  private swing(x: number, clang: number, roll: SwingRoll): void {
    const plungeMs = state.tool.plungeMs * (1 + 0.6 * clang) * (roll.raging ? 0.7 : 1);
    const floorY = this.groundTop(x);
    this.lastX = x;
    this.swingsStarted++;
    this.swingEndsAt = this.time.now + plungeMs + 190;
    state.beginActivity();
    if (roll.rageStarted) this.onRageStart(x);
    this.tweens.killTweensOf(this.rig);
    if (Phaser.Math.Distance.Between(this.rig.x, this.rig.y, x, floorY) > 160) {
      this.rig.setPosition(x + 20, floorY - 60).setAngle(30);
    }
    this.tweens.add({ targets: this.rig, x, y: floorY + 6, angle: 4, duration: plungeMs, ease: 'Quad.easeIn' });
    if (state.tool.motion === 'jitter') {
      // Hammers and drills shake while they bite instead of only swinging down.
      this.tweens.add({
        targets: this.shovel,
        x: { from: -1.6, to: 1.6 },
        yoyo: true,
        repeat: Math.max(1, Math.round(plungeMs / 40)),
        duration: 40,
        onComplete: () => this.shovel.setX(0),
      });
    }
    this.time.delayedCall(plungeMs, () => {
      this.impact(x, roll);
      const squash = 1 + clang;
      this.shovel.setScale(SHOVEL_SCALE * (1 + 0.08 * squash), SHOVEL_SCALE * (1 - 0.12 * squash));
      this.tweens.add({ targets: this.shovel, scaleX: SHOVEL_SCALE, scaleY: SHOVEL_SCALE, duration: 200, ease: 'Back.easeOut' });
      this.tweens.killTweensOf(this.rig);
      const upY = this.groundTop(x) - 40 - 14 * clang;
      this.tweens.add({ targets: this.rig, x: x + 16, y: upY, angle: 24 + 10 * clang, duration: 170, ease: 'Back.easeOut' });
      this.time.delayedCall(190, () => state.endActivity());
    });
  }

  /** The tool bites: digs its own shape of hole, then rolls for rocks. Ghost swings (After Image) cost nothing and echo no skills. */
  private impact(x: number, roll: SwingRoll = PLAIN_SWING, ghost = false): void {
    // Snow or a puddle in the hole: the swing clears that first.
    const cover = this.coverAt(x);
    if (cover) {
      this.clearCover(x, cover, ghost);
      return;
    }
    // A buried boulder or piece of junk under the shovel takes the hit instead of the ground (a rock freed first wins).
    const floorNow = state.dig.floorAt(x);
    const ob = state.underground.obstacleAt(x, floorNow);
    if (ob && !this.strikeTarget(x, floorNow)) {
      this.hitObstacle(ob, x, roll, ghost);
      return;
    }
    const res = this.digAt(x, roll.depth !== 1 || roll.width !== 1 ? roll : undefined, ghost);
    const feel = res.layer.feel;
    const y = res.floorBefore;
    const target = this.strikeTarget(x, y);
    sfx.dig(!!target, feel.clang);
    this.ring(x, y);
    // The swing that reaches bedrock: offer a new deposit once the dust settles.
    if (!this.bedrockAnnounced && state.dig.atBottom) {
      this.bedrockAnnounced = true;
      this.time.delayedCall(900, () => state.bus.emit(EVT.bedrock));
    }
    const touch = this.sys.game.device.input.touch ? 0.6 : 1;
    this.cameras.main.shake(roll.bigHole ? 240 : 100, feel.shake * touch * (roll.bigHole ? 2.4 : ghost ? 0.5 : 1));
    if (!ghost && this.lastTouch) buzz(target ? 18 : 10);
    this.dismissHint();

    if (target) {
      this.hitEmbedded(target);
    } else if (this.embedded.length >= GAME_CONFIG.dig.maxEmbeddedRocks) {
      state.discovery.skip();
    } else if (res.dug && state.discovery.roll(res.layer, Math.random)) {
      const value = (res.layer.discovery.valueMult ?? 1) * state.depositValueMult * state.weatherValueMult;
      this.embedRock(res.cx, res.layer.discovery.rarityWeights, res.layer.discovery.freeHits, value, res.layerIndex);
      // Double Find: sometimes the dig turns up a second rock beside the first.
      if (state.traits.rollDoubleFind() && this.embedded.length <= GAME_CONFIG.dig.maxEmbeddedRocks) {
        this.embedRock(res.cx, res.layer.discovery.rarityWeights, res.layer.discovery.freeHits, value, res.layerIndex, (Math.random() < 0.5 ? -1 : 1) * 84);
        this.callout('DOUBLE FIND!', res.cx, y - 130, '#ffe27a');
      }
    } else if (res.dug) {
      const def = state.finds.roll(res.layerIndex, Math.random, (id) => state.findsInv.collectionCount(id) > 0);
      if (def) this.embedFind(res.cx, def);
    }
    // A rich pocket the swing opened: a better rock sits right there.
    if (res.dug) for (const p of state.underground.pocketsOpenedBy(res.parts)) this.openPocket(p);

    if (ghost) return;
    if (roll.bigHole) {
      this.callout('BIG HOLE!', x, y - 120, '#ffb347');
      sfx.blast(0.6);
      this.dirtFx[res.layerIndex].explode(22, x, y);
    }
    if (roll.afterimage) this.spawnAfterimage(x);
    if (roll.shots > 0) this.fireScrapShots(x, roll.shots, res.floorAfter - res.floorBefore);
  }

  // ---------- lighting ----------

  private buildLight(): void {
    if (!this.textures.exists('light-hole')) {
      makeCanvasTexture(this.textures, 'light-hole', 256, 256, (ctx, w) => {
        const r = w / 2;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, w, w);
        ctx.globalCompositeOperation = 'destination-out';
        const g = ctx.createRadialGradient(r, r, 0, r, r, r);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(0.45, 'rgba(0,0,0,1)');
        g.addColorStop(0.8, 'rgba(0,0,0,0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(r, r, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    this.darkG = this.add.graphics();
    this.lightHole = this.add.image(0, 0, 'light-hole').setVisible(false);
    // Between the ground and the effects: the soil and buried things darken, the shovel and effects stay bright.
    const at = this.root.getIndex(this.popLayer);
    this.root.addAt([this.darkG, this.lightHole], at);
  }

  /** Radius of the light around the shovel in field units (Headlamp: +35% per level). */
  private get lightRadius(): number {
    return 230 * (1 + 0.35 * state.progress.upgradeLevel('up-lamp'));
  }

  private updateLight(): void {
    const L = this.L;
    const s = this.fieldScale;
    // How deep the middle of the view is, 0 (surface) .. 1 (bedrock): dark from about a tenth of the way down.
    const midY = this.scrollY + (L.play.y + L.play.h / 2) / s;
    const depth = (midY - SURFACE) / state.dig.totalDepthUnits;
    const target = state.inDream ? 0 : clamp((depth - 0.12) / 0.6, 0, 1) * 0.72;
    this.darkness += (target - this.darkness) * 0.08;
    const g = this.darkG;
    g.clear();
    if (this.darkness < 0.02) {
      this.lightHole.setVisible(false);
      this.updateGlows(0);
      return;
    }
    const R = this.lightRadius;
    const cx = this.rig.x;
    const cy = this.rig.y + 40;
    this.lightHole.setVisible(true).setPosition(cx, cy).setDisplaySize(R * 2, R * 2).setAlpha(this.darkness);
    // Everything around the light circle: four plain rectangles reaching well past the screen.
    const top = this.scrollY - 400;
    const bottom = this.scrollY + (L.h + 400) / s;
    const left = -2000;
    const right = W + 2000;
    g.fillStyle(0x05030a, this.darkness);
    g.fillRect(left, top, right - left, Math.max(0, cy - R - top));
    g.fillRect(left, cy + R, right - left, Math.max(0, bottom - cy - R));
    g.fillRect(left, cy - R, cx - R - left, R * 2);
    g.fillRect(cx + R, cy - R, right - cx - R, R * 2);
    this.updateGlows(this.darkness);
  }

  /** Sparkly rocks shine through the dark so they can still be found. */
  private updateGlows(dark: number): void {
    for (const [b, glow] of this.glows) {
      if (!this.embedded.includes(b)) {
        glow.destroy();
        this.glows.delete(b);
      }
    }
    if (dark < 0.05) {
      for (const glow of this.glows.values()) glow.setVisible(false);
      return;
    }
    for (const b of this.embedded) {
      if (!b.rock?.sparkly && !b.find) continue;
      let glow = this.glows.get(b);
      if (!glow) {
        glow = this.add.image(b.x, b.y, 'soft').setBlendMode(Phaser.BlendModes.ADD).setTint(b.find ? 0xffe9a8 : 0xbfe6ff);
        this.popLayer.addAt(glow, 0);
        this.glows.set(b, glow);
      }
      const pulse = 0.75 + 0.25 * Math.sin(this.time.now / 300 + b.x);
      glow.setVisible(true).setPosition(b.x, b.y - b.r * 0.2).setScale(b.r / 40).setAlpha(dark * 0.8 * pulse);
    }
  }

  // ---------- weather ----------

  /** Top of whatever fills the hole at x: water, then snow, then the ground. */
  private groundTop(x: number): number {
    const c = Math.round(x / WORLD.columnWidth);
    const cv = state.cover;
    const i = clamp(c, 0, cv.water.length - 1);
    return state.dig.floorAt(x) - cv.snow[i] - cv.water[i];
  }

  /** What a swing at x would hit first: 'snow', 'water' or null (the ground). */
  private coverAt(x: number): 'snow' | 'water' | null {
    const cv = state.cover;
    const i = clamp(Math.round(x / WORLD.columnWidth), 0, cv.water.length - 1);
    if (cv.water[i] > 10) return 'water';
    if (cv.snow[i] > 3) return 'snow';
    return null;
  }

  /** A swing into a puddle scoops water out (Bucket: more); into snow, it shovels snow away (Snow Scoop: more). */
  private clearCover(x: number, kind: 'snow' | 'water', ghost: boolean): void {
    const c = clamp(Math.round(x / WORLD.columnWidth), 0, state.cover.water.length - 1);
    const y = this.groundTop(x);
    const k = ghost ? 0.5 : 1;
    if (kind === 'water') {
      state.cover.scoopWater(c, 55 * (1 + state.progress.upgradeLevel('up-bucket')) * k, 3);
      this.splash(x, y, 0x7fc4f0);
      sfx.dig(false, 0);
    } else {
      state.cover.clearSnow(c, 70 * (1 + state.progress.upgradeLevel('up-snow')) * k, 3);
      this.splash(x, y, 0xf4f8ff);
      sfx.dig(false, 0);
    }
    this.ring(x, y);
    if (!ghost && this.lastTouch) buzz(8);
    this.dismissHint();
    this.coverDrawAt = 0;
  }

  private splash(x: number, y: number, tint: number): void {
    for (let i = 0; i < 3; i++) {
      const drop = this.shots[(this.shotIndex++) % this.shots.length];
      this.tweens.killTweensOf(drop);
      drop.setVisible(true).setTint(tint).setAlpha(1).setPosition(x + range(Math.random, -12, 12), y).setScale(0.8);
      this.tweens.add({
        targets: drop, x: drop.x + range(Math.random, -60, 60), y: y - range(Math.random, 50, 110), alpha: 0, duration: 420, ease: 'Quad.easeOut',
        onComplete: () => drop.setVisible(false).setTint(0xffe9a8),
      });
    }
  }

  private buildWeather(): void {
    this.coverG = this.make.graphics({}, false);
    this.rockLayer.add(this.coverG); // behind the soil: only the open hole shows it
    const { width: w, height: h } = view(this);
    this.weatherShade = this.add.rectangle(0, 0, w, h, 0x000000, 0).setOrigin(0, 0).setDepth(5);
    this.weatherKind = '';
    if (!this.textures.exists('raindrop')) {
      makeCanvasTexture(this.textures, 'raindrop', 6, 34, (ctx, cw, ch) => {
        const g = ctx.createLinearGradient(0, 0, 0, ch);
        g.addColorStop(0, 'rgba(200,230,255,0)');
        g.addColorStop(1, 'rgba(220,240,255,0.95)');
        ctx.fillStyle = g;
        ctx.fillRect(cw / 2 - 1.5, 0, 3, ch);
      });
    }
    this.coverDrawAt = 0;
  }

  /** Rain or snow falls into the holes; water finds its way down; the screen shows the weather. */
  private updateWeather(dt: number): void {
    const kind = state.inDream ? 'sunny' : state.weather.current;
    if (kind !== this.weatherKind) this.applyWeatherLook(kind);
    const def = state.weather.def;
    const cv = state.cover;
    const floors = state.dig.floorData;
    const working = state.canWork && !state.inDream;
    if (working) {
      if (def.rain > 0) cv.rain(floors, def.rain, dt);
      if (def.snow > 0) cv.snowfall(floors, def.snow, dt);
      if (def.evaporate > 0) cv.evaporate(def.evaporate, dt);
      if (def.melt > 0) cv.melt(def.melt, dt);
    }
    if (cv.totalWater() > 0.5) cv.flow(floors, dt * 3);
    if (this.time.now >= this.coverDrawAt) {
      this.coverDrawAt = this.time.now + 120;
      this.drawCover();
    }
  }

  private drawCover(): void {
    const g = this.coverG;
    const cv = state.cover;
    const floors = state.dig.floorData;
    const cw = WORLD.columnWidth;
    const any = cv.totalWater() + cv.totalSnow() > 0.5;
    if (!any) {
      if (this.coverShown) g.clear();
      this.coverShown = false;
      return;
    }
    this.coverShown = true;
    g.clear();
    const n = floors.length;
    // Runs of columns holding snow (white) and water on top of it (blue, with a bright surface line).
    const run = (has: (i: number) => boolean, top: (i: number) => number, bottom: (i: number) => number, fill: number, alpha: number, line: number): void => {
      let i = 0;
      while (i < n) {
        if (!has(i)) {
          i++;
          continue;
        }
        const a = i;
        while (i < n && has(i)) i++;
        const b = i - 1;
        const pts: Phaser.Math.Vector2[] = [];
        pts.push(new Phaser.Math.Vector2((a - 0.5) * cw, top(a)));
        for (let c = a; c <= b; c++) pts.push(new Phaser.Math.Vector2(c * cw, top(c)));
        pts.push(new Phaser.Math.Vector2((b + 0.5) * cw, top(b)));
        pts.push(new Phaser.Math.Vector2((b + 0.5) * cw, bottom(b) + 4));
        for (let c = b; c >= a; c--) pts.push(new Phaser.Math.Vector2(c * cw, bottom(c) + 4));
        pts.push(new Phaser.Math.Vector2((a - 0.5) * cw, bottom(a) + 4));
        g.fillStyle(fill, alpha).fillPoints(pts, true);
        g.lineStyle(3, line, 0.9);
        g.beginPath();
        g.moveTo((a - 0.5) * cw, top(a));
        for (let c = a; c <= b; c++) g.lineTo(c * cw, top(c));
        g.lineTo((b + 0.5) * cw, top(b));
        g.strokePath();
      }
    };
    run((i) => cv.snow[i] > 0.4, (i) => floors[i] - cv.snow[i], (i) => floors[i], 0xf2f6fc, 1, 0xd6e6f5);
    run((i) => cv.water[i] > 0.4, (i) => floors[i] - cv.snow[i] - cv.water[i], (i) => floors[i] - cv.snow[i], 0x3f8fd8, 0.62, 0xbfe6ff);
  }

  /** Falling rain or snow over the whole view, a gloomier or warmer light, and the sky to match. */
  private applyWeatherLook(kind: string): void {
    this.weatherKind = kind;
    this.weatherFx?.destroy();
    this.weatherFx = null;
    const { width: w, height: h } = view(this);
    const phone = !this.sys.game.device.os.desktop;
    if (kind === 'rain') {
      this.weatherFx = this.add.particles(0, 0, 'raindrop', {
        x: { min: -100, max: w + 200 }, y: -40, lifespan: 1200,
        speedY: { min: 900, max: 1150 }, speedX: { min: -260, max: -200 }, rotate: 13,
        alpha: { start: 0.7, end: 0.35 }, scale: { min: 0.6, max: 1 },
        frequency: phone ? 28 : 12, quantity: 1,
      }).setDepth(6);
      this.weatherShade.setFillStyle(0x1d2a3a, 0.16);
    } else if (kind === 'snow') {
      this.weatherFx = this.add.particles(0, 0, 'soft', {
        x: { min: -50, max: w + 50 }, y: -20, lifespan: 7000,
        speedY: { min: 50, max: 95 }, speedX: { min: -30, max: 30 },
        scale: { min: 0.12, max: 0.3 }, alpha: { start: 0.95, end: 0.6 }, tint: 0xffffff,
        frequency: phone ? 120 : 60, quantity: 1,
      }).setDepth(6);
      this.weatherShade.setFillStyle(0x3a4a66, 0.1);
    } else if (kind === 'heat') {
      this.weatherShade.setFillStyle(0xff8a2a, 0.08);
    } else {
      this.weatherShade.setFillStyle(0x000000, 0);
    }
    this.weatherShade.setSize(w, h);
    this.skyProgress = -1; // the sky tint is redone with the weather mixed in
  }

  // ---------- buried obstacles and rich pockets ----------

  /** The whole obstacles of this deposit, behind the soil: they show as the hole reaches them. */
  private buildObstacles(): void {
    this.obBar = this.add.graphics().setAlpha(0);
    this.popLayer.add(this.obBar);
    if (state.inDream) return;
    const res = this.sys.game.device.os.desktop ? 1 : 0.75;
    for (const o of state.underground.obstacles) {
      if (o.broken) continue;
      const key = ensureObstacleTexture(this.textures, o, res);
      const size = obstacleDisplaySize(o);
      const img = this.add.image(o.x, o.y, key).setDisplaySize(size.w, size.h);
      this.rockLayer.add(img);
      this.obstacleSprites.set(o.id, img);
    }
  }

  /** One hit on a buried obstacle. Picks and power tools hit twice as hard; a big hole three times; a rage 1.5x. */
  private hitObstacle(o: Obstacle, x: number, roll: SwingRoll, ghost: boolean): void {
    const breaker = BREAKER_TOOLS.has(state.progress.equippedToolId);
    let damage = (breaker ? 2 : 1) * (roll.bigHole ? 3 : 1) * (roll.raging ? 1.5 : 1) * (ghost ? 0.5 : 1);
    // Quick Crack: now and then the whole thing splits (half as often as on a rock).
    const split = !ghost && state.traits.rollInstantCrack() && Math.random() < 0.5;
    if (split) damage = o.hp;
    const broke = state.underground.hit(o, damage);
    const y = state.dig.floorAt(x);
    sfx.dig(true, 1);
    this.ring(x, y);
    this.cameras.main.shake(roll.bigHole ? 220 : 110, 0.0045 * (this.sys.game.device.input.touch ? 0.6 : 1));
    if (!ghost && this.lastTouch) buzz(22);
    this.pebbleFx.explode(2, x, y);
    this.crystalFx.explode(3, x, y - 4);
    this.dirtFx[state.dig.layerIndexAtY(y)].explode(5, x, y);
    this.dismissHint();
    const img = this.obstacleSprites.get(o.id);
    if (img) {
      this.tweens.killTweensOf(img);
      img.setPosition(o.x, o.y).setTint(0xfff0e0);
      this.tweens.add({ targets: img, x: o.x + (Math.random() < 0.5 ? -4 : 4), duration: 50, yoyo: true, repeat: 1, onComplete: () => img.clearTint() });
    }
    if (split) this.callout('CRACK!', x, y - 120, '#ffe27a');
    else if (roll.bigHole && !ghost) this.callout('BIG HOLE!', x, y - 120, '#ffb347');
    if (broke) this.breakObstacle(o);
    else this.showObstacleBar(o);
  }

  private showObstacleBar(o: Obstacle): void {
    const g = this.obBar;
    const w = Math.min(160, o.rx * 1.4);
    const x = o.x - w / 2;
    const y = o.y - o.ry - 34;
    const f = o.hp / o.maxHp;
    g.clear();
    g.fillStyle(0x3b2616, 0.9).fillRoundedRect(x - 3, y - 3, w + 6, 16, 8);
    g.fillStyle(0x6b5a48, 1).fillRoundedRect(x, y, w, 10, 5);
    if (f > 0) g.fillStyle(f > 0.5 ? 0xffd23f : f > 0.25 ? 0xff9a3a : 0xff5a3a, 1).fillRoundedRect(x, y, Math.max(10, w * f), 10, 5);
    this.tweens.killTweensOf(g);
    g.setAlpha(1);
    this.tweens.add({ targets: g, alpha: 0, delay: 1400, duration: 400 });
  }

  /** It breaks: a burst of rubble, the hole opens where it lay, and junk goes into the Junk collection. */
  private breakObstacle(o: Obstacle): void {
    this.obBar.setAlpha(0);
    const img = this.obstacleSprites.get(o.id);
    this.obstacleSprites.delete(o.id);
    if (img) {
      const key = img.texture.key;
      this.tweens.add({
        targets: img, scaleX: img.scaleX * 1.12, scaleY: img.scaleY * 1.12, alpha: 0, duration: 260, ease: 'Quad.easeOut',
        onComplete: () => {
          img.destroy();
          if (this.textures.exists(key)) this.textures.remove(key);
        },
      });
    }
    const layer = state.dig.layerIndexAtY(o.y);
    this.dirtFx[layer].explode(26, o.x, o.y - o.ry * 0.3);
    this.dustFx[layer].explode(8, o.x, o.y - o.ry * 0.5);
    this.pebbleFx.explode(6, o.x, o.y);
    this.cameras.main.shake(220, 0.006);
    sfx.blast(0.7);
    if (this.lastTouch) buzz(40);
    // The ground it filled is open now.
    this.paintCrater(o.x, o.y, o.rx * 1.02, o.ry * 1.1);
    this.followFloor(state.dig.floorAt(this.lastX));
    const junkId = OBSTACLE_JUNK[o.kind];
    const def = junkId ? FIND_BY_ID[junkId] : undefined;
    if (def) {
      const scrap = Math.max(5, Math.round((15 * (1 + o.layer) * state.depositValueMult) / 5) * 5);
      state.economy.grant(scrap);
      this.callout(`+$${scrap}`, o.x, o.y - o.ry - 60, '#ffe27a');
      state.recordFindItem(def, state.finds.makeItem(def, Math.random, state.depositValueMult));
    } else {
      state.progress.addXp(6 + o.layer * 3);
      this.callout('SMASH!', o.x, o.y - o.ry - 60, '#ffd8a8');
    }
    state.requestSave();
  }

  /** A swing opened a rich pocket: a rock of its rarity sits there. */
  private openPocket(p: Pocket): void {
    if (this.embedded.length >= GAME_CONFIG.dig.maxEmbeddedRocks + 2) return; // stays for the next swing
    p.taken = true;
    const mark = this.scanMarks.get(p.id);
    if (mark) {
      this.scanMarks.delete(p.id);
      mark.destroy();
    }
    const layerIndex = Math.min(state.layers.length - 1, p.layer);
    const layer = state.layers[layerIndex];
    const weights = [0, 0, 0, 0, 0, 0];
    weights[p.tier] = 1;
    const value = (layer.discovery.valueMult ?? 1) * state.depositValueMult * state.weatherValueMult;
    this.embedRock(p.x, weights, layer.discovery.freeHits, value, layerIndex);
    this.callout('RICH POCKET!', p.x, state.dig.floorAt(p.x) - 130, RARITIES[p.tier]?.css ?? '#ffe27a');
    this.sparkleFx.explode(14, p.x, state.dig.floorAt(p.x) - 20);
    state.requestSave();
  }

  /**
   * Scanners send a pulse from the dig spot every few seconds. The Rock Scanner shows the nearest rich pocket; the
   * Deep Scanner shows all nearby ones in the colour of their rarity. The marks show through the soil for a moment.
   */
  private updateScanner(): void {
    if (state.inDream || !state.canWork || state.mode !== 'dig') return;
    const owned = state.progress.scanners;
    if (owned.length === 0) return;
    const now = this.time.now;
    if (now < this.scanAt) return;
    const deep = owned.includes('tool-deep-scanner');
    this.scanAt = now + (deep ? 6000 : 8000);
    const x = this.lastX;
    const y = state.dig.floorAt(x);
    const radius = deep ? 700 : 480;
    const found = state.underground.pocketsNear(x, y, radius).slice(0, deep ? 6 : 1);
    // The pulse: a ring that grows from the dig spot.
    const ring = this.add.image(x, y, 'ring').setTint(0x3fd6c8).setAlpha(0.7).setBlendMode(Phaser.BlendModes.ADD);
    this.popLayer.add(ring);
    ring.setDisplaySize(40, 40);
    this.tweens.add({ targets: ring, displayWidth: radius * 2, displayHeight: radius * 2, alpha: 0, duration: 900, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
    if (found.length > 0) sfx.ping();
    found.forEach((p, i) => this.time.delayedCall(200 + i * 90, () => this.showScanMark(p, deep)));
  }

  private showScanMark(p: Pocket, deep: boolean): void {
    if (p.taken) return;
    this.scanMarks.get(p.id)?.destroy();
    const color = deep ? RARITIES[p.tier]?.color ?? 0x3fd6c8 : 0x3fd6c8;
    const glow = this.add.image(0, 0, 'soft').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(1.9).setAlpha(0.9);
    const gem = this.add.image(0, 0, uiIcon('gem')).setDisplaySize(40, 40);
    if (deep) gem.setTint(color);
    const ringG = this.add.graphics();
    ringG.lineStyle(4, color, 0.9).strokeCircle(0, 0, 30);
    const mark = this.add.container(p.x, p.y, [glow, ringG, gem]).setAlpha(0);
    this.popLayer.add(mark);
    this.scanMarks.set(p.id, mark);
    this.tweens.add({ targets: mark, alpha: 1, duration: 220 });
    this.tweens.add({ targets: glow, scale: 2.4, duration: 520, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' });
    this.time.delayedCall(3600, () => {
      if (this.scanMarks.get(p.id) !== mark) return;
      this.tweens.add({
        targets: mark, alpha: 0, duration: 400,
        onComplete: () => {
          if (this.scanMarks.get(p.id) === mark) this.scanMarks.delete(p.id);
          mark.destroy();
        },
      });
    });
  }

  /** Digs at x with the equipped tool and paints every part of its hole. Shared by swings, ghosts and blasts. */
  private digAt(x: number, boost: DigBoost | undefined, quiet: boolean): DigResult {
    const wd = state.weatherDepthMult;
    const res = state.dig.dig(x, state.tool, wd === 1 ? boost : { depth: (boost?.depth ?? 1) * wd, width: boost?.width ?? 1 });
    const feel = res.layer.feel;
    const y = res.floorBefore;
    if (res.dug) {
      for (const p of res.parts) this.paintCrater(p.cx, p.cy, p.rx, p.ry, p.profile, false);
      this.followFloor(state.dig.floorAt(x));
      const lite = this.sys.game.device.input.touch ? 0.65 : 1; // phones: fewer particles
      const chunks = Math.max(3, Math.round(feel.chunks * (0.55 + 0.45 * res.efficiency) * lite * (quiet ? 0.6 : 1)));
      this.dirtFx[res.layerIndex].explode(chunks, x, y);
      this.dustFx[res.layerIndex].explode(3, x, y - 6);
      if (!quiet && Math.random() < GAME_CONFIG.dig.pebbleChance * (0.6 + feel.clang)) this.pebbleFx.explode(1, x, y);
      if (feel.sparks > 0 && Math.random() < 0.7) this.crystalFx.explode(feel.sparks, x, y - 4);
    }
    return res;
  }

  /**
   * The embedded rock a swing at x strikes, or null. It must be beside the swing and at most `strikeRise` above the
   * floor (or just below it): the shaft may have gone down past it, and it still counts. The closest one wins.
   */
  private strikeTarget(x: number, floorY: number): EmbeddedRock | null {
    let best: EmbeddedRock | null = null;
    let bestD = Infinity;
    for (const b of this.embedded) {
      const dx = Math.abs(b.x - x);
      const above = floorY - b.y;
      if (dx > b.r + GAME_CONFIG.dig.nearHitPadding || above > GAME_CONFIG.dig.strikeRise || above < -(b.r + GAME_CONFIG.dig.nearHitPadding)) continue;
      const d = dx + Math.abs(above) * 0.25;
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  // ---------- terrain painting ----------

  /** Carve the heightmap and erase the same shape from the visible soil. */
  private paintCrater(cx: number, cy: number, rx: number, ry: number, profile: Profile = 'round', carve = true): void {
    if (carve) state.dig.carve(cx, cy, rx, ry, profile);
    this.stamp
      .setTexture(this.stampKey(profile))
      .setScale(rx / HOLE_RADIUS, ry / HOLE_RADIUS)
      .setFlipX(Math.random() < 0.5)
      .setRotation(0)
      .setAlpha(1);
    this.terrain?.eraseStamp(this.stamp, cx, cy, ry * 1.4 + 8);
    this.markDirty(cx - rx, cx + rx);
  }

  private stampKey(profile: Profile): string {
    switch (profile) {
      case 'scoop': return 'hole-scoop';
      case 'vee': return 'hole-vee';
      case 'tube': return 'hole-tube';
      case 'ragged': return 'hole-ragged' + intRange(Math.random, 0, 1);
      default: return 'hole' + intRange(Math.random, 0, HOLE_VARIANTS - 1);
    }
  }

  // ---------- rocks ----------

  /** A swing turns up a rock: it appears half-buried in the floor of the shaft. */
  private embedRock(
    nearX: number,
    rarityWeights: readonly number[],
    freeHits: { min: number; max: number },
    valueMult = 1,
    layerIndex = 0,
    sideOffset = 0,
  ): void {
    const rock = generateRock(Math.random, rarityWeights, valueMult, layerIndex);
    ensureRockTextures(this.textures, rock);
    const k = GAME_CONFIG.rock.discoveryScale;
    const r = GAME_CONFIG.rock.baseRadius * rock.size * k;
    const x = clamp(nearX + sideOffset + range(Math.random, -18, 18), r + 14, W - r - 14);
    // On the floor of the shaft that was just dug, not on the ground beside it: a narrow bore or spike leaves a needle-thin
    // shaft, and the ground next to it can be thousands of units higher.
    const y = state.dig.floorAt(nearX) + r * GAME_CONFIG.dig.rockSinkFactor;
    const sprite = this.add.image(x, y + 24, rockKeys(rock).outside).setScale(0).setAngle(range(Math.random, -20, 20));
    this.rockLayer.add(sprite);
    const maxHp = intRange(Math.random, freeHits.min, freeHits.max);
    const b: EmbeddedRock = { rock, find: null, mark: null, sprite, x, y, r, hp: maxHp, maxHp, glint: null };
    this.embedded.push(b);
    this.tweens.add({ targets: sprite, y, scale: k / ART_RES, duration: 280, ease: 'Back.easeOut' });
    // Open a pocket around its top so the find is clearly visible, never just a sliver.
    this.paintCrater(x, y - r * 0.3, r * 0.8, r * 0.62);
    sfx.collect();
    this.sparkleFx.explode(6, x, y - r * 0.5);
    this.showPips(b);
    if (rock.sparkly) {
      b.glint = this.time.addEvent({ delay: range(Math.random, 1400, 2400), loop: true, callback: () => this.glint(b) });
    }
  }

  private hitEmbedded(b: EmbeddedRock): void {
    // Quick Crack: now and then one hit is enough.
    const instant = !!b.rock && state.traits.rollInstantCrack();
    b.hp = instant ? 0 : Math.max(0, b.hp - 1);
    if (instant) this.callout('CRACK!', b.x, b.y - b.r - 50, '#ffe27a');
    const frac = 1 - b.hp / b.maxHp;
    this.paintCrater(
      b.x + range(Math.random, -0.3, 0.3) * b.r,
      b.y - b.r * 0.1,
      b.r * (0.62 + 0.45 * frac),
      b.r * (0.55 + 0.4 * frac),
    );
    const layerIndex = state.dig.layerIndexAtY(b.y);
    this.dirtFx[layerIndex].explode(6, b.x, b.y - b.r * 0.3);
    this.tweens.add({ targets: b.sprite, angle: b.sprite.angle + Phaser.Math.Between(-9, 9), duration: 90, yoyo: true, ease: 'Sine.easeOut' });
    this.showPips(b);
    if (b.hp > 0.001) return;
    // A worthless rock may still go hot (and never reach the bag), so a full bag does not block it.
    if (b.rock && state.inventory.isFull && !state.traits.mayGoHot(b.rock)) {
      b.hp = 0.01;
      if (this.time.now - this.lastFullWarning > 2500) {
        this.lastFullWarning = this.time.now;
        sfx.denied();
      }
      return;
    }
    this.unearth(b);
  }

  private showPips(b: EmbeddedRock): void {
    const g = this.pips;
    const n = b.maxHp;
    const done = Math.min(n, Math.round((b.maxHp - b.hp) * 100) / 100);
    const spacing = 22;
    const x0 = b.x - ((n - 1) * spacing) / 2;
    const y = b.y - b.r - 28;
    g.clear();
    for (let i = 0; i < n; i++) {
      const fill = Phaser.Math.Clamp(done - i, 0, 1);
      g.fillStyle(0x3b2616, 0.85).fillCircle(x0 + i * spacing, y, 9);
      if (fill > 0) g.fillStyle(0xffd23f).fillCircle(x0 + i * spacing, y, 6 * Math.sqrt(fill));
    }
    this.tweens.killTweensOf(g);
    g.setAlpha(1);
    this.tweens.add({ targets: g, alpha: 0, delay: 1100, duration: 400 });
  }

  private glint(b: EmbeddedRock): void {
    const star = this.glints[this.glintIndex++ % this.glints.length];
    this.tweens.killTweensOf(star);
    star
      .setPosition(b.x + range(Math.random, -0.5, 0.5) * b.r, b.y + range(Math.random, -0.6, 0.2) * b.r)
      .setScale(0)
      .setAngle(0)
      .setVisible(true);
    this.tweens.add({
      targets: star, scale: 0.7, angle: 90, duration: 260, yoyo: true, ease: 'Sine.easeOut',
      onComplete: () => star.setVisible(false),
    });
  }

  private unearth(b: EmbeddedRock): void {
    if (b.find) {
      this.unearthFind(b);
      return;
    }
    const { rock, sprite } = b;
    if (!rock) return;
    if (state.traits.rollHotRock(rock)) {
      this.igniteHotRock(b);
      return;
    }
    // Take it off the list first: adding to the bag fires inventoryChanged, which looks for stuck rocks.
    this.embedded = this.embedded.filter((o) => o !== b);
    if (state.inventory.add(rock) < 0) {
      this.embedded.push(b);
      return;
    }
    b.glint?.remove();
    state.recordFind();
    state.beginActivity();

    const layerIndex = state.dig.layerIndexAtY(b.y);
    this.paintCrater(b.x, b.y - b.r * 0.1, b.r * 1.25, b.r * 1.15);
    this.dirtFx[layerIndex].explode(24, b.x, b.y);
    this.dustFx[layerIndex].explode(7, b.x, b.y - b.r * 0.5);
    this.pebbleFx.explode(2, b.x, b.y);
    if (rock.sparkly) this.sparkleFx.explode(10, b.x, b.y);
    this.cameras.main.shake(140, 0.004);
    sfx.discover();

    // Pop out: squash, leap, land, then hand off to the HUD's flight to the bag.
    this.rockLayer.remove(sprite);
    this.popLayer.addAt(sprite, 0);
    const base = GAME_CONFIG.rock.discoveryScale / ART_RES;
    const landY = b.y - b.r * 0.2;
    this.tweens.killTweensOf(sprite);
    this.tweens.chain({
      targets: sprite,
      tweens: [
        { scaleX: base * 1.3, scaleY: base * 0.72, duration: 70, ease: 'Quad.easeOut' },
        { y: landY - 150, scaleX: base * 0.86, scaleY: base * 1.18, angle: sprite.angle + 160, duration: 280, ease: 'Quad.easeOut' },
        { y: landY - 20, scaleX: base, scaleY: base, angle: sprite.angle + 360, duration: 230, ease: 'Quad.easeIn' },
        { scaleX: base * 1.2, scaleY: base * 0.82, duration: 70, yoyo: true, ease: 'Quad.easeOut' },
        { scaleX: base, scaleY: base, duration: 120 },
      ],
    });
    // The hand-off to the bag runs on the scene clock, which stops while the workshop is open. Without the safety net
    // below, a rock sold in the workshop would lose its texture while this sprite still draws it, and the next frame would throw.
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      this.pendingPops.delete(finish);
      const m = sprite.getWorldTransformMatrix();
      state.bus.emit(EVT.rockCollected, rock, m.tx, m.ty, base * this.fieldScale);
      this.tweens.killTweensOf(sprite);
      sprite.destroy();
      state.endActivity();
    };
    this.pendingPops.add(finish);
    this.time.delayedCall(860, finish);
  }

  /** The scene is about to sleep or close: every rock that is still popping out goes to the bag now. */
  private finishPops(): void {
    for (const finish of [...this.pendingPops]) finish();
  }

  /** A buried object: shows up as a dark silhouette with a "?" until it is dug free. */
  private embedFind(nearX: number, def: FindDef): void {
    const junk = def.category === 'junk';
    const size = junk ? JUNK_SIZE : FIND_SIZE;
    const r = size * 0.7;
    const scale = size / FIND_TEXTURE;
    const x = clamp(nearX + range(Math.random, -18, 18), r + 14, W - r - 14);
    const y = state.dig.floorAt(nearX) + r * GAME_CONFIG.dig.rockSinkFactor;
    const key = ensureFindTexture(this.textures, def);
    const sprite = this.add.image(x, y + 24, key).setScale(0).setTintFill(0x120a06).setAngle(range(Math.random, -12, 12));
    this.rockLayer.add(sprite);
    const maxHp = junk ? 1 : intRange(Math.random, 1, 2);
    // The colour of the "?" hints at the kind: gold artifact, teal collection item, grey rubbish.
    const mark = this.add
      .text(x, y - r - 30, '?', outlinedStyle(junk ? 30 : 40, CATEGORY_STYLE[def.category].css))
      .setOrigin(0.5)
      .setScale(0);
    this.popLayer.add(mark);
    const b: EmbeddedRock = { rock: null, find: def, mark, sprite, x, y, r, hp: maxHp, maxHp, glint: null };
    this.embedded.push(b);
    this.tweens.add({ targets: sprite, y, scale, duration: 280, ease: 'Back.easeOut' });
    this.tweens.add({ targets: mark, scale: 1, duration: 300, delay: 120, ease: 'Back.easeOut' });
    this.tweens.add({ targets: mark, y: mark.y - 10, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 420 });
    this.paintCrater(x, y - r * 0.3, r * 0.8, r * 0.62);
    if (!junk) {
      sfx.collect();
      sfx.haptic(12);
      this.sparkleFx.explode(8, x, y - r * 0.5);
    }
    this.showPips(b);
  }

  /**
   * A find bursts out of the ground. Artifacts make the biggest fuss, collection items a smaller
   * one, junk just flops. Nothing here pays money: the HUD card only names what it is, and
   * artifacts are sold later from the Finds screen.
   */
  private unearthFind(b: EmbeddedRock): void {
    const { find: def, sprite } = b;
    if (!def) return;
    this.embedded = this.embedded.filter((o) => o !== b);
    if (b.mark) {
      this.tweens.killTweensOf(b.mark);
      b.mark.destroy();
    }
    state.beginActivity();
    const cat = def.category;
    const junk = cat === 'junk';
    const artifact = cat === 'artifact';
    const tier = def.tier;
    const base = (junk ? JUNK_SIZE : FIND_SIZE) / FIND_TEXTURE;
    const layerIndex = state.dig.layerIndexAtY(b.y);
    this.paintCrater(b.x, b.y - b.r * 0.1, b.r * (junk ? 1.2 : 1.5), b.r * (junk ? 1.05 : 1.3));
    this.dirtFx[layerIndex].explode(junk ? 14 : 28, b.x, b.y);
    this.dustFx[layerIndex].explode(junk ? 5 : 9, b.x, b.y - b.r * 0.5);
    if (!junk) {
      this.sparkleFx.explode((artifact ? 14 : 8) + tier * (artifact ? 6 : 3), b.x, b.y - b.r * 0.4);
      this.cameras.main.shake(artifact ? 170 + tier * 60 : 120, artifact ? 0.005 + tier * 0.0018 : 0.004);
    }
    if (artifact && tier >= 3) this.cameras.main.flash(280, 255, 244, 190);
    sprite.clearTint();
    this.rockLayer.remove(sprite);
    this.popLayer.addAt(sprite, 0);

    // The player's own reaction, shouted over the hole (not for rubbish).
    if (!junk) {
      const shout = this.add.text(b.x, b.y - 110, '!', outlinedStyle(artifact ? 64 : 48, CATEGORY_STYLE[cat].css)).setOrigin(0.5).setScale(0);
      this.popLayer.add(shout);
      this.tweens.add({ targets: shout, scale: 1.1, angle: { from: -8, to: 4 }, duration: 220, ease: 'Back.easeOut' });
      this.tweens.add({ targets: shout, y: shout.y - 50, alpha: 0, delay: 800, duration: 380, onComplete: () => shout.destroy() });
    }

    const landY = b.y - b.r * 0.2;
    this.tweens.killTweensOf(sprite);
    if (junk) {
      // A dull flop: hop, land, lie there.
      this.tweens.chain({
        targets: sprite,
        tweens: [
          { y: landY - 50, scaleX: base * 1.1, scaleY: base * 0.9, angle: sprite.angle + 40, duration: 180, ease: 'Quad.easeOut' },
          { y: landY, scale: base, angle: sprite.angle + 70, duration: 170, ease: 'Quad.easeIn' },
        ],
      });
    } else {
      this.tweens.chain({
        targets: sprite,
        tweens: [
          { scaleX: base * 1.3, scaleY: base * 0.7, duration: 70, ease: 'Quad.easeOut' },
          { y: landY - 190, scaleX: base * 1.15, scaleY: base * 1.2, angle: 360, duration: 360, ease: 'Quad.easeOut' },
          { y: landY - 170, scale: base * (artifact ? 1.35 : 1.2), angle: 372, duration: 420, yoyo: true, ease: 'Sine.easeInOut' },
        ],
      });
    }

    // Record it right away (the HUD card shows at once). Never any cash here.
    const item = state.finds.makeItem(def, Math.random, state.depositValueMult);
    state.recordFindItem(def, item);
    if (artifact) {
      sfx.surprise(tier);
      sfx.haptic(tier >= 3 ? [30, 40, 70] : 25);
    } else if (cat === 'collection') {
      sfx.surprise(Math.min(2, tier));
      sfx.haptic(15);
    } else {
      sfx.collect();
    }
    this.time.delayedCall(junk ? 450 : artifact ? 900 : 700, () => {
      this.tweens.killTweensOf(sprite);
      this.tweens.add({
        targets: sprite, scale: 0, alpha: 0, y: sprite.y - (junk ? 10 : 40), duration: 260, ease: 'Back.easeIn',
        onComplete: () => {
          sprite.destroy();
          state.endActivity();
        },
      });
    });
  }

  /** After selling frees a slot, rocks that were dug out but blocked by a full bag pop right away. */
  private tryReleaseStuckRocks(): void {
    if (state.inventory.isFull) return;
    const stuck = this.embedded.find((b) => b.hp <= 0.01);
    if (stuck && this.scene.isActive()) this.unearth(stuck);
  }

  // ---------- skills ----------

  /** A short word over the hole: BIG HOLE!, ANGRY!, CRACK!... */
  private callout(text: string, x: number, y: number, color: string): void {
    const t = this.callouts[this.calloutIndex++ % this.callouts.length];
    this.tweens.killTweensOf(t);
    t.setText(text).setColor(color).setPosition(clamp(x, this.visL + 120, this.visR - 120), y).setAlpha(1).setScale(0.4).setVisible(true);
    this.tweens.add({ targets: t, scale: 0.85, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 46, alpha: 0, delay: 650, duration: 420, onComplete: () => t.setVisible(false) });
  }

  /** Angry Shoveler: the digger snaps. */
  private onRageStart(x: number): void {
    this.callout('ANGRY!', x, state.dig.floorAt(x) - 130, '#ff6a4a');
    this.cameras.main.shake(220, 0.006);
    sfx.rage();
    this.emberFx.explode(14, this.rig.x, this.rig.y - 30);
  }

  /** The rage look: a red shovel and rising embers for as long as it lasts. */
  private updateRage(): void {
    const now = this.time.now;
    const raging = state.traits.raging(now);
    if (raging !== this.rageShown) {
      this.rageShown = raging;
      if (raging) this.shovel.setTint(0xff6a4a);
      else this.applyToolLook();
    }
    if (raging && now >= this.nextRageEmber) {
      this.nextRageEmber = now + 70;
      this.emberFx.explode(1, this.rig.x + range(Math.random, -10, 10), this.rig.y - 40);
    }
  }

  /** After Image: a ghost copy of the tool drops in a moment later and digs the same spot for free. */
  private spawnAfterimage(x: number): void {
    const E = TRAIT_EFFECTS.afterimage;
    const ghost = this.ghosts[this.ghostIndex++ % this.ghosts.length];
    const floorY = state.dig.floorAt(x);
    this.tweens.killTweensOf(ghost);
    ghost.setTexture(state.tool.textureKey).setVisible(true).setAlpha(0).setTint(0x9fe8ff).setPosition(x + 36, floorY - 120).setAngle(26);
    this.tweens.add({ targets: ghost, alpha: 0.75, duration: 140 });
    this.callout('AFTER IMAGE!', x, floorY - 150, '#9fe8ff');
    sfx.ghost();
    this.time.delayedCall(E.delayMs, () => {
      const landY = state.dig.floorAt(x) + 6;
      this.tweens.add({
        targets: ghost, x, y: landY, angle: 4, duration: state.tool.plungeMs * 1.3, ease: 'Quad.easeIn',
        onComplete: () => {
          this.impact(x, PLAIN_SWING, true);
          this.tweens.add({ targets: ghost, alpha: 0, y: ghost.y - 34, duration: 280, onComplete: () => ghost.setVisible(false) });
        },
      });
    });
  }

  /** Scrap Shot: mini projectiles leave the shovel and each dig a small hole beside the main one. */
  private fireScrapShots(x: number, count: number, step: number): void {
    const E = TRAIT_EFFECTS.scrapShot;
    const radius = state.tool.craterRadius;
    const startY = state.dig.floorAt(x) - 60;
    this.callout('SCRAP SHOT!', x, startY - 70, '#ffd36a');
    for (let i = 0; i < count; i++) {
      const shot = this.shots[this.shotIndex++ % this.shots.length];
      const lx = clamp(x + range(Math.random, -E.spread, E.spread) * radius, this.visL, this.visR);
      this.tweens.killTweensOf(shot);
      shot.setPosition(x, startY).setVisible(true).setAlpha(1).setScale(1);
      this.tweens.addCounter({
        from: 0,
        to: 1,
        delay: i * 70,
        duration: 300,
        ease: 'Quad.easeIn',
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          shot.setPosition(x + (lx - x) * t, startY + (state.dig.floorAt(lx) - startY) * t - Math.sin(Math.PI * t) * 90);
          shot.setAngle(shot.angle + 24);
        },
        onComplete: () => {
          shot.setVisible(false);
          this.miniHole(x, lx - x, step);
        },
      });
    }
  }

  /** One small crater from a projectile, dug into the bottom of the hole at x. */
  private miniHole(x: number, offset: number, step: number): void {
    const E = TRAIT_EFFECTS.scrapShot;
    const part = state.dig.miniHole(x, offset, step * E.depthSteps, state.tool.craterRadius * E.widthMult);
    this.paintCrater(part.cx, part.cy, part.rx, part.ry, 'round', false);
    const layerIndex = state.dig.layerIndexAtY(part.cy);
    this.dirtFx[layerIndex].explode(5, part.cx, state.dig.floorAt(part.cx));
    this.dustFx[layerIndex].explode(2, part.cx, state.dig.floorAt(part.cx) - 4);
    this.followFloor(state.dig.floorAt(x));
  }

  /** Hot Rock: a worthless rock turns red hot where it lies, then blows a big hole. */
  private igniteHotRock(b: EmbeddedRock): void {
    const E = TRAIT_EFFECTS.hotRock;
    this.embedded = this.embedded.filter((o) => o !== b);
    b.glint?.remove();
    state.recordFind();
    state.beginActivity();
    b.sprite.setTint(0xff7a3a);
    this.tweens.killTweensOf(b.sprite);
    this.tweens.add({ targets: b.sprite, scale: b.sprite.scale * 1.16, duration: 110, yoyo: true, repeat: Math.round(E.fuseMs / 220) });
    this.callout('HOT ROCK!', b.x, b.y - b.r - 60, '#ff8a3d');
    this.emberFx.explode(10, b.x, b.y - b.r * 0.4);
    this.time.delayedCall(E.fuseMs, () => this.detonate(b));
  }

  private detonate(b: EmbeddedRock): void {
    const E = TRAIT_EFFECTS.hotRock;
    const rock = b.rock;
    this.tweens.killTweensOf(b.sprite);
    b.sprite.destroy();
    if (rock) releaseRockTextures(this.textures, rock);
    const res = this.digAt(b.x, { depth: E.depthMult, width: E.widthMult }, false);
    this.emberFx.explode(26, b.x, b.y - b.r * 0.3);
    this.pebbleFx.explode(4, b.x, b.y);
    this.cameras.main.shake(300, 0.009);
    this.cameras.main.flash(120, 255, 170, 90);
    sfx.blast(1);
    this.ring(b.x, res.floorBefore);
    state.endActivity();
  }

  // ---------- feedback ----------

  private ring(x: number, y: number): void {
    const ring = this.rings[this.ringIndex++ % this.rings.length];
    this.tweens.killTweensOf(ring);
    ring.setPosition(x, y).setScale(0.15, 0.08).setAlpha(0.7).setVisible(true);
    this.tweens.add({ targets: ring, scaleX: 0.9, scaleY: 0.45, alpha: 0, duration: 260, ease: 'Quad.easeOut', onComplete: () => ring.setVisible(false) });
  }

  private showTired(x: number): void {
    sfx.tired();
    state.bus.emit(EVT.staminaDenied);
    this.tweens.killTweensOf(this.rig);
    this.swingEndsAt = 0;
    this.tweens.add({ targets: this.rig, x: { from: this.rig.x - 8, to: this.rig.x }, duration: 300, ease: 'Elastic.easeOut' });
    const t = this.tiredText;
    this.tweens.killTweensOf(t);
    t.setPosition(clamp(x, this.visL + 180, this.visR - 180), state.dig.floorAt(x) - 100).setAlpha(1).setScale(0.35).setVisible(true);
    this.tweens.add({ targets: t, scale: 0.5, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: t.y - 30, alpha: 0, delay: 650, duration: 400, onComplete: () => t.setVisible(false) });
  }

  private dismissHint(): void {
    const hint = this.hint;
    if (!hint) return;
    this.hint = null;
    this.tweens.killTweensOf(hint);
    this.tweens.add({ targets: hint, alpha: 0, scale: 0.6, duration: 200, onComplete: () => hint.destroy() });
  }

  /** Coming back from the workshop: the shaft is exactly as it was left. */
  private onWake(): void {
    this.holdPointer = null;
    this.gesturePointer = null;
    this.panning = false;
    this.touchHolding = false;
    this.flingV = 0;
    this.swingEndsAt = 0;
    this.input.keyboard?.resetKeys();
    this.snapCamera();
    this.tryReleaseStuckRocks();
    this.cameras.main.fadeIn(220, 30, 20, 12);
  }
}
