// The cats in a battle: cages that appear out in the field with the waves (with cats fretting
// inside), locks the player shoots open, freed cats that spring out, meow, run, hop, hide and
// finally cheer and sit on the wall, and Snatchers carrying cages off into the fog. The rules are
// in rescueRules.ts and catActor.ts; this draws and times them.

import Phaser from 'phaser';
import { hasRealPicture } from '../rendering/CatPlaceholders';
import { ANIMS, CELL, COAT_LETTERS, type CatAnim, animKey, frameAt, frameName } from '../rendering/catAnim';
import { VIEW } from '../game/config';
import { DEPTH } from '../game/depths';
import { type Actor, LEAP_SECONDS, PERCH_SLOTS, actorAnim, newActor, stepActor } from './catActor';
import { audio } from '../audio/AudioManager';
import { depthForZ } from '../entities/Zombie';
import { project } from '../game/perspective';
import type { CageDef } from '../data/waves';
import type { RecruitId } from '../data/squad';
import type { EnemyManager } from './EnemyManager';
import type { Shootable, Shootables } from './Shootables';
import { type Cage, HOME_Z, dropCage, hitLock, settleCats } from './rescueRules';

/** Sounds used (swapped for cat sounds once the recordings are in). */
export const CAT_SOUNDS = { lock: 'ricochet', open: 'cage_open', home: 'meow' } as const;

/** Cage height on the ground, metres. */
const CAGE_H = 2.0;
/** Height of a cat's sheet cell on the ground, metres (a sitting cat fills most of it). */
const CELL_M = 1.6;
/** Where the feet are in a cell. */
const FEET = (CELL.h - 6) / CELL.h;
/** The top of the wall the rescued cats sit on, and their size there. */
const WALL_Y = VIEW.wallTop - 12;
const WALL_SCALE = 0.86;

interface CageView {
  cage: Cage;
  img: Phaser.GameObjects.Image;
  badge: Phaser.GameObjects.Image | null;
  /** A cat mark bobbing over a closed cage, so the eye finds it in the fog. */
  mark: Phaser.GameObjects.Image;
  shot: Shootable | null;
  /** The cats seen through the bars, moving. */
  inside: Phaser.GameObjects.Sprite[];
  /** Seconds the cats inside stay frightened after the lock was hit. */
  jolt: number;
  t: number;
}

interface CatView {
  actor: Actor;
  img: Phaser.GameObjects.Sprite;
  /** Where it sprang from (the cage), and a short wait so the cats do not move as one. */
  from: { x: number; z: number };
  wait: number;
  /** Seconds since it left the wall's landing spot for its place. */
  settle: number;
}

interface Waiting {
  def: CageDef;
  left: number;
}

export class CatRescue {
  private readonly cages: CageView[] = [];
  private readonly cats: CatView[] = [];
  private readonly taking = new Set<number>();
  private waiting: Waiting[] = [];
  private nextId = 1;
  /** Cats out of their cages (running, hiding or home). */
  freed = 0;
  /** Cats that reached the bunker. */
  home = 0;
  /** Cats a Snatcher ran off with. */
  taken = 0;
  /** Soldiers freed from gold cages this battle. */
  readonly recruits: RecruitId[] = [];

