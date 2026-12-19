import Phaser from 'phaser';
import { DPR, fitCamera, px, py, view } from '../ui/dpr';
import { BUTTON_COLORS, PALETTE, outlinedStyle, textStyle } from '../config/Theme';
import { state } from '../core/GameState';
import { portal } from '../ads/Portal';
import { coinScale, OFFERS_CONFIG, ROULETTE_TABLE, rouletteEntryIndex, spinRoulette, type DiscountCandidate, type RouletteKind } from '../ads/AdOffers';
import { RouletteWheel } from '../ui/RouletteWheel';
import type { UiIconKey } from '../art/UiIcons';
import { offerBook } from '../ads/offerStore';
import { TOOL_DEFS } from '../data/tools';
import {
  SKILL_SECTIONS,
  TAB_COLORS,
  TOOL_SECTIONS,
  UPGRADE_SECTIONS,
  upgradePrice,
  type StoreTab,
  type ToolItem,
  type UpgradeItem,
} from '../data/store';
import { storeIconKey } from '../art/StoreArt';
import { ICON_STAR } from '../art/IconArt';
import { uiIcon } from '../art/UiIcons';
import { sfx } from '../audio/Sfx';
import { Button } from '../ui/Button';
import { formatMoney } from '../ui/MoneyCounter';

/** The card is laid out in this design space, then scaled to fit the screen. */
const CARD_W = 520;
const MIN_H = 480;
const MAX_H = 800;
const PAD = 20;
const LIST_W = CARD_W - PAD * 2;
const VIEW_TOP = 138;
const ROW_H = 92;
/** Skill rows also carry a two-line description. */
const SKILL_ROW_H = 124;
const HEADER_H = 46;

/** The picture on each kind of roulette slice. */
const ROULETTE_ICON: Record<RouletteKind, UiIconKey> = {
  coins: 'cash', stamina: 'refill', lucky: 'sparkle', tool: 'pickaxe', jackpot: 'trophy',
};

const INK = '#3b2616';
const SOFT_INK = '#7a5a3a';
const GREEN_INK = '#2a8a3a';
const RED_INK = '#b23a2a';
/** Looks greyed out but still answers a press (with a hint about what is missing). */
const NOT_YET = BUTTON_COLORS.disabled;
/** Paper colour of the rows and tiles; section colours are mixed into it. */
const PAPER = 0xf1dcb8;
const TILE = 0xfff3dc;

