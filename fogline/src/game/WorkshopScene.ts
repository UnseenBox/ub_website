import Phaser from 'phaser';
import { audio } from '../audio/AudioManager';
import { BUNKER_TRACK, MAX_LEVEL, TRACKS, TrackId, bunkerHealth } from '../data/workshop';
import { WEAPONS, WEAPON_ORDER, WeaponDef, weaponById } from '../data/weapons';
import {
  ATTACHMENTS, attachmentStatus, attachmentsOpen, buyAttachment, buyBunkerUpgrade, buyUpgrade, bunkerUpgradeStatus, fitAttachment,
  buyGun, fittedAttachment, gunStatus, gunsForSale, playerPower, playerWeapon, upgradeStatus, weaponLevels, weaponUnlockMission,
} from '../systems/Campaign';
import { attachmentById } from '../data/attachments';
import { gainChip } from '../ui/messages';
import { profile } from '../systems/Profile';
import { telemetry } from '../portal/telemetry';
import { SKINS, SkinId } from '../data/retention';
import { activeSkin, masteryStatus, ownedSkins, setSkin } from '../systems/Retention';
import { ITEM_ICON, icon, type IconName } from '../ui/icons';
import { BODY, C, STENCIL, box, centreRow, chip, css, meter, pushButton, row, text, type Part } from '../ui/kit';
import { backdrop } from '../rendering/Margins';
import { skinTexture } from '../rendering/SkinArt';
import { GunTile, gunPicture } from '../ui/gunTile';
import { VIEW } from './config';
import { CURRENCY } from '../ui/currency';

const BUNKER = 'bunker';
/** Left column, and where the detail column starts. */
const LIST_X = 28, X0 = 360, W = VIEW.width - X0 - 28, TOP = 96;
/** The arsenal's squares: two across, every gun and the bunker. */
const TILE = 146, TILE_GAP = 8;

const STAT_ICON: Record<TrackId, IconName> = { damage: 'skull', handling: 'bolt', magazine: 'plus', reload: 'clock' };

/** A weapon's strength on one track: bigger is better. */
function score(def: WeaponDef, track: TrackId): number {
  if (track === 'damage') return def.damage * (def.pellets ?? 1);
  if (track === 'handling') return def.fireRate;
  if (track === 'magazine') return def.magazine;
  return 1 / def.reloadTime;
}

/** How full a stat bar is: this gun against the best gun there is, with room left for upgrades. */
function barFraction(def: WeaponDef, track: TrackId): number {
  const best = Math.max(...WEAPONS.map((w) => score(w, track)));
  return Phaser.Math.Clamp(Math.sqrt(score(def, track) / best) * 0.82, 0.06, 0.94);
}

/** The stat as the player knows it, small, under its bar. */
function statValue(def: WeaponDef, track: TrackId): string {
  if (track === 'damage') return `${def.damage.toFixed(0)}${def.pellets ? ` × ${def.pellets}` : ''}`;
  if (track === 'handling') return `${def.fireRate.toFixed(1)}/s`;
  if (track === 'magazine') return `${def.magazine}`;
  return `${def.reloadTime.toFixed(2)}s`;
}

type Add = <T extends Phaser.GameObjects.GameObject>(o: T) => T;

export interface ArmoryData {
  /** The gun to open on. */
  select?: string;
  /** Opened from the title screen: BACK returns there. */
  from?: 'menu';
}

/**
 * Dot's armory: spend Supplies on guns that progress has unlocked, and on permanent weapon
 * and bunker upgrades.
 */
export class WorkshopScene extends Phaser.Scene {
  private selected = 'service';
  private dynamic: Phaser.GameObjects.GameObject[] = [];
  private tiles: GunTile[] = [];
  private msg!: Phaser.GameObjects.Text;

  constructor() {
    super('Workshop');
  }

