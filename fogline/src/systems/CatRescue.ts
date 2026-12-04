// The cats in a battle: cages that appear out in the field with the waves, locks the player
// shoots open, freed cats running (and hiding) on their way to the bunker, and Snatchers
// carrying cages off into the fog. The rules are in rescueRules.ts; this draws and times them.

import Phaser from 'phaser';
import { audio } from '../audio/AudioManager';
import { depthForZ } from '../entities/Zombie';
import { project } from '../game/perspective';
import type { CageDef } from '../data/waves';
import type { RecruitId } from '../data/squad';
import type { EnemyManager } from './EnemyManager';
import type { Shootable, Shootables } from './Shootables';
import { type Cage, type RunningCat, dropCage, hitLock, settleCats, stepCat } from './rescueRules';

/** Sounds used (swapped for cat sounds once the recordings are in). */
export const CAT_SOUNDS = { lock: 'ricochet', open: 'cage_open', home: 'meow' } as const;

/** Cage height on the ground, metres. */
const CAGE_H = 2.0;
const CAT_H = 0.7;

interface CageView {
  cage: Cage;
  img: Phaser.GameObjects.Image;
  badge: Phaser.GameObjects.Image | null;
  /** A cat mark bobbing over a closed cage, so the eye finds it in the fog. */
  mark: Phaser.GameObjects.Image;
  shot: Shootable | null;
}

interface CatView {
  run: RunningCat;
  img: Phaser.GameObjects.Image;
  look: string;
  t: number;
}

interface Waiting {
  def: CageDef;
  left: number;
}

const RUN_LOOKS = ['cat_run_a', 'cat_run_b', 'cat_run_c', 'cat_run_d'];

export class CatRescue {
  private readonly cages: CageView[] = [];
  private readonly cats: CatView[] = [];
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
    for (const v of this.cages) this.layoutCage(v);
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
    v.img.setVisible(true).setTexture('cage_closed');
    v.mark.setVisible(true);
    this.addShot(v);
  }

  /** A Snatcher lifted this cage onto its back. */
  takeCage(id: number): void {
    const v = this.cages.find((c) => c.cage.id === id);
    if (!v || v.cage.state !== 'waiting') return;
    v.cage = { ...v.cage, state: 'carried' };
    v.img.setVisible(false);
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
    return { home: settleCats(this.cats.map((c) => c.run), won), taken: this.taken, recruits: [...this.recruits] };
  }

  clear(): void {
    for (const v of this.cages) {
      v.img.destroy();
      v.badge?.destroy();
      v.mark.destroy();
      if (v.shot) this.shootables.remove(v.shot);
    }
    for (const c of this.cats) c.img.destroy();
    this.cages.length = 0;
    this.cats.length = 0;
    this.waiting = [];
  }

  private place(def: CageDef): void {
    const cage: Cage = { id: this.nextId++, x: def.x, z: def.z, cats: def.cats, gold: def.gold ?? null, state: 'waiting', hits: 0 };
    const img = this.scene.add.image(0, 0, cage.gold ? 'cage_gold' : 'cage_closed').setOrigin(0.5, 1);
    const badge = cage.gold ? this.scene.add.image(0, 0, `portrait_${cage.gold}`).setOrigin(0.5, 1) : null;
    const mark = this.scene.add.image(0, 0, 'icon_cat').setTint(0xffe2a0);
    const v: CageView = { cage, img, badge, mark, shot: null };
    this.cages.push(v);
    this.addShot(v);
    this.layoutCage(v);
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
    if (!r.opened) return;
    if (v.shot) {
      v.shot.alive = false;
      this.shootables.remove(v.shot);
      v.shot = null;
    }
    v.img.setTexture('cage_open');
    v.badge?.destroy();
    v.badge = null;
    v.mark.setVisible(false);
    audio.play(CAT_SOUNDS.open, { volume: 0.8 });
    for (let i = 0; i < v.cage.cats; i++) {
      const look = RUN_LOOKS[(v.cage.id + i) % RUN_LOOKS.length];
      const img = this.scene.add.image(0, 0, look).setOrigin(0.5, 1);
      this.cats.push({ run: { x: v.cage.x + (i - (v.cage.cats - 1) / 2) * 0.45, z: v.cage.z - 0.3, hiding: false, home: false }, img, look, t: i * 0.13 });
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

  private runCats(dt: number): void {
    const threats = this.enemies.live.filter((z) => z.alive).map((z) => ({ x: z.x, z: z.z }));
    for (let i = this.cats.length - 1; i >= 0; i--) {
      const c = this.cats[i];
      if (c.t > 0) {
        c.t -= dt;
      } else {
        const was = c.run.home;
        c.run = stepCat(c.run, dt, threats);
        if (c.run.home && !was) {
          this.home++;
          this.onHome(1, this.home);
          audio.play(CAT_SOUNDS.home, { volume: 0.6 });
          this.scene.tweens.add({ targets: c.img, alpha: 0, y: c.img.y - 20, duration: 300, onComplete: () => c.img.setVisible(false) });
        }
      }
      if (c.run.home) continue;
      const p = project(c.run.x, c.run.z);
      const bob = c.run.hiding ? 0 : Math.abs(Math.sin(this.scene.time.now / 70 + i)) * 0.08 * p.ppm;
      c.img.setTexture(c.run.hiding ? 'cat_hide' : c.look).setPosition(p.sx, p.sy - bob)
        .setScale((CAT_H * p.ppm) / 96).setDepth(depthForZ(c.run.z) + 0.2);
    }
  }

  private layoutCage(v: CageView): void {
    const p = project(v.cage.x, v.cage.z);
    const s = (CAGE_H * p.ppm) / 256;
    v.img.setPosition(p.sx, p.sy).setScale(s).setDepth(depthForZ(v.cage.z));
    const top = p.sy - CAGE_H * p.ppm;
    v.badge?.setPosition(p.sx, top - 4).setScale(s * 0.55).setDepth(depthForZ(v.cage.z) + 0.1);
    // The mark stays readable however far out the cage is.
    const bob = Math.sin(this.scene.time.now / 260 + v.cage.id) * 4;
    const markY = (v.badge ? top - 4 - 256 * s * 0.55 : top) - 18 + bob;
    v.mark.setPosition(p.sx, markY).setScale(Math.max(0.38, Math.min(0.6, s * 2))).setDepth(depthForZ(v.cage.z) + 0.15);
  }
}