  /** A cage was shot open. */
  onOpen: (cage: Cage) => void = () => {};
  /** A cat reached the bunker; `total` is all home so far. */
  onHome: (count: number, total: number) => void = () => {};
  /** A gold cage was opened: its soldier is free. */
  onGold: (id: RecruitId) => void = () => {};
  /** A lock took a hit (screen position, for sparks). */
  onLockHit: (x: number, y: number) => void = () => {};
  /** A Snatcher got away with this many cats. */
  onTaken: (cats: number) => void = () => {};

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly shootables: Shootables,
    private readonly enemies: EnemyManager,
  ) {
    enemies.onEscape = (_z, id) => this.escaped(id);
    enemies.onDrop = (_z, id, x, z) => this.dropCage(id, x, z);
    enemies.onPickup = (_z, id) => this.takeCage(id);
  }

  /** The wave's cages, each appearing `at` seconds in. */
  startWave(cages: CageDef[]): void {
    for (const def of cages) this.waiting.push({ def, left: def.at });
  }

  /** Cats owed from a battle a Snatcher won: they come back in one cage. */
  addOwed(cats: number): void {
    if (cats > 0) this.waiting.push({ def: { at: 10, x: -5, z: 28, cats: Math.min(cats, 12) }, left: 10 });
  }

  update(dt: number): void {
    for (const w of this.waiting) w.left -= dt;
    const due = this.waiting.filter((w) => w.left <= 0);
    this.waiting = this.waiting.filter((w) => w.left > 0);
    for (const w of due) this.place(w.def);
    this.aimSnatchers();
    this.runCats(dt);
    for (const v of this.cages) this.layoutCage(v, dt);
  }

  /** Cages a Snatcher may take: on the ground, closed, not gold. */
  freeCages(): Cage[] {
    return this.cages.filter((v) => v.cage.state === 'waiting' && !v.cage.gold).map((v) => v.cage);
  }

  /** A Snatcher died carrying this cage: it falls where it was and can be shot open. */
  dropCage(id: number, x: number, z: number): void {
    const v = this.cages.find((c) => c.cage.id === id);
    const down = v && dropCage(v.cage, x, z);
    if (!v || !down) return;
    v.cage = down;
    v.img.setVisible(true).setTexture(this.cageTexture(v.cage));
    for (const c of v.inside) c.setVisible(true);
    v.mark.setVisible(true);
    this.addShot(v);
  }

  /** A Snatcher lifted this cage onto its back. */
  takeCage(id: number): void {
    const v = this.cages.find((c) => c.cage.id === id);
    if (!v || v.cage.state !== 'waiting') return;
    v.cage = { ...v.cage, state: 'carried' };
    v.img.setVisible(false);
    for (const c of v.inside) c.setVisible(false);
    v.mark.setVisible(false);
    if (v.shot) {
      v.shot.alive = false;
      this.shootables.remove(v.shot);
      v.shot = null;
    }
  }

  /** A Snatcher got into the fog with this cage. */
  escaped(id: number): void {
    const i = this.cages.findIndex((c) => c.cage.id === id);
    if (i < 0) return;
    const v = this.cages[i];
    this.taken += v.cage.cats;
    this.onTaken(v.cage.cats);
    v.img.destroy();
    v.badge?.destroy();
    v.mark.destroy();
    for (const c of v.inside) c.destroy();
    this.cages.splice(i, 1);
  }

  /**
   * The battle is over. Every freed cat counts, home or not. On a win an unopened gold cage is
   * opened too (the field is ours), so its soldier joins; other closed cages stay where they are.
   */
  finish(won: boolean): { home: number; taken: number; recruits: RecruitId[] } {
    if (won) {
      for (const v of this.cages) {
        const gold = v.cage.gold;
        if (gold && v.cage.state !== 'open' && !this.recruits.includes(gold)) this.recruits.push(gold);
      }
    }
    return { home: settleCats(this.cats.map((c) => c.actor.run), won), taken: this.taken, recruits: [...this.recruits] };
  }

  clear(): void {
    for (const v of this.cages) {
      v.img.destroy();
      v.badge?.destroy();
      v.mark.destroy();
      for (const c of v.inside) c.destroy();
      if (v.shot) this.shootables.remove(v.shot);
    }
    for (const c of this.cats) c.img.destroy();
    this.cages.length = 0;
    this.cats.length = 0;
    this.taking.clear();
    this.waiting = [];
  }

  private place(def: CageDef): void {
    const cage: Cage = { id: this.nextId++, x: def.x, z: def.z, cats: def.cats, gold: def.gold ?? null, state: 'waiting', hits: 0 };
    const img = this.scene.add.image(0, 0, this.cageTexture(cage)).setOrigin(0.5, 1);
    // Cats fretting behind the bars (unless a supplied cage picture already shows them).
    const inside = this.cageTexture(cage).startsWith('cage_bars')
      ? [0, 1].slice(0, Math.min(2, cage.cats)).map((i) => this.scene.add.sprite(0, 0, animKey(COAT_LETTERS[(cage.id + i) % 4]), frameName('sit', 0)).setOrigin(0.5, FEET))
      : [];
    const badge = cage.gold ? this.scene.add.image(0, 0, `portrait_${cage.gold}`).setOrigin(0.5, 1) : null;
    const mark = this.scene.add.image(0, 0, 'icon_cat').setTint(0xffe2a0);
    const v: CageView = { cage, img, badge, mark, shot: null, inside, jolt: 0, t: cage.id };
    this.cages.push(v);
    this.addShot(v);
    this.layoutCage(v, 0);
    // It lands with a thud of dust so the eye goes to it.
    img.setAlpha(0);
    this.scene.tweens.add({ targets: img, alpha: 1, duration: 350 });
  }

  private addShot(v: CageView): void {
    const shot: Shootable = {
      x: v.cage.x, z: v.cage.z, widthM: 1.8, heightM: CAGE_H, alive: true,
      onHit: () => this.hit(v),
    };
    v.shot = this.shootables.add(shot);
  }

  private hit(v: CageView): void {
    const r = hitLock(v.cage);
    v.cage = r.cage;
    const p = project(v.cage.x, v.cage.z);
    this.onLockHit(p.sx, p.sy - CAGE_H * p.ppm * 0.45);
    audio.play(CAT_SOUNDS.lock, { volume: 0.5 });
    v.jolt = 0.7;
    if (!r.opened) return;
    if (v.shot) {
      v.shot.alive = false;
      this.shootables.remove(v.shot);
      v.shot = null;
    }
    v.img.setTexture('cage_open');
    for (const c of v.inside) c.destroy();
    v.inside = [];
    v.badge?.destroy();
    v.badge = null;
    v.mark.setVisible(false);
    audio.play(CAT_SOUNDS.open, { volume: 0.8 });
    for (let i = 0; i < v.cage.cats; i++) {
      const letter = COAT_LETTERS[(v.cage.id + i) % COAT_LETTERS.length];
      const img = this.scene.add.sprite(0, 0, animKey(letter), frameName('leap', 0)).setOrigin(0.5, FEET).setVisible(false);
      const run = { x: v.cage.x + (i - (v.cage.cats - 1) / 2) * 0.6, z: v.cage.z - 0.9 - (i % 2) * 0.5, hiding: false, home: false };
      this.cats.push({ actor: newActor(run, v.cage.id * 7 + i), img, from: { x: v.cage.x, z: v.cage.z }, wait: i * 0.16, settle: 0 });
    }
    this.freed += v.cage.cats;
    if (v.cage.gold && !this.recruits.includes(v.cage.gold)) {
      this.recruits.push(v.cage.gold);
      this.onGold(v.cage.gold);
    }
    this.onOpen(v.cage);
    // The open cage fades away after a moment.
    this.scene.tweens.add({ targets: v.img, alpha: 0, delay: 2500, duration: 800 });
  }

  /** Each hunting Snatcher goes for the nearest cage no other Snatcher is after. */
  private aimSnatchers(): void {
    const claimed = new Set<number>();
    const hunters = this.enemies.live.filter((z) => z.alive && z.carry && z.carry.phase === 'seek');
    for (const z of this.enemies.live) if (z.carryTarget && z.alive) claimed.add(z.carryTarget.id);
    for (const z of hunters) {
      const target = z.carryTarget;
      const still = target && this.cages.some((v) => v.cage.id === target.id && v.cage.state === 'waiting');
      if (still) continue;
      if (target) claimed.delete(target.id);
      const options = this.freeCages().filter((c) => !claimed.has(c.id) && c.z <= z.z);
      options.sort((a, b) => Math.hypot(a.x - z.x, a.z - z.z) - Math.hypot(b.x - z.x, b.z - z.z));
      const pick = options[0] ?? null;
      if (pick) claimed.add(pick.id);
      if (pick || target) z.aimAtCage(pick ? { id: pick.id, x: pick.x, z: pick.z } : null);
    }
  }

  /** The cage picture: the drawn bars with live cats behind them, unless a supplied picture exists. */
  private cageTexture(cage: Cage): string {
    const real = cage.gold ? 'cage_gold' : 'cage_closed';
    return hasRealPicture(this.scene.textures, real) ? real : cage.gold ? 'cage_bars_gold' : 'cage_bars';
  }

  private takeSlot = (): number | null => {
    for (let i = 0; i < PERCH_SLOTS.length; i++) {
      if (!this.taking.has(i)) {
        this.taking.add(i);
        return i;
      }
    }
    return null;
  };

  private runCats(dt: number): void {
    const threats = this.enemies.live.filter((z) => z.alive).map((z) => ({ x: z.x, z: z.z }));
    const wall = threats.filter((m) => m.z < 7);
    for (const c of this.cats) {
      if (c.wait > 0) {
        c.wait -= dt;
        continue;
      }
      const before = c.actor.mood;
      c.actor = stepActor(c.actor, dt, threats, this.takeSlot);
      const a = c.actor;
      if (a.mood === 'cheer' && before !== 'cheer') {
        this.home++;
        this.onHome(1, this.home);
        audio.play(CAT_SOUNDS.home, { volume: 0.6 });
      }
      if (a.mood === 'gone' && before !== 'gone') {
        this.scene.tweens.add({ targets: c.img, alpha: 0, duration: 500, onComplete: () => c.img.setVisible(false) });
        continue;
      }
      if (a.mood === 'gone') continue;
      // A cat on the wall arches at a monster below it.
      const frightened = a.mood === 'perch' && wall.length > 0;
      const show = frightened ? { anim: 'scared' as CatAnim, t: a.t } : actorAnim(a, threats);
      // They fade while a monster is at the wire, so it is never hidden behind them.
      c.img.setAlpha(frightened ? 0.45 : 1);
      c.img.setVisible(true).setFrame(frameName(show.anim, Math.min(ANIMS[show.anim].frames - 1, frameAt(show.anim, show.t))));
      this.placeCat(c, dt);
    }
  }

  /** Puts a cat on screen: in the field by its distance, or up on the wall once home. */
  private placeCat(c: CatView, dt: number): void {
    const a = c.actor;
    const landX = VIEW.centerX - 150 + (a.seed % 6) * 34;
    if (a.mood === 'cheer') {
      c.img.setPosition(landX, WALL_Y).setScale(WALL_SCALE).setFlipX(false).setDepth(DEPTH.parapet + 2);
      return;
    }
    if (a.mood === 'perch' && a.slot !== null) {
      // A hop along the wall from where it landed to its place.
      c.settle = Math.min(1, c.settle + dt / 0.5);
      const k = c.settle;
      const x = landX + (PERCH_SLOTS[a.slot] - landX) * k;
      c.img.setPosition(x, WALL_Y - Math.sin(k * Math.PI) * 40).setScale(WALL_SCALE)
        .setFlipX(k < 1 ? PERCH_SLOTS[a.slot] < landX : PERCH_SLOTS[a.slot] > VIEW.centerX).setDepth(DEPTH.parapet + 2);
      return;
    }
    // In the field: leaping out of the cage on an arc, then on the ground.
    const k = a.mood === 'leap' ? Math.min(1, a.t / LEAP_SECONDS) : 1;
    const x = c.from.x + (a.run.x - c.from.x) * k, z = c.from.z + (a.run.z - c.from.z) * k;
    const p = project(x, Math.max(HOME_Z, z));
    const lift = a.mood === 'leap' ? Math.sin(k * Math.PI) * 0.9 * p.ppm : 0;
    c.img.setPosition(p.sx, p.sy - lift).setScale((CELL_M * p.ppm) / CELL.h).setFlipX(a.run.x > 0.3).setDepth(depthForZ(a.run.z) + 0.2);
  }

  private layoutCage(v: CageView, dt: number): void {
    const p = project(v.cage.x, v.cage.z);
    const s = (CAGE_H * p.ppm) / 256;
    v.img.setPosition(p.sx, p.sy).setScale(s).setDepth(depthForZ(v.cage.z));
    // The cats inside shift about, meow, and shrink from a bullet on the lock.
    v.t += dt;
    v.jolt = Math.max(0, v.jolt - dt);
    v.inside.forEach((c, i) => {
      const turn = (v.t + i * 1.9) % 5;
      const anim: CatAnim = v.jolt > 0 ? 'scared' : turn < 2.6 ? 'sit' : turn < 3.6 ? 'meow' : turn < 4.4 ? 'hide' : 'lick';
      c.setFrame(frameName(anim, frameAt(anim, v.t + i * 0.4)));
      const shake = v.jolt > 0 ? Math.sin(v.t * 60 + i) * 3 * s : 0;
      c.setPosition(p.sx + (i ? 46 : -46) * s + shake, p.sy - 12 * s).setScale(s * 1.35).setFlipX(i === 1)
        .setDepth(depthForZ(v.cage.z) - 0.05);
    });
    const top = p.sy - CAGE_H * p.ppm;
    v.badge?.setPosition(p.sx, top - 4).setScale(s * 0.55).setDepth(depthForZ(v.cage.z) + 0.1);
    // The mark stays readable however far out the cage is.
    const bob = Math.sin(this.scene.time.now / 260 + v.cage.id) * 4;
    const markY = (v.badge ? top - 4 - 256 * s * 0.55 : top) - 18 + bob;
    v.mark.setPosition(p.sx, markY).setScale(Math.max(0.38, Math.min(0.6, s * 2))).setDepth(depthForZ(v.cage.z) + 0.15);
  }
}