  create(data?: ArmoryData): void {
    this.input.setDefaultCursor('default');
    this.dynamic = [];
    // It opens on the gun asked for, or on the first one waiting to be bought.
    this.selected = data?.select ?? gunsForSale(profile.get())[0] ?? 'service';
    backdrop(this, C.night);
    const home = data?.from === 'menu' ? 'Menu' : 'Map';
    const leave = (): void => { this.scene.start(home); };
    const back = pushButton(this, 0, 46, { h: 48, size: 22, icon: 'back', label: home.toUpperCase(), onClick: leave });
    back.c.x = LIST_X + back.w / 2;
    text(this, LIST_X + back.w + 20, 46, 'ARMORY', { size: 34, font: STENCIL, color: C.title }).setOrigin(0, 0.5);
    this.msg = text(this, X0 + W / 2, VIEW.height - 28, '', { size: 22, font: STENCIL, color: C.green }).setOrigin(0.5).setDepth(5);
    this.input.keyboard!.on('keydown-ESC', leave);
    this.draw();
  }

  private draw(): void {
    for (const o of this.dynamic) o.destroy();
    this.dynamic = [];
    this.tiles = [];
    const p = profile.get();
    const add: Add = (o) => {
      this.dynamic.push(o);
      return o;
    };
    const totals: Part[] = [
      chip(this, { icon: 'bolt', text: `${playerPower(p)}`, tone: 'gold', size: 20 }),
      chip(this, { icon: 'crate', iconColor: C.brass, text: `${p.supplies}`, size: 20 }),
    ];
    for (const t of totals) add(t.c);
    row(totals, VIEW.width - 28 - totals.reduce((n, t) => n + t.w, 8), 46);

    // Left: every gun as a picture (grey until it is unlocked, priced until it is bought), and the bunker.
    [...WEAPON_ORDER, BUNKER].forEach((id, i) => {
      const x = LIST_X + (i % 2) * (TILE + TILE_GAP), y = TOP + Math.floor(i / 2) * (TILE + TILE_GAP);
      const bunker = id === BUNKER;
      const gun = bunker ? null : gunStatus(p, id);
      const locked = gun?.status === 'locked';
      const onSale = gun?.status === 'ok' || gun?.status === 'supplies';
      const sel = id === this.selected;
      this.gunTile(add, x, y, TILE, bunker ? null : id, locked, i);
      add(this.add.rectangle(x, y + TILE - 30, TILE, 30, 0x000000, 0.66).setOrigin(0));
      add(text(this, x + TILE / 2, y + TILE - 15, bunker ? 'BUNKER' : weaponById(id).shortName, {
        size: 19, font: STENCIL, color: locked ? C.muted : C.text,
      }).setOrigin(0.5));
      if (bunker) add(icon(this, 'shield', x + TILE / 2, y + TILE / 2 - 12, 62, C.iconTone));
      if (locked) {
        add(icon(this, 'lock', x + 18, y + 18, 26, C.text));
      } else if (onSale) {
        const price = chip(this, { icon: 'crate', iconColor: C.brass, text: `${gun.cost}`, tone: gun.status === 'ok' ? 'gold' : 'muted', size: 18 });
        add(price.c);
        price.c.setPosition(x + TILE - price.w - 5, y + 5);
        if (gun.status === 'ok') {
          // A gun that can be bought right now calls for attention.
          const glow = add(this.add.rectangle(x + 3, y + 3, TILE - 6, TILE - 6).setOrigin(0).setStrokeStyle(3, C.brass));
          this.tweens.add({ targets: glow, alpha: 0.15, duration: 620, yoyo: true, repeat: -1 });
        }
      } else {
        const lv = bunker ? null : weaponLevels(p, id);
        const filled = lv ? Math.ceil((lv.damage + lv.handling + lv.magazine + lv.reload) / 4) : p.bunkerLevel;
        const g = add(this.add.graphics());
        g.fillStyle(0x000000, 0.6).fillRect(x + TILE - 6 - MAX_LEVEL * 11, y + 5, MAX_LEVEL * 11 + 1, 12);
        for (let k = 0; k < MAX_LEVEL; k++) {
          g.fillStyle(k < filled ? C.brass : 0x55574a, 1).fillRect(x + TILE - 4 - (MAX_LEVEL - k) * 11, y + 7, 8, 8);
        }
      }
      // The frame is also what takes the tap.
      const frame = add(this.add.rectangle(x, y, TILE, TILE, 0, 0).setOrigin(0));
      frame.setStrokeStyle(sel ? 3 : 1, sel ? C.brass : C.lineStrong);
      frame.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        audio.play('ui_click', { volume: 0.6 });
        this.selected = id;
        this.draw();
      });
    });

    if (this.selected === BUNKER) {
      this.drawBunker(add);
      return;
    }
    const { status } = gunStatus(p, this.selected);
    if (status === 'locked') this.drawLocked(this.selected, add);
    else if (status === 'owned') this.drawWeapon(this.selected, add);
    else this.drawForSale(this.selected, add);
  }

  /** A gun unlocked but not bought: its picture, what it can do, its price and BUY. */
  private drawForSale(id: string, add: Add): void {
    const p = profile.get();
    const def = weaponById(id);
    const { cost, status } = gunStatus(p, id);
    add(text(this, X0, TOP - 4, def.name.toUpperCase(), { size: 34, font: STENCIL }));
    const size = 420, y = TOP + 48;
    this.gunTile(add, X0, y, size, id, false, 8);
    add(this.add.rectangle(X0, y, size, size, 0, 0).setOrigin(0).setStrokeStyle(2, C.brass));
    const x = X0 + size + 22, w = W - size - 22;
    const about = add(text(this, x, y, def.description, { size: 16, font: BODY, color: C.soft, wrap: w }));
    const g = add(this.add.graphics());
    let row_ = y + about.height + 22;
    for (const t of TRACKS) {
      add(icon(this, STAT_ICON[t.id], x + 16, row_ + 14, 28, C.iconTone));
      meter(g, x + 44, row_ + 2, w - 44, 14, barFraction(def, t.id), C.brass);
      add(text(this, x + 44, row_ + 20, statValue(def, t.id), { size: 14, color: C.soft, bold: true }));
      row_ += 52;
    }
    const ok = status === 'ok';
    add(pushButton(this, x + w / 2, y + size - 40, {
      w, h: 74, size: 34, icon: 'crate', iconColor: ok ? C.brass : C.dim, label: `BUY  ${cost}`, tone: ok ? 'buy' : 'off', onClick: () => this.purchase(id),
    }).c);
    if (!ok) {
      add(text(this, x + w / 2, y + size - 92, `${cost - p.supplies} MORE ${CURRENCY.label} NEEDED`, { size: 19, font: STENCIL, color: C.red }).setOrigin(0.5));
    }
  }

  private purchase(id: string): void {
    const def = weaponById(id);
    let result = '';
    profile.update((d) => { result = buyGun(d, id); });
    if (result !== 'ok') {
      audio.play('deny', { volume: 0.6 });
      this.msg.setText(`NOT ENOUGH ${CURRENCY.label}`).setColor(css(C.red));
      return;
    }
    telemetry.track('buy', { item: id, supplies: profile.get().supplies, screen: 'armory' });
    audio.play('buy', { volume: 0.8 });
    audio.play(def.sound.shot, { volume: 0.8 });
    this.time.delayedCall(380, () => audio.play(def.sound.reload, { volume: 0.7 }));
    this.msg.setText(`${def.shortName} IS YOURS — IT IS IN YOUR LOADOUT`).setColor(css(C.green));
    this.selected = id;
    this.draw();
    // It flashes into the player's hands.
    const flash = this.add.rectangle(X0 + W / 2, VIEW.height / 2, W, VIEW.height, 0xfff0c0, 0.75).setBlendMode(Phaser.BlendModes.ADD).setDepth(10);
    this.tweens.add({ targets: flash, alpha: 0, duration: 420, onComplete: () => flash.destroy() });
    this.cameras.main.shake(220, 0.006);
  }

  /** A gun's square (null for the bunker's), wearing the skin the player has chosen. */
  private gunTile(add: Add, x: number, y: number, size: number, id: string | null, locked: boolean, seed: number): void {
    let gun: { id: string; source: string } | null = null;
    if (id) {
      const skin = locked ? '' : activeSkin(profile.get(), id);
      gun = { id, source: skinTexture(this, weaponById(id).viewTexture, skin) };
    }
    // The analog screen look is turned down so each gun can be made out at a glance.
    const tile = new GunTile(this, x, y, size, gun, locked, seed, 0.45);
    add(tile.c);
    this.tiles.push(tile);
  }

  /** A gun not yet unlocked: its grey picture, the mission that unlocks it and its price. */
  private drawLocked(id: string, add: Add): void {
    add(text(this, X0, TOP - 4, weaponById(id).name.toUpperCase(), { size: 34, font: STENCIL, color: C.muted }));
    const size = 440, x = X0 + (W - size) / 2, y = TOP + 50;
    this.gunTile(add, x, y, size, id, true, 8);
    add(this.add.rectangle(x, y, size, size, 0, 0).setOrigin(0).setStrokeStyle(2, C.lineStrong));
    add(icon(this, 'lock', x + 40, y + 40, 52, C.text));
    const m = weaponUnlockMission(id);
    const how = [
      chip(this, { icon: 'lock', text: m ? `WIN ACT ${m.act} · ${m.number}  ${m.name.toUpperCase()}` : 'LOCKED', tone: 'gold', size: 22 }),
      chip(this, { icon: 'crate', iconColor: C.brass, text: `THEN ${gunStatus(profile.get(), id).cost}`, tone: 'muted', size: 22 }),
    ];
    for (const part of how) add(part.c);
    centreRow(how, x + size / 2, y + size + 16 + how[0].h / 2, 10);
  }

  override update(time: number): void {
    for (const t of this.tiles) t.update(time / 1000);
  }

  /** One stat: icon, bar with the next level's gain in green, the gain as a number and the buy button. */
  private statRow(
    add: Add, y: number, o: { icon: IconName; frac: number; gain: number; gainText: string; value: string; level: number },
    cost: number | null, status: string, onBuy: () => void,
  ): void {
    const h = 74;
    add(box(this, X0, y, W, h, C.card));
    add(icon(this, o.icon, X0 + 40, y + h / 2, 40, C.iconTone));
    const mx = X0 + 82, mw = W - 82 - 300, my = y + 18;
    const g = add(this.add.graphics());
    meter(g, mx, my, mw, 20, o.frac, C.brass);
    const maxed = o.level >= MAX_LEVEL;
    if (!maxed) g.fillStyle(C.ok, 0.7).fillRect(mx + mw * o.frac, my, mw * Math.min(o.gain, 1 - o.frac), 20);
    add(text(this, mx, my + 25, o.value, { size: 15, color: C.soft, bold: true }));
    for (let k = 0; k < MAX_LEVEL; k++) {
      g.fillStyle(k < o.level ? C.brass : 0x3a3c32, 1).fillRect(mx + mw - (MAX_LEVEL - k) * 20 + 4, my + 28, 16, 8);
    }
    if (!maxed) add(text(this, X0 + W - 196, y + h / 2, o.gainText, { size: 21, color: C.ok, bold: true }).setOrigin(1, 0.5));
    const bx = X0 + W - 94;
    if (status === 'maxed' || cost === null) {
      add(icon(this, 'check', bx - 34, y + h / 2, 30, C.ok, { stroke: 2.6 }));
      add(text(this, bx + 14, y + h / 2, 'MAX', { size: 26, font: STENCIL, color: C.ok }).setOrigin(0.5));
      return;
    }
    const ok = status === 'ok';
    add(pushButton(this, bx, y + h / 2, {
      w: 162, h: 50, size: 26, icon: 'crate', iconColor: ok ? C.brass : C.dim, label: `${cost}`, tone: ok ? 'buy' : 'off', onClick: onBuy,
    }).c);
  }

  private drawWeapon(id: string, add: Add): void {
    const p = profile.get();
    const def = playerWeapon(p, id);
    const base = weaponById(id);
    const lv = weaponLevels(p, id);
    add(text(this, X0, TOP - 4, base.name.toUpperCase(), { size: 34, font: STENCIL }));

    TRACKS.forEach((t, i) => {
      const level = lv[t.id];
      const { cost, status } = upgradeStatus(p, id, t.id);
      const percent = gainChip(t.perLevel);
      const step = Math.abs(parseFloat(percent)) / 100;
      const frac = barFraction(def, t.id);
      this.statRow(add, TOP + 50 + i * 84, {
        icon: STAT_ICON[t.id], frac, gain: Math.max(0.025, frac * step), gainText: percent.replace('-', '−'), value: statValue(def, t.id), level,
      }, cost, status, () => this.buy(() => buyUpgrade(profile.get(), id, t.id), `${base.shortName} ${t.name.toUpperCase()} LV ${level + 1}`));
    });
    const y = TOP + 50 + TRACKS.length * 84 + 4;
    const locked: Part[] = [];
    const attachments = attachmentsOpen(p) || p.attachments.length > 0;
    const skins = ownedSkins(p, id);
    if (!attachments) locked.push(chip(this, { icon: 'lock', text: 'ATTACHMENT', tone: 'muted', size: 18, dashed: true }));
    if (!skins.length) {
      const { kills, next } = masteryStatus(p, id);
      locked.push(chip(this, { icon: 'lock', text: next ? `SKINS ${kills}/${next.kills}` : 'SKINS', tone: 'muted', size: 18, dashed: true }));
    }
    if (attachments) this.drawAttachment(id, add, y);
    if (skins.length) this.drawMastery(id, add, attachments ? y + 88 : y, skins);
    for (const l of locked) add(l.c);
    // Padlock chips sit under whatever rows are open.
    const lockY = y + (attachments ? 88 : 0) + (skins.length ? 72 : 0) + 22;
    row(locked, X0, Math.min(lockY, VIEW.height - 62), 12);
  }

  /** One attachment slot per weapon: buy an attachment once, fit it to any gun. */
  private drawAttachment(id: string, add: Add, y: number): void {
    const p = profile.get();
    const fitted = fittedAttachment(p, id);
    const options = ['', ...ATTACHMENTS.map((a) => a.id)];
    const gap = 10, w = Math.floor((W - gap * (options.length - 1)) / options.length), h = 78;
    options.forEach((a, i) => {
      const x = X0 + i * (w + gap);
      const st = a ? attachmentStatus(p, a) : { cost: 0, status: 'owned' as const };
      const on = (fitted ?? '') === a;
      const bg = add(box(this, x, y, w, h, on ? C.raised : C.card, on ? C.brass : C.line));
      const def = a ? attachmentById(a)! : null;
      const label = add(text(this, x + w / 2, y + 20, def ? def.name.toUpperCase() : 'NO ATTACHMENT', { size: 17, font: STENCIL, color: on ? C.gold : C.text }).setOrigin(0.5));
      if (label.width > w - 12) label.setScale((w - 12) / label.width);
      const cy = y + 54;
      if (on) add(icon(this, 'check', x + w / 2, cy, 24, C.ok, { stroke: 2.6 }));
      else if (st.status === 'owned') add(text(this, x + w / 2, cy, 'FIT', { size: 15, color: C.soft, bold: true }).setOrigin(0.5));
      else if (st.status === 'locked') add(icon(this, 'lock', x + w / 2, cy, 22, C.dim));
      else {
        const price = add(text(this, 0, cy, `${st.cost}`, { size: 17, color: st.status === 'supplies' ? C.red : C.green, bold: true }).setOrigin(0, 0.5));
        const left = x + w / 2 - (26 + price.width) / 2;
        add(icon(this, 'crate', left + 10, cy, 20, C.brass));
        price.x = left + 26;
      }
      bg.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.pickAttachment(id, a));
      bg.on('pointerover', () => {
        this.msg.setText(def ? def.text.toUpperCase() : '').setColor(css(C.soft));
      });
    });
  }

  private pickAttachment(weaponId: string, a: string): void {
    let result = '';
    profile.update((d) => {
      if (a && !d.attachments.includes(a)) {
        result = buyAttachment(d, a);
        if (result !== 'owned') return;
        result = 'bought';
      }
      fitAttachment(d, weaponId, a);
      if (!result) result = 'fitted';
    });
    if (result === 'bought' || result === 'fitted') {
      audio.play(result === 'bought' ? 'buy' : 'ui_click', { volume: 0.7 });
      this.msg.setText(a ? `${attachmentById(a)!.name.toUpperCase()} ${result === 'bought' ? 'BOUGHT AND ' : ''}FITTED` : 'ATTACHMENT REMOVED').setColor(css(C.green));
    } else {
      audio.play('deny', { volume: 0.6 });
      this.msg.setText(result === 'supplies' ? `NOT ENOUGH ${CURRENCY.label}` : 'NOT AVAILABLE YET').setColor(css(C.red));
    }
    this.draw();
  }

  /** Kills with the weapon unlock skins; pick the one it wears. */
  private drawMastery(id: string, add: Add, y: number, owned: SkinId[]): void {
    const p = profile.get();
    const { kills, next } = masteryStatus(p, id);
    add(box(this, X0, y, W, 62, C.card));
    add(icon(this, 'skull', X0 + 28, y + 31, 28, C.iconTone));
    const g = add(this.add.graphics());
    meter(g, X0 + 54, y + 16, 190, 12, next ? kills / next.kills : 1, C.brass);
    add(text(this, X0 + 54, y + 34, next ? `${kills}/${next.kills}` : `${kills}`, { size: 14, color: C.soft, bold: true }));
    const wearing = activeSkin(p, id);
    const swatches: (SkinId | '')[] = ['', ...owned];
    const w = Math.min(104, Math.floor((W - 280) / swatches.length) - 8);
    swatches.forEach((s, i) => {
      const x = X0 + W - 10 - (swatches.length - i) * (w + 8) + 8;
      const sel = s === wearing;
      const bg = add(box(this, x, y + 8, w, 46, sel ? C.raised : C.tile, sel ? C.brass : C.line));
      // The gun wearing that paint.
      add(gunPicture(this, x + w / 2, y + 24, 30, id, { source: skinTexture(this, weaponById(id).viewTexture, s) }));
      const label = add(text(this, x + w / 2, y + 44, s ? SKINS[s].name.toUpperCase() : 'FACTORY', { size: 11, color: sel ? C.gold : C.soft, bold: true }).setOrigin(0.5));
      if (label.width > w - 6) label.setScale((w - 6) / label.width);
      bg.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        audio.play('ui_click', { volume: 0.6 });
        profile.update((d) => { setSkin(d, id, s); });
        this.draw();
      });
    });
  }

  private drawBunker(add: Add): void {
    const p = profile.get();
    const name = add(text(this, X0, TOP - 4, BUNKER_TRACK.name.toUpperCase(), { size: 34, font: STENCIL }));
    add(icon(this, ITEM_ICON.reinforce, X0 + name.width + 36, TOP + 18, 34, C.iconTone));
    const level = p.bunkerLevel;
    const { cost, status } = bunkerUpgradeStatus(p);
    const full = bunkerHealth(MAX_LEVEL);
    this.statRow(add, TOP + 50, {
      icon: 'shield', frac: (bunkerHealth(level) / full) * 0.94, gain: (BUNKER_TRACK.healthPerLevel / full) * 0.94,
      gainText: gainChip(BUNKER_TRACK.perLevel), value: `${bunkerHealth(level)}`, level,
    }, cost, status, () => this.buy(() => buyBunkerUpgrade(profile.get()), `BUNKER LV ${level + 1}`));
  }

  private buy(action: () => string, label: string): void {
    let result = '';
    profile.update((d) => {
      void d;
      result = action();
    });
    if (result === 'ok') {
      telemetry.track('buy', { item: label, supplies: profile.get().supplies, screen: 'armory' });
      audio.play('buy', { volume: 0.8 });
      this.msg.setText(`${label} INSTALLED`).setColor(css(C.green));
    } else {
      audio.play('deny', { volume: 0.6 });
      this.msg.setText(result === 'supplies' ? `NOT ENOUGH ${CURRENCY.label}` : 'CANNOT UPGRADE').setColor(css(C.red));
    }
    this.draw();
  }
}