/** Linear blend of two 0xRRGGBB colours. */
function mix(a: number, b: number, t: number): number {
  const ch = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Button colours from one theme colour (the lip is a darker shade). */
function themed(color: number): typeof BUTTON_COLORS.green {
  return { face: color, lip: mix(color, 0x000000, 0.35), text: '#ffffff' };
}

/**
 * The store: a paper card over the paused game with two tabs. DISPLAY ONLY -
 * nothing is bought yet. Connect the game in `requestPurchase()`.
 */
export class StoreScene extends Phaser.Scene {
  private dim!: Phaser.GameObjects.Rectangle;
  private card!: Phaser.GameObjects.Container;
  private panel!: Phaser.GameObjects.Graphics;
  private list!: Phaser.GameObjects.Container;
  private listCam!: Phaser.Cameras.Scene2D.Camera;
  private scrollbar!: Phaser.GameObjects.Graphics;
  private moneyText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private tabButtons = new Map<StoreTab, Button>();
  private tab: StoreTab = 'tools';
  private cardH = MIN_H;
  private viewH = 300;
  private contentH = 0;
  private scrollY = 0;
  private dragging = false;
  private dragStartY = 0;
  private lastPointerY = 0;
  private pausedKey: string | null = null;
  private closing = false;
  /** False once the scene is shut down: an ad that finishes late must not touch dead objects. */
  private alive = false;
  private wheel: RouletteWheel | null = null;
  private spinBtn: Button | null = null;
  private spinNote: Phaser.GameObjects.Text | null = null;
  private prizeText: Phaser.GameObjects.Text | null = null;
  private countdownTimer: Phaser.Time.TimerEvent | null = null;
  private spinning = false;

  constructor() {
    super('Store');
  }

  init(): void {
    this.alive = true;
    this.tab = 'tools';
    this.scrollY = 0;
    this.dragging = false;
    this.closing = false;
    this.tabButtons = new Map();
  }

  create(): void {
    const { width: w, height: h } = view(this);

    // Freeze whatever the player was doing underneath.
    this.pausedKey = state.mode === 'dig' ? 'Dig' : 'Workshop';
    if (this.scene.isActive(this.pausedKey)) this.scene.pause(this.pausedKey);
    else this.pausedKey = null;

    this.dim = this.add.rectangle(0, 0, w, h, 0x120a04, 0).setOrigin(0, 0).setInteractive();
    this.tweens.add({ targets: this.dim, fillAlpha: 0.66, duration: 220 });

    this.card = this.add.container(0, 0);
    this.panel = this.add.graphics();
    // The scrolling list is drawn by its own camera whose viewport is the list window:
    // a cheap hardware scissor instead of a stencil mask, and it clips taps too.
    this.list = this.add.container(0, 0);
    this.listCam = this.cameras.add(0, 0, 10, 10);
    this.scrollbar = this.add.graphics();
    this.card.add([this.panel, this.scrollbar]);
    this.buildHeader();
    this.listCam.ignore([this.dim, this.card]);

    this.syncOffers();
    this.buildList();
    this.fit();

    this.card.setAlpha(0);
    this.list.setAlpha(0);
    this.tweens.add({ targets: [this.card, this.list], alpha: 1, duration: 220 });

    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.alive = false;
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
      this.resumeUnderneath();
    });

    this.input.on('wheel', (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      this.setScroll(this.scrollY + dy * 0.8);
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragging = false;
      this.dragStartY = py(p);
      this.lastPointerY = py(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      if (!this.dragging && Math.abs(py(p) - this.dragStartY) > 8) this.dragging = true;
      if (this.dragging) this.setScroll(this.scrollY - (py(p) - this.lastPointerY) / this.card.scaleY);
      this.lastPointerY = py(p);
    });
    this.dim.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
      if (!this.dragging && !this.insideCard(p)) this.close();
    });
  }

  // ---------- construction ----------

  private buildHeader(): void {
    const title = this.add.image(CARD_W / 2, 36, uiIcon('store')).setDisplaySize(44, 44).setOrigin(0.5);
    const ribbonW = title.width + 70;
    const ribbon = this.add.graphics();
    ribbon.fillStyle(0x000000, 0.25).fillRoundedRect(CARD_W / 2 - ribbonW / 2, 16, ribbonW, 52, 14);
    ribbon.fillStyle(0xff8a3d).fillRoundedRect(CARD_W / 2 - ribbonW / 2, 10, ribbonW, 52, 14);
    ribbon.fillStyle(0xffffff, 0.25).fillRoundedRect(CARD_W / 2 - ribbonW / 2 + 8, 14, ribbonW - 16, 16, 8);
    ribbon.lineStyle(3, 0x3b2616, 0.9).strokeRoundedRect(CARD_W / 2 - ribbonW / 2, 10, ribbonW, 52, 14);
    title.setY(36);

    // Read-only money display.
    const coinBase = this.textures.get('coin').getSourceImage().width || 52;
    const coin = this.add.image(PAD + 14, 30, 'coin').setScale(28.6 / coinBase);
    this.moneyText = this.add.text(PAD + 32, 30, formatMoney(state.economy.money), outlinedStyle(20, PALETTE.money)).setOrigin(0, 0.5);
    this.levelText = this.add.text(PAD + 30, 54, '', textStyle(16, SOFT_INK)).setOrigin(0, 0.5);
    const levelStar = this.add.image(PAD + 14, 54, ICON_STAR).setDisplaySize(24, 24);
    this.paintMoney();

    // Close button.
    const close = this.add.container(CARD_W - PAD - 18, 36);
    const cg = this.add.graphics();
    cg.fillStyle(0x000000, 0.25).fillCircle(0, 3, 20);
    cg.fillStyle(0xe5533d).fillCircle(0, 0, 20);
    cg.lineStyle(3, 0x3b2616, 0.9).strokeCircle(0, 0, 20);
    cg.lineStyle(5, 0xffffff).lineBetween(-7, -7, 7, 7).lineBetween(-7, 7, 7, -7);
    close.add(cg).setSize(40, 40).setInteractive({ useHandCursor: true });
    close.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      if (!this.dragging) this.close();
    });

    // The Special Offers tab exists only where ads can run (CrazyGames Full build, or the local test ad).
    const tabs: Array<{ id: StoreTab; icon: string }> = [
      { id: 'tools', icon: uiIcon('pickaxe') },
      { id: 'upgrades', icon: uiIcon('bolt') },
      { id: 'skills', icon: uiIcon('sparkle') },
    ];
    if (this.offersAvailable) tabs.push({ id: 'offers', icon: uiIcon('trophy') });
    const tabW = tabs.length > 3 ? 118 : 158;
    const tabGap = tabW + 10;
    tabs.forEach((t, i) => {
      const b = new Button(this, {
        width: tabW, height: 48, label: '', fontSize: 30, colors: themed(TAB_COLORS[t.id]), icon: t.icon,
        onClick: () => this.selectTab(t.id),
      });
      b.setPosition(CARD_W / 2 + (i - (tabs.length - 1) / 2) * tabGap, 96);
      this.tabButtons.set(t.id, b);
      this.card.add(b);
    });
    this.card.add([ribbon, title, coin, this.moneyText, levelStar, this.levelText, close]);
    this.paintTabs();
  }

  private paintMoney(): void {
    const p = state.progress.levelProgress;
    this.moneyText.setText(formatMoney(state.economy.money));
    this.levelText.setText(`${p.level}`);
  }

  /** Each tab has its own colour: bright and a little bigger when chosen, muted otherwise. */
  private paintTabs(): void {
    this.tabButtons.forEach((b, id) => {
      const active = id === this.tab;
      b.setColors(themed(active ? TAB_COLORS[id] : mix(TAB_COLORS[id], 0x9b8f82, 0.55)));
      b.setScale(active ? 1.06 : 0.94);
    });
  }

  private selectTab(tab: StoreTab): void {
    if (tab === this.tab || this.spinning) return; // a wheel that is turning keeps its tab (the prize is already paid)
    this.tab = tab;
    this.paintTabs();
    this.scrollY = 0;
    this.buildList();
    this.applyScroll();
  }

  private buildList(): void {
    this.list.removeAll(true);
    this.countdownTimer?.remove();
    this.countdownTimer = null;
    this.wheel = null;
    this.spinBtn = null;
    let y = 0;
    if (this.tab === 'offers') {
      y = this.addOffersPanel(y);
    } else if (this.tab === 'tools') {
      y = this.addRefillRow(y);
      for (const section of TOOL_SECTIONS) {
        y = this.addHeader(y, section.title, section.subtitle, section.color);
        for (const item of section.items) y = this.addToolRow(y, item, section.color);
        y += 6;
      }
    } else {
      const sections = this.tab === 'skills' ? SKILL_SECTIONS : UPGRADE_SECTIONS;
      for (const section of sections) {
        y = this.addHeader(y, section.title, section.subtitle, section.color);
        for (const item of section.items) y = this.addUpgradeRow(y, item, section.color);
        y += 6;
      }
    }
    this.contentH = Math.max(0, y);
    this.cameras.main.ignore(this.list); // new rows must not also draw on the main camera
  }

  /** Ad offers (the Special Offers tab, shop discounts, the stamina row) exist only where ads run, never inside the dream. */
  private get offersAvailable(): boolean {
    return portal.hasAds && !state.inDream;
  }

  /**
   * Fills the discount book from what the player could buy right now (called when the shop opens and after a purchase).
   * AdOffers decides what may appear: at most 1 tool, 3 upgrade and 2 skill offers, one new offer per call, 60 s quiet after an ad.
   */
  private syncOffers(): void {
    if (!this.offersAvailable) return;
    const candidates: DiscountCandidate[] = [];
    const level = state.progress.level;
    const bestPower = TOOL_DEFS[state.progress.bestToolId].power;
    for (const section of TOOL_SECTIONS) {
      for (const item of section.items) {
        if (item.placeholder || item.comingSoon || item.kind !== 'dig' || state.progress.owns(item.id)) continue;
        if (level < item.minLevel || TOOL_DEFS[item.id].power <= bestPower) continue;
        candidates.push({ id: item.id, section: 'tools', price: item.price });
      }
    }
    const addUpgrades = (sections: typeof UPGRADE_SECTIONS, kind: 'upgrades' | 'skills'): void => {
      for (const section of sections) {
        for (const item of section.items) {
          const lv = state.progress.upgradeLevel(item.id);
          if (lv >= item.maxLevel || (item.minLevel !== undefined && level < item.minLevel)) continue;
          candidates.push({ id: item.id, section: kind, price: upgradePrice(item, lv) });
        }
      }
    };
    addUpgrades(UPGRADE_SECTIONS, 'upgrades');
    addUpgrades(SKILL_SECTIONS, 'skills');
    offerBook.sync(candidates, Date.now(), Math.random);
    offerBook.save();
  }

  // ---------- Special Offers tab: the reward roulette ----------

  /**
   * One rewarded ad = one spin. The prize is decided by `spinRoulette` (a weighted pick over integer basis points) the moment the ad finishes
   * and is paid at once; the wheel only plays the animation that lands on that exact slice. Limits: 8 real minutes and once per in-game day.
   */
  private addOffersPanel(y: number): number {
    this.countdownTimer?.remove();
    this.countdownTimer = null;
    this.wheel = null;
    const BILLS: Record<string, number> = { 'coins-small': 1, 'coins-medium': 2, 'coins-large': 3, 'coins-big': 4 };
    const slices = ROULETTE_TABLE.map((e) => ({
      label: e.label,
      color: e.color,
      icon: uiIcon(ROULETTE_ICON[e.kind]),
      count: BILLS[e.id] ?? 1,
      rare: e.kind === 'tool' || e.kind === 'jackpot',
    }));
    y = this.addHeader(y, 'Lucky Wheel', '');
    // The wheel shrinks on short screens so the SPIN button and its status line are always in view without scrolling.
    // 172 = wheel margins (36) + prize line (30) + button (70) + status line (24) + a little air: the status line stays fully visible.
    const radius = Math.max(40, Math.min(140, Math.floor((this.viewH - (HEADER_H + 172)) / 2)));
    const wheel = new RouletteWheel(this, radius, slices);
    wheel.setPosition(LIST_W / 2, y + radius + 16);
    this.list.add(wheel);
    this.wheel = wheel;
    y += radius * 2 + 36;
    // The prize line sits between the wheel and the button; the status line under the button.
    this.prizeText = this.add.text(LIST_W / 2, y + 16, '', textStyle(30, GREEN_INK)).setOrigin(0.5).setVisible(false);
    this.list.add(this.prizeText);
    y += 30;

    this.spinBtn = new Button(this, {
      width: 270, height: 62, label: 'SPIN', icon: uiIcon('watch'), fontSize: 30, colors: BUTTON_COLORS.orange,
      onClick: () => this.requestSpin(),
    });
    this.spinBtn.setPosition(LIST_W / 2, y + 31);
    this.list.add(this.spinBtn);
    y += 70;
    this.spinNote = this.add.text(LIST_W / 2, y + 12, '', textStyle(18, SOFT_INK)).setOrigin(0.5);
    this.list.add(this.spinNote);
    y += 32;
    this.paintSpinState();
    this.countdownTimer = this.time.addEvent({ delay: 1000, loop: true, callback: () => this.paintSpinState() });

    // Every prize and its real chance, so the animation never hides the odds.
    y = this.addHeader(y + 4, 'Prizes and chances', '');
    const scale = coinScale(state.progress.level);
    for (const e of ROULETTE_TABLE) {
      const pct = e.weight / 100;
      const range = e.min !== undefined && e.max !== undefined
        ? e.min === e.max ? formatMoney(Math.round(e.min * scale / 5) * 5) : `${formatMoney(Math.round(e.min * scale / 5) * 5)} - ${formatMoney(Math.round(e.max * scale / 5) * 5)}`
        : '';
      const dot = this.add.graphics();
      dot.fillStyle(e.color, 1).fillCircle(10, y + 13, 8).lineStyle(2, 0x3b2616, 0.7).strokeCircle(10, y + 13, 8);
      const name = this.add.text(28, y + 13, range ? `${e.label}  ${range}` : e.id === 'tool-loan' ? 'Better tool for today' : e.id === 'lucky-sale' ? 'Next sale +50%' : e.label, textStyle(18, INK)).setOrigin(0, 0.5);
      const odds = this.add.text(LIST_W - 8, y + 13, `${pct < 1 ? pct.toFixed(2) : pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1)}%`, textStyle(18, SOFT_INK)).setOrigin(1, 0.5);
      this.list.add([dot, name, odds]);
      y += 30;
    }
    return y + 10;
  }

  /** Spin button and the line under it: ready, a countdown, or "tomorrow". */
  private paintSpinState(): void {
    if (!this.spinBtn || !this.spinNote || !this.spinBtn.active) return;
    const st = offerBook.rouletteStatus(Date.now(), state.day.day);
    const busy = this.spinning || portal.adOpen;
    const ready = st.ready && !busy && portal.rewardedReady;
    this.spinBtn.setEnabled(ready);
    this.spinBtn.setColors(st.ready ? BUTTON_COLORS.orange : NOT_YET);
    this.wheel?.setReady(st.ready);
    if (this.spinning) return;
    if (st.ready) this.spinNote.setText(portal.rewardedReady || portal.adOpen ? 'Watch a short ad for one spin' : 'Next ad in a few seconds...');
    else if (st.tomorrow && st.seconds === 0) this.spinNote.setText('Come back tomorrow for another spin');
    else {
      const m = Math.floor(st.seconds / 60);
      this.spinNote.setText(`Next spin in ${m}:${String(st.seconds % 60).padStart(2, '0')}${st.tomorrow ? ' (and a new day)' : ''}`);
    }
  }

  private requestSpin(): void {
    if (this.dragging || !this.pointerInView() || this.spinning || portal.adOpen) return;
    const st = offerBook.rouletteStatus(Date.now(), state.day.day);
    if (!st.ready) {
      sfx.denied();
      return;
    }
    if (!portal.rewarded(() => this.finishSpin(), (granted) => {
      if (this.alive) this.adSettled(granted);
      if (this.alive) this.paintSpinState();
    })) sfx.denied();
    this.paintSpinState();
  }

  /** The ad finished: decide the prize once, pay it, then let the wheel show it. */
  private finishSpin(): void {
    const now = Date.now();
    // A second callback or a spin that is no longer allowed pays nothing.
    if (!offerBook.rouletteStatus(now, state.day.day).ready) return;
    offerBook.markSpin(now, state.day.day);
    offerBook.save();
    const result = spinRoulette(Math.random, state.offerView);
    const line = state.applyRouletteResult(result);
    const index = rouletteEntryIndex(result.entry.id);
    if (!this.alive || !this.wheel) return; // the shop closed during the ad: the prize is paid, nothing to animate
    this.spinning = true;
    this.prizeText?.setVisible(false);
    this.paintSpinState();
    const wheel = this.wheel;
    void wheel.spinTo(index).then(() => {
      this.spinning = false;
      if (!this.alive || this.wheel !== wheel) return;
      const rare = result.entry.kind === 'tool' || result.entry.kind === 'jackpot';
      wheel.celebrate(rare);
      this.prizeText?.setText(line).setVisible(true).setScale(0.5);
      if (this.prizeText) this.tweens.add({ targets: this.prizeText, scale: 1, duration: 320, ease: 'Back.easeOut' });
      this.spinNote?.setText(result.entry.kind === 'tool' ? 'Your new tool works until the day ends' : '');
      this.paintMoney();
      this.paintSpinState();
    });
  }

  /** What an item costs right now: its price, or the discounted price once the discount's ad has finished. */
  private priceOf(id: string, base: number): number {
    return offerBook.priceFor(id, base);
  }

  /** A small "-15%" tag above the price button: a pressable ad offer (pending) or the green tag of a discount that is on (active). */
  private addOfferBadge(row: Phaser.GameObjects.Container, id: string): void {
    const st = this.offersAvailable ? offerBook.stateOf(id) : null;
    if (!st) return;
    const cx = LIST_W - 12 - 62;
    const label = `-${OFFERS_CONFIG.discountPct}%`;
    if (st === 'pending') {
      const b = new Button(this, { width: 124, height: 26, label, fontSize: 15, colors: BUTTON_COLORS.blue, icon: uiIcon('watch'), onClick: () => this.watchDiscount(id) });
      b.setPosition(cx, 15);
      row.add(b);
    } else {
      const g = this.add.graphics();
      g.fillStyle(0x2a8a3a, 1).fillRoundedRect(cx - 62, 2, 124, 26, 13);
      g.lineStyle(2, 0x3b2616, 0.5).strokeRoundedRect(cx - 62, 2, 124, 26, 13);
      const t = this.add.text(cx, 15, label, textStyle(15, '#ffffff')).setOrigin(0.5);
      row.add([g, t]);
    }
  }

  private hasOffer(id: string): boolean {
    return this.offersAvailable && offerBook.stateOf(id) !== null;
  }

  /** The ad of a shop discount: the discount switches on only when the SDK says the ad finished (once, however many callbacks come). */
  private watchDiscount(id: string): void {
    if (this.dragging || !this.pointerInView() || portal.adOpen) return;
    if (offerBook.stateOf(id) !== 'pending') return;
    if (!portal.rewarded(() => {
      if (!this.alive) {
        // The shop was closed during the ad: the reward still counts, there is just nothing to redraw.
        if (offerBook.activate(id, Date.now())) offerBook.save();
        return;
      }
      if (offerBook.activate(id, Date.now())) {
        offerBook.save();
        sfx.coin();
        this.refreshAll();
      }
    }, (granted) => {
      if (this.alive) this.adSettled(granted);
    })) sfx.denied();
  }

  /** "Out of stamina? Watch an ad" - a menu row only, never on the dig screen. Stamina also refills by itself. */
  private addRefillRow(y: number): number {
    if (!this.offersAvailable || state.stamina.fraction >= 1) return y;
    const g = this.add.graphics();
    g.fillStyle(0x4fb0ff, 0.18).fillRoundedRect(0, 0, LIST_W, 60, 16);
    g.lineStyle(2, 0x2a74c4, 0.5).strokeRoundedRect(0, 0, LIST_W, 60, 16);
    const icon = this.add.image(14, 30, uiIcon('refill')).setDisplaySize(26, 26).setOrigin(0, 0.5);
    const label = this.add.text(44, 30, 'Refill stamina', textStyle(26, INK)).setOrigin(0, 0.5);
    const row = this.add.container(0, y, [g, icon, label]);
    const b = new Button(this, { width: 100, height: 42, label: '', fontSize: 24, colors: BUTTON_COLORS.blue, icon: uiIcon('watch'), onClick: () => this.watchRefill() });
    b.setPosition(LIST_W - 12 - 50, 29);
    row.add(b);
    this.list.add(row);
    return y + 60 + 10;
  }

  /** After an ad that did not play: no reward. If the SDK says ads are off or blocked, the offers disappear. */
  private adSettled(granted: boolean): void {
    if (granted) return;
    sfx.denied();
    if (portal.hasAds) return;
    // Ads are not available (blocker, disabled): the ad tab and every offer disappear instead of staying dead buttons.
    this.tabButtons.get('offers')?.setVisible(false);
    if (this.tab === 'offers') this.tab = 'tools';
    this.paintTabs();
    this.buildList();
    this.applyScroll();
  }

  private watchRefill(): void {
    if (this.dragging || !this.pointerInView() || portal.adOpen) return;
    if (!portal.rewarded(() => {
      state.stamina.refill();
      if (!this.alive) return;
      sfx.coin();
      this.refreshAll();
    }, (granted) => {
      if (this.alive) this.adSettled(granted);
    })) sfx.denied();
  }

  /** A section title. With a colour it sits on a band of that colour, with the subtitle on the right when it fits. */
  private addHeader(y: number, title: string, subtitle: string, color?: number): number {
    if (color === undefined) {
      const g = this.add.graphics();
      g.lineStyle(2, 0x7a5a3a, 0.25).lineBetween(0, y + HEADER_H - 8, LIST_W, y + HEADER_H - 8);
      const t = this.add.text(4, y + 14, title, textStyle(22, INK)).setOrigin(0, 0.5);
      this.list.add([g, t]);
      return y + HEADER_H;
    }
    const bandH = HEADER_H - 10;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.15).fillRoundedRect(0, y + 3, LIST_W, bandH, 12);
    g.fillStyle(color, 1).fillRoundedRect(0, y, LIST_W, bandH, 12);
    g.fillStyle(0xffffff, 0.18).fillRoundedRect(6, y + 3, LIST_W - 12, bandH * 0.38, 8);
    g.lineStyle(2, 0x3b2616, 0.45).strokeRoundedRect(0, y, LIST_W, bandH, 12);
    const t = this.add.text(14, y + bandH / 2, title, outlinedStyle(20, '#ffffff')).setOrigin(0, 0.5);
    this.list.add([g, t]);
    if (subtitle) {
      const sub = this.add.text(LIST_W - 12, y + bandH / 2, subtitle, textStyle(14, '#ffffff')).setOrigin(1, 0.5).setAlpha(0.92);
      if (sub.width > LIST_W - t.width - 40) sub.destroy();
      else this.list.add(sub);
    }
    return y + HEADER_H;
  }

  private rowBase(y: number, item: ToolItem | UpgradeItem, faded: boolean, rowH = ROW_H, color?: number): Phaser.GameObjects.Container {
    const row = this.add.container(0, y);
    const bg = this.add.graphics();
    const h = rowH - 8;
    bg.fillStyle(0x000000, 0.12).fillRoundedRect(0, 4, LIST_W, h, 16);
    // The row takes a light wash of its section colour, with a solid stripe down the left edge.
    bg.fillStyle(color === undefined ? PAPER : mix(PAPER, color, 0.14), faded ? 0.55 : 1).fillRoundedRect(0, 0, LIST_W, h, 16);
    if (color !== undefined) bg.fillStyle(color, faded ? 0.5 : 1).fillRoundedRect(0, 0, 12, h, { tl: 16, bl: 16, tr: 0, br: 0 });
    bg.lineStyle(2, 0x3b2616, 0.22).strokeRoundedRect(0, 0, LIST_W, h, 16);
    // Icon tile, tinted with the section colour.
    const tile = 68;
    bg.fillStyle(color === undefined ? TILE : mix(TILE, color, 0.22), 1).fillRoundedRect(16, (h - tile) / 2, tile, tile, 12);
    bg.lineStyle(2, color === undefined ? 0x3b2616 : color, color === undefined ? 0.2 : 0.8).strokeRoundedRect(16, (h - tile) / 2, tile, tile, 12);
    const icon = this.add.image(16 + tile / 2, h / 2, storeIconKey(item.id));
    icon.setScale((tile - 8) / Math.max(icon.width, icon.height, 1));
    row.add([bg, icon]);
    this.list.add(row);
    return row;
  }

  private buyButton(row: Phaser.GameObjects.Container, label: string, enabled: boolean, colors: typeof BUTTON_COLORS.green, onClick: () => void, icon?: string, rowH = ROW_H, dy = 0): void {
    const b = new Button(this, { width: 124, height: 48, label, fontSize: 18, colors, onClick, icon });
    b.setPosition(LIST_W - 12 - 62, (rowH - 8) / 2 + dy).setEnabled(enabled);
    row.add(b);
  }

  private addToolRow(y: number, item: ToolItem, color?: number): number {
    const row = this.rowBase(y, item, !!item.placeholder || !!item.comingSoon, ROW_H, color);
    const textX = 96;
    const owned = state.progress.owns(item.id);
    const locked = !owned && !item.placeholder && state.progress.level < item.minLevel;
    row.add(this.add.text(textX, 12, item.name, textStyle(20, INK)).setOrigin(0, 0));
    
    const def = TOOL_DEFS[item.id];
    if (def && !item.placeholder) {
      const pickaxeIcon = this.add.image(textX, 44, uiIcon('pickaxe')).setDisplaySize(20, 20).setOrigin(0, 0.5);
      const pickaxeText = this.add.text(textX + 24, 44, `${def.power}`, textStyle(16, GREEN_INK)).setOrigin(0, 0.5);
      const stopwatchIcon = this.add.image(textX + 60, 44, uiIcon('stopwatch')).setDisplaySize(20, 20).setOrigin(0, 0.5);
      const stopwatchText = this.add.text(textX + 84, 44, `${(1000 / def.swingCooldownMs).toFixed(1)}`, textStyle(16, GREEN_INK)).setOrigin(0, 0.5);
      row.add([pickaxeIcon, pickaxeText, stopwatchIcon, stopwatchText]);
    }
    const price = this.priceOf(item.id, item.price);
    const offered = this.hasOffer(item.id);
    if (item.kind === 'scanner') {
      // What it does in two short lines: finds more, and shows pockets (the deep one: all of them, with rarity).
      const deep = item.id === 'tool-deep-scanner';
      const magIcon = this.add.image(textX, 44, uiIcon('magnifier')).setDisplaySize(20, 20).setOrigin(0, 0.5);
      const magText = this.add.text(textX + 24, 44, deep ? '+20%' : '+10%', textStyle(16, GREEN_INK)).setOrigin(0, 0.5);
      const scanIcon = this.add.image(textX + 74, 44, uiIcon('scanner')).setDisplaySize(20, 20).setOrigin(0, 0.5);
      const scanText = this.add.text(textX + 98, 44, deep ? 'all' : '1', textStyle(16, GREEN_INK)).setOrigin(0, 0.5);
      row.add([magIcon, magText, scanIcon, scanText]);
      if (deep) row.add(this.add.image(textX + 128, 44, ICON_STAR).setDisplaySize(20, 20).setOrigin(0, 0.5));
      row.add(this.add.text(textX, 64, item.blurb, textStyle(14, SOFT_INK, { wordWrap: { width: 250 } })).setOrigin(0, 0));
    }
    
    const weaker = !owned && item.kind === 'dig' && !item.placeholder && TOOL_DEFS[item.id].power <= TOOL_DEFS[state.progress.bestToolId].power;
    const onLoan = state.progress.loanToolId === item.id;
    if (onLoan) {
      row.add(this.add.text(textX + 110, 12, 'LOAN TODAY', textStyle(14, GREEN_INK)).setOrigin(0, 0));
      this.buyButton(row, '', false, BUTTON_COLORS.green, () => undefined, uiIcon('check'));
    } else if (item.comingSoon || item.placeholder) this.buyButton(row, 'Coming soon', false, NOT_YET, () => undefined);
    else if (owned) this.addUseButton(row, item);
    else if (locked) this.buyButton(row, `${item.minLevel}`, true, NOT_YET, () => this.requestPurchase(item), uiIcon('lock'));
    else if (weaker) this.buyButton(row, '', false, BUTTON_COLORS.green, () => undefined, uiIcon('cross'));
    else {
      this.buyButton(row, formatMoney(price), true, state.economy.money >= price ? BUTTON_COLORS.green : NOT_YET, () => this.requestPurchase(item), undefined, ROW_H, offered ? 10 : 0);
      if (offered) this.addOfferBadge(row, item.id);
    }
    return y + ROW_H;
  }

  /** An owned tool: the one in use shows a tick, the others can be picked again (free). Scanners are passive. */
  private addUseButton(row: Phaser.GameObjects.Container, item: ToolItem): void {
    const inUse = item.kind !== 'dig' || state.progress.equippedToolId === item.id;
    if (inUse) {
      this.buyButton(row, '', false, BUTTON_COLORS.green, () => undefined, uiIcon('check'));
    } else {
      // A prize tool on loan stays in the hands until the day ends, so the others wait.
      const free = !state.progress.loanToolId;
      this.buyButton(row, 'Use', true, free ? BUTTON_COLORS.orange : NOT_YET, () => this.useTool(item));
    }
  }

  private useTool(item: ToolItem): void {
    if (this.dragging || !this.pointerInView()) return;
    if (state.selectTool(item.id)) {
      sfx.click();
      this.refreshAll();
    } else sfx.denied();
  }

  private addUpgradeRow(y: number, item: UpgradeItem, color?: number): number {
    const skill = item.id.startsWith('trait-');
    const rowH = skill ? SKILL_ROW_H : ROW_H;
    const locked = item.minLevel !== undefined && state.progress.level < item.minLevel;
    const row = this.rowBase(y, item, locked, rowH, color);
    const textX = 96;
    const level = state.progress.upgradeLevel(item.id);
    row.add(this.add.text(textX, 8, item.name, textStyle(20, INK)).setOrigin(0, 0));
    // What one level does, then (skills) what the skill is.
    const per = this.add.text(textX, 32, item.perLevel, textStyle(14, GREEN_INK, { wordWrap: { width: 244 } })).setOrigin(0, 0);
    row.add(per);
    if (skill) {
      const about = locked ? `Needs prospector level ${item.minLevel}.` : item.blurb;
      row.add(this.add.text(textX, 32 + per.height + 2, about, textStyle(14, locked ? RED_INK : SOFT_INK, { wordWrap: { width: 244 } })).setOrigin(0, 0));
    }
    // Level pips.
    const pipY = rowH - 8 - 16;
    const pips = this.add.graphics();
    // Endless upgrades (hundreds of levels) show just the number.
    const endless = item.maxLevel > 12;
    for (let i = 0; i < (endless ? 0 : item.maxLevel); i++) {
      const filled = i < level;
      pips.fillStyle(filled ? PALETTE.gold : 0x3b2616, filled ? 1 : 0.18).fillCircle(textX + 6 + i * 17, pipY, 6);
      if (filled) pips.lineStyle(2, 0x3b2616, 0.8).strokeCircle(textX + 6 + i * 17, pipY, 6);
    }
    row.add(pips);
    row.add(this.add.text(endless ? textX : textX + item.maxLevel * 17 + 4, pipY, endless ? `${level}` : `${level}/${item.maxLevel}`, textStyle(15, SOFT_INK)).setOrigin(0, 0.5));
    if (level >= item.maxLevel) this.buyButton(row, '', false, BUTTON_COLORS.green, () => undefined, ICON_STAR, rowH);
    else if (locked) this.buyButton(row, `${item.minLevel}`, true, NOT_YET, () => this.requestPurchase(item), uiIcon('lock'), rowH);
    else {
      const price = this.priceOf(item.id, upgradePrice(item, level));
      const offered = this.hasOffer(item.id);
      this.buyButton(row, formatMoney(price), true, state.economy.money >= price ? BUTTON_COLORS.green : NOT_YET, () => this.requestPurchase(item), undefined, rowH, offered ? 10 : 0);
      if (offered) this.addOfferBadge(row, item.id);
    }
    return y + rowH;
  }

  // ---------- purchasing ----------

  /** Presses on a price button: really buys (or explains what is missing). */
  private requestPurchase(item: ToolItem | UpgradeItem): void {
    if (this.dragging || !this.pointerInView()) return;
    const isTool = 'kind' in item;
    const result = isTool ? state.buyTool(item) : state.buyUpgrade(item);
    switch (result) {
      case 'ok':
        sfx.sell();
        this.syncOffers(); // the bought item's offer is gone; a replacement can appear (after the 60 s quiet time)
        this.refreshAll();
        break;
      case 'poor':
      case 'locked':
        sfx.denied(); // the greyed price already says why
        break;
      default:
        sfx.denied();
    }
  }

  /** Money, level and every row after something changed. */
  private refreshAll(): void {
    this.paintMoney();
    this.buildList();
    this.applyScroll();
  }

  // ---------- scrolling & layout ----------

  private get maxScroll(): number {
    return Math.max(0, this.contentH - this.viewH);
  }

  private setScroll(v: number): void {
    this.scrollY = Phaser.Math.Clamp(v, 0, this.maxScroll);
    this.applyScroll();
  }

  private applyScroll(): void {
    this.scrollY = Phaser.Math.Clamp(this.scrollY, 0, this.maxScroll);
    const s = this.card.scaleX;
    this.list.setPosition(this.card.x + PAD * s, this.card.y + (VIEW_TOP - this.scrollY) * s);
    const g = this.scrollbar;
    g.clear();
    if (this.maxScroll <= 0) return;
    const trackH = this.viewH;
    const thumbH = Math.max(36, (this.viewH / this.contentH) * trackH);
    const thumbY = VIEW_TOP + (this.scrollY / this.maxScroll) * (trackH - thumbH);
    g.fillStyle(0x3b2616, 0.12).fillRoundedRect(CARD_W - 12, VIEW_TOP, 5, trackH, 2.5);
    g.fillStyle(0x3b2616, 0.5).fillRoundedRect(CARD_W - 12, thumbY, 5, thumbH, 2.5);
  }

  private fit(): void {
    const { width: w, height: h } = view(this);
    let s = Math.min(1.15, (w - 16) / CARD_W);
    let ch = (h - 16) / s;
    if (ch < MIN_H) {
      s = (h - 16) / MIN_H;
      ch = MIN_H;
    }
    this.cardH = Math.min(ch, MAX_H);
    this.viewH = this.cardH - VIEW_TOP - 54;
    this.card.setScale(s);
    this.card.setPosition((w - CARD_W * s) / 2, (h - this.cardH * s) / 2);

    const p = this.panel;
    p.clear();
    p.fillStyle(0x000000, 0.3).fillRoundedRect(4, 12, CARD_W, this.cardH - 6, 24);
    p.fillStyle(0xfff3dc).fillRoundedRect(0, 4, CARD_W, this.cardH - 8, 24);
    p.lineStyle(4, 0x3b2616, 0.9).strokeRoundedRect(0, 4, CARD_W, this.cardH - 8, 24);
    p.lineStyle(2, PALETTE.gold, 0.5).strokeRoundedRect(8, 12, CARD_W - 16, this.cardH - 24, 18);

    const vx = Math.round(this.card.x + PAD * s);
    const vy = Math.round(this.card.y + VIEW_TOP * s);
    // The viewport is in device pixels; the camera then shows CSS-pixel world coordinates from (vx, vy) at DPR zoom.
    this.listCam.setViewport(Math.round(vx * DPR), Math.round(vy * DPR), Math.round(LIST_W * s * DPR), Math.round(this.viewH * s * DPR));
    fitCamera(this.listCam);
    this.listCam.setScroll(vx, vy);
    this.list.setScale(s);
    this.applyScroll();
  }

  private onResize(): void {
    const { width: w, height: h } = view(this);
    this.dim.setSize(w, h);
    (this.dim.input?.hitArea as Phaser.Geom.Rectangle | undefined)?.setTo(0, 0, w, h);
    this.fit();
    // The wheel is sized from the free height, so it is rebuilt when the window changes (not while it spins).
    if (this.tab === 'offers' && !this.spinning) this.buildList();
  }

  private insideCard(p: Phaser.Input.Pointer): boolean {
    const s = this.card.scaleX;
    return px(p) >= this.card.x && px(p) <= this.card.x + CARD_W * s && py(p) >= this.card.y && py(p) <= this.card.y + this.cardH * s;
  }

  /** Buttons scrolled out of sight are still hit-testable; ignore their clicks. */
  private pointerInView(): boolean {
    const p = this.input.activePointer;
    const s = this.card.scaleX;
    const top = this.card.y + VIEW_TOP * s;
    return py(p) >= top && py(p) <= top + this.viewH * s;
  }

  // ---------- closing ----------

  private close(): void {
    if (this.closing) return;
    this.closing = true;
    sfx.click();
    this.tweens.add({ targets: [this.card, this.list], alpha: 0, duration: 160, ease: 'Quad.easeIn' });
    this.tweens.add({ targets: this.dim, fillAlpha: 0, duration: 180, onComplete: () => this.scene.stop() });
  }

  private resumeUnderneath(): void {
    if (this.pausedKey && this.scene.isPaused(this.pausedKey)) this.scene.resume(this.pausedKey);
    this.pausedKey = null;
  }
}
