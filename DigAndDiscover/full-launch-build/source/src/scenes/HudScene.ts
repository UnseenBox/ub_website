import Phaser from 'phaser';
import { settings } from '../core/settings';
import { UPDATE } from '../data/updates';
import { WEATHER } from '../systems/WeatherSystem';
import { px, py, view } from '../ui/dpr';
import { ToolBelt } from '../ui/ToolBelt';
import { GAME_CONFIG } from '../config/GameConfig';
import { FEATURES } from '../config/features';
import { BUTTON_COLORS, PALETTE, outlinedStyle } from '../config/Theme';
import { EVT, state, subscribe } from '../core/GameState';
import type { DaySummary } from '../core/GameState';
import type { GameMode, Rock } from '../core/types';
import { iconScale, rockKeys } from '../art/RockArt';
import { sfx } from '../audio/Sfx';
import { Button } from '../ui/Button';
import { InventorySlot } from '../ui/InventorySlot';
import { DepthGauge } from '../ui/DepthGauge';
import { ICON_SAW, ICON_STAR } from '../art/IconArt';
import { uiIcon } from '../art/UiIcons';
import { GoalPill } from '../ui/GoalPill';
import { DailyGoalChip } from '../ui/DailyGoalChip';
import { ClockPill } from '../ui/ClockPill';
import { FindCard } from '../ui/FindCard';
import type { FindDef } from '../data/finds';
import type { FindItem } from '../systems/FindSystem';
import { portal } from '../ads/Portal';
import { computeLayout, slotCenter, type Layout } from '../ui/layout';
import { MoneyCounter, formatMoney } from '../ui/MoneyCounter';
import { StaminaBar } from '../ui/StaminaBar';
import { Toast } from '../ui/Toast';
import { dailyGoalText, type DailyGoal } from '../data/dailyGoals';

const COIN_POOL = 14;
const FLOAT_POOL = 4;
const CLOSING_BANNER_DURATION = 1100;

/**
 * Always-on overlay: money, stats, mute, stamina, bag and the main action
 * button. Also owns scene switching between the dig site and the workshop.
 */
export class HudScene extends Phaser.Scene {
  private L!: Layout;
  private tray!: Phaser.GameObjects.Graphics;
  private stamina!: StaminaBar;
  private slots: InventorySlot[] = [];
  private action!: Button;
  private money!: MoneyCounter;
  private mute!: Phaser.GameObjects.Container;
  private storeBtn!: Phaser.GameObjects.Container;
  private storeIcon!: Phaser.GameObjects.Graphics;
  private storeDeal = false;
  private iconR = 20;
  private goalPill!: GoalPill;
  // daily goals: chip sits beside (or below) the level goal pill.
  private dailyChip: DailyGoalChip | null = null;
  private dailyChipEdge = 14;
  private quiet = false;
  private clockPill!: ClockPill;
  private clockStacked = false;
  private ledgerBtn!: Phaser.GameObjects.Container;
  private ledgerBg!: Phaser.GameObjects.Graphics;
  private ledgerIcon!: Phaser.GameObjects.Image;
  private ledgerBadge!: Phaser.GameObjects.Graphics;
  // debt reminder (retention update)
  private ledgerDays: Phaser.GameObjects.Text | null = null;
  private tutorialLocked: boolean | null = null;
  private ledgerExt = 0;
  private noticeShown = new Set<string>();
  private ledgerSize = 44;
  private findCard!: FindCard;
  private collectBtn!: Phaser.GameObjects.Container;
  private collectBg!: Phaser.GameObjects.Graphics;
  private collectIcon!: Phaser.GameObjects.Image;
  private collectCount!: Phaser.GameObjects.Text;
  private userActed = false;
  private lastRelocateCard = -1e9;
  private banner: Phaser.GameObjects.Container | null = null;
  private belt!: ToolBelt;
  private muteIcon!: Phaser.GameObjects.Graphics;
  private gearImg!: Phaser.GameObjects.Image;
  private muteBadge!: Phaser.GameObjects.Graphics;
  private toast!: Toast;
  private depthGauge!: DepthGauge;
  private coins: Phaser.GameObjects.Image[] = [];
  private floats: Phaser.GameObjects.Text[] = [];
  private floatIndex = 0;
  private readonly incoming = new Set<string>();
  /** Rocks currently sitting on any of the cutting machines (one to four with Extra Saws). */
  private benchRockIds = new Set<string>();
  private switching = false;
  private closingBanner: Phaser.GameObjects.Container | null = null;
  private closingBannerTween: Phaser.Tweens.Tween | null = null;

  constructor() {
    super('Hud');
  }

  create(): void {
    this.slots = [];
    this.coins = [];
    this.floats = [];
    this.incoming.clear();

    this.tray = this.add.graphics();
    this.stamina = new StaminaBar(this);
    this.growSlots();
    this.action = new Button(this, {
      width: 220, height: 56, label: '', fontSize: 22, colors: BUTTON_COLORS.orange,
      onClick: () => this.onAction(),
    });
    this.money = new MoneyCounter(this, state.economy.money);
    ClockPill.createSunTexture(this.textures);
    this.clockPill = new ClockPill(this);
    this.buildMuteButton();
    this.buildStoreButton();
    this.buildCollectionButton();
    this.findCard = new FindCard(this);
    this.toast = new Toast(this);
    this.switching = false;
    this.buildLedgerButton();
    this.noticeShown = new Set<string>();

    this.depthGauge = new DepthGauge(this);
    this.belt = new ToolBelt(this, (id) => this.pickBeltTool(id));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.storeOpen) this.belt.press(px(p), py(p));
    });
    this.goalPill = new GoalPill(this, () => this.openGoals());
    // daily goals: compact chip that opens the same card.
    if (FEATURES.v2) this.dailyChip = new DailyGoalChip(this, () => this.openGoals());

    for (let i = 0; i < COIN_POOL; i++) this.coins.push(this.add.image(0, 0, 'coin').setVisible(false).setDepth(20));
    for (let i = 0; i < FLOAT_POOL; i++) {
      this.floats.push(this.add.text(0, 0, '', outlinedStyle(30, PALETTE.money)).setOrigin(0.5).setVisible(false).setDepth(21));
    }

    subscribe(this, EVT.inventoryChanged, () => this.refresh());
    subscribe(this, EVT.capacityChanged, () => this.onBagGrew());
    subscribe(this, EVT.modeChanged, () => this.refresh());
    subscribe(this, EVT.busyChanged, () => this.refresh());
    subscribe(this, EVT.rockCollected, (rock: Rock, x: number, y: number, scale: number) => this.flyRockToBag(rock, x, y, scale));
    subscribe(this, EVT.placedChanged, (ids: string[]) => {
      this.benchRockIds = new Set(ids);
      this.refreshSlots();
    });
    subscribe(this, EVT.sale, (amount: number, x: number, y: number, tier: number) => this.celebrateSale(amount, x, y, tier));
    subscribe(this, EVT.toast, (message: string) => this.say(message));
    subscribe(this, EVT.staminaDenied, () => this.stamina.denied());
    subscribe(this, EVT.dayPhaseChanged, (phase: string) => this.onDayPhaseChanged(phase));
    subscribe(this, EVT.daySummary, (summary: DaySummary) => this.onDaySummary(summary));
    subscribe(this, EVT.dayStarted, (day: number) => this.onDayStarted(day));
    subscribe(this, EVT.layerEntered, (layerIndex: number) => this.onLayerEntered(layerIndex));
    subscribe(this, EVT.progressChanged, () => {
      this.goalPill.refresh();
      this.updateStoreDeal();
    });
    subscribe(this, EVT.moneyChanged, (money: number, _delta: number, earned: boolean) => {
      // Sales count up with the flying coins; rewards and purchases tick right away.
      if (!earned) this.money.countTo(money, 0, 450);
      this.updateStoreDeal();
    });
    subscribe(this, EVT.findFound, (def: FindDef, item: FindItem, first: boolean) => {
      if (state.inDream) return; // no find cards (with their stars) in the dream
      this.findCard.show(def, item, first, this.L.w - 24);
      this.drawCollectionButton(this.iconR);
    });
    subscribe(this, EVT.bedrock, () => this.offerRelocation());
    subscribe(this, EVT.relocated, (deposit: number) => {
      this.goalPill.refresh();
      this.time.delayedCall(1000, () => {
        sfx.newDay();
        this.showCenterBanner(`${deposit}`, '', uiIcon('flag'));
      });
    });
    subscribe(this, EVT.levelUp, (level: number, bonus: number) => this.onLevelUp(level, bonus));
    subscribe(this, EVT.goalDone, (goal: { cash: number; xp: number }) => {
      this.say(goal.cash > 0 ? `+${formatMoney(goal.cash)}` : `+${goal.xp}`, 1800, goal.cash > 0 ? uiIcon('cash') : uiIcon('sparkle'));
      this.goalPill.bump();
      sfx.coin();
    });
    // daily goals: progress ticks and payouts.
    subscribe(this, EVT.dailyGoalsChanged, () => this.dailyChip?.refresh());
    subscribe(this, EVT.dailyGoalDone, (goal: DailyGoal | null, bonus?: number) => {
      if (goal) this.say(`+${formatMoney(goal.cash)} · ${dailyGoalText(goal)}`, 1800, uiIcon('cash'));
      else this.say(`All daily goals! +${formatMoney(bonus ?? 0)}`, 2000, uiIcon('trophy'));
      this.dailyChip?.bump();
      sfx.coin();
    });
    subscribe(this, EVT.financeChanged, () => this.drawLedgerButton());
    subscribe(this, EVT.gameOver, () => this.onGameOver());
    subscribe(this, EVT.runReset, () => this.onRunReset());
    // debt reminder: the first card shortly after the scene is up
    this.time.delayedCall(900, () => this.maybeShowWhatsNew());
    // Loading into a rainy, snowy or hot day: say so once the first cards are out of the way.
    this.time.delayedCall(4200, () => {
      const w = state.weather.current;
      if (w === 'sunny' || state.inDream || this.storeOpen) return;
      this.say(`${WEATHER[w].label}: ${WEATHER[w].line}`, 2600, uiIcon(WEATHER[w].icon));
    });
    if (FEATURES.v2) this.time.delayedCall(1200, () => this.maybeShowDebtNotice());
    this.input.once('pointerdown', () => (this.userActed = true));
    this.input.keyboard?.once('keydown', () => (this.userActed = true));

    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this));

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-ENTER', () => this.handleEnterKey());
      kb.on('keydown-M', () => this.toggleMute());
      kb.on('keydown-Q', () => {
        const next = this.belt.nextTool(state.progress.equippedToolId);
        if (next) this.pickBeltTool(next);
      });
      kb.on('keydown-S', () => this.openStore());
      kb.on('keydown-G', () => this.openGoals());
      kb.on('keydown-C', () => this.openCollection());
      kb.on('keydown-L', () => this.openLedger());
      kb.on('keydown', (e: KeyboardEvent) => {
        if (this.storeOpen) return;
        const n = Number(e.key);
        if (n >= 1 && n <= this.slots.length) this.onSlotPressed(n - 1);
      });
    }

    this.onResize();
    this.refresh();
    this.storeDeal = state.storeHasDeal;
    this.drawStoreIcon(this.iconR);
  }

  /** A card or pop-up is up (store, goals, bank reminder...): the world and the day clock hold still, gameplayStop() is sent. */
  private get storeOpen(): boolean {
    return (
      this.scene.isActive('Store') || this.scene.isActive('Goals') || this.scene.isActive('Collection') ||
      this.scene.isActive('Relocate') || this.scene.isActive('Ledger') || this.scene.isActive('GameOver') ||
      // Pop-up cards (the bank reminder, Start over): CrazyGames wants gameplayStop() while they are up.
      this.scene.isActive('DebtNotice') || this.scene.isActive('Reset') ||
      this.scene.isActive('Settings') || this.scene.isActive('WhatsNew')
    );
  }

  private handleEnterKey(): void {
    if (this.storeOpen) return;
    if ((state.mode === 'dig' && state.canWork) || (state.mode === 'workshop' && !state.busy)) {
      this.action.trigger();
    }
  }

  update(_time: number, delta: number): void {
    // Clamp so a long frame (e.g. returning to the tab) never jumps stamina.
    const dt = Math.min(delta, 100);
    const frozen = this.storeOpen || portal.adOpen; // shopping and ads are free time
    if (!frozen) state.tick(dt);
    // gameplayStart/Stop are NOT sent for ads: the CrazyGames SDK handles that itself (QA: "no need to call gameplay events during ads").
    portal.setPlaying(this.userActed && state.canWork && !this.storeOpen && !this.scene.isActive('EndOfDay'));
    this.clockPill.setTime(state.day.clock.progress, state.day.clock.label, state.day.day);
    const wk = state.inDream ? 'sunny' : state.weather.current;
    this.clockPill.setWeatherIcon(wk === 'sunny' ? null : uiIcon(WEATHER[wk].icon));
    if (!this.clockStacked) this.clockPill.setMinLeft(this.money.rightEdge + 10);
    const s = state.stamina;
    this.stamina.setValue(s.value, s.max, s.isRegenerating, dt);

    this.depthGauge.tick(dt);
    this.forceWorkshopTrip();
    if (this.game.loop.frame % 10 === 0) this.syncBelt();
  }

  // ---------- tool belt ----------

  private syncBelt(): void {
    const show = state.mode === 'dig' && !state.inDream && !this.switching;
    const tools = show ? state.beltTools : [];
    this.belt.sync(tools.length >= 2 ? tools : [], state.progress.equippedToolId, !!state.progress.loanToolId);
  }

  private pickBeltTool(id: string): void {
    if (this.storeOpen || state.mode !== 'dig') return;
    if (state.useBeltTool(id)) sfx.click();
    else sfx.denied(); // a prize tool on loan stays in the hands today
    this.syncBelt();
  }

  /** The dig site asks before it reacts to a press: presses on the belt are the belt's. */
  beltHits(x: number, y: number): boolean {
    return this.belt?.hits(x, y) ?? false;
  }

  /**
   * After closing time any rock still in the bag has to be cut and sold. Once the
   * running animations are done, the player is walked to the workshop to do it.
   */
  private forceWorkshopTrip(): void {
    if (state.day.phase !== 'closing' || state.mode !== 'dig' || this.switching) return;
    if (state.rocksLeft === 0 || state.somethingRunning || this.incoming.size > 0) return;
    if (state.day.closingElapsedMs < GAME_CONFIG.day.closingTripDelayMs) return;
    this.switchMode('workshop');
  }

  // ---------- layout ----------

  /** One slot object per bag slot; the bag can grow with the Bigger Bag upgrade. */
  private growSlots(): void {
    for (let i = this.slots.length; i < state.inventory.capacity; i++) {
      this.slots.push(new InventorySlot(this, () => this.onSlotPressed(i)));
    }
  }

  private onBagGrew(): void {
    this.growSlots();
    this.onResize();
    this.refreshSlots();
  }

  private onResize(): void {
    const L = (this.L = computeLayout(view(this).width, view(this).height, state.inventory.capacity));
    const t = L.tray;
    this.tray.clear();
    this.tray.fillStyle(0x000000, 0.18).fillRoundedRect(t.x, t.y - 4, t.w, t.h, 24);
    this.tray.fillStyle(PALETTE.tray, 0.88).fillRoundedRect(t.x, t.y, t.w, t.h, 24);
    this.tray.lineStyle(2, 0xffffff, 0.08).strokeRoundedRect(t.x, t.y, t.w, t.h, 24);

    this.stamina.layout(L.stamina.x, L.stamina.y, L.stamina.w, L.stamina.h);
    const pillW = L.compact ? Math.min(L.w * 0.62, 270) : 300;
    const goalH = L.compact ? 44 : 50;
    // Phone workshop: the level bar and the daily-goal chip are not needed there, so they step aside and the
    // machines get the room. They are back as soon as the player returns to the dig site.
    this.quiet = this.wantQuiet(L.compact || L.short || L.h < 600);
    this.goalPill.setVisible(!this.quiet);
    // The bank countdown also steps aside in the workshop on small screens (it only crowds the machines); it is back on the dig screen.
    this.ledgerBtn.setVisible(!this.quiet);
    if (this.dailyChip) this.dailyChip.quiet = this.quiet;
    this.goalPill.layout(14 + pillW / 2, L.topH + 8 + goalH / 2, pillW, goalH);
    // daily goals: wide screens tuck the chip right of the goal pill; narrow
    // screens give it its own short row, with the clock moved along it.
    this.dailyChipEdge = 14;
    if (this.dailyChip) {
      if (L.compact) {
        const chipW = Math.min(120, Math.round(L.w * 0.3));
        const chipH = Math.max(34, Math.round(goalH * 0.78));
        const goalBottom = L.topH + 8 + goalH;
        this.dailyChip.layout(14 + chipW / 2, goalBottom + 6 + chipH / 2, chipW, chipH);
        this.dailyChipEdge = 14 + chipW + 8;
      } else {
        const chipW = 128;
        this.dailyChip.layout(14 + pillW + 8 + chipW / 2, L.topH + 8 + goalH / 2, chipW, goalH);
      }
    }
    this.slots.forEach((slot, i) => {
      const c = slotCenter(L, i);
      slot.setPosition(c.x, c.y);
      slot.resizeSlot(L.slotSize);
    });
    const b = L.button;
    this.action.setPosition(b.x + b.w / 2, b.y + b.h / 2).resize(b.w, b.h, Math.round(b.h * 0.4));

    const pillH = Math.round(L.topH * 0.62);
    // The money pill may grow until it meets the first of the three round buttons.
    this.money.maxWidth = L.w - 14 - pillH * 3 - 20 - 8 - 14;
    this.money.layout(14, L.topH / 2, pillH);
    // A small clock. Wide screens: top centre, pushed right when the money pill grows (see update()).
    // Narrow screens (the money pill and three buttons leave no gap): its own row under the goal pill.
    this.clockStacked = L.w < 520;
    if (this.clockStacked) {
      const clockH = Math.round(pillH * 0.9);
      const goalBottom = L.topH + 8 + (L.compact ? 44 : 50);
      if (this.quiet) this.clockPill.layout(0, L.topH + 8 + goalH / 2, clockH, 14, true);
      else this.clockPill.layout(0, goalBottom + 6 + clockH / 2, clockH, this.dailyChipEdge, true);
    } else {
      this.clockPill.layout(L.w / 2, L.topH / 2, Math.round(pillH * 0.86), this.money.rightEdge + 10);
    }
    const muteR = pillH / 2;
    this.mute.setPosition(L.w - 14 - muteR, L.topH / 2);
    this.storeBtn.setPosition(L.w - 14 - muteR * 2 - 10 - muteR, L.topH / 2);
    this.storeBtn.setSize(pillH, pillH);
    (this.storeBtn.input?.hitArea as Phaser.Geom.Rectangle | undefined)?.setTo(0, 0, pillH, pillH);
    this.iconR = muteR;
    this.drawStoreIcon(muteR);
    this.collectBtn.setPosition(this.storeBtn.x - muteR * 2 - 10, this.storeBtn.y);
    this.collectBtn.setSize(pillH, pillH);
    (this.collectBtn.input?.hitArea as Phaser.Geom.Rectangle | undefined)?.setTo(0, 0, pillH, pillH);
    this.drawCollectionButton(muteR);
    this.findCard.place(L.w / 2, L.topH + 120);
    this.mute.setSize(pillH, pillH);
    (this.mute.input?.hitArea as Phaser.Geom.Rectangle | undefined)?.setTo(0, 0, pillH, pillH);
    this.drawMuteIcon(muteR);

    this.toast.place(L.w / 2, L.topH + 108 + (this.clockStacked ? 28 : 0), L.compact ? 16 : 20, L.w - 24);
    // The debt chip sits in the row under the top bar, at the right, clear of the depth label.
    // With the debt reminder the button is a pill (days left + icon): the icon keeps its place and the pill grows to the left
    // (the depth label sits on the right).
    // On a narrow phone there is no room for the pill: the days left become a small tag under the icon instead.
    this.ledgerExt = this.ledgerDays && L.w >= 480 ? Math.round(goalH * 1.0) : 0;
    const ledgerW = goalH + this.ledgerExt;
    const ledgerX = L.w - 14 - L.depth.w - 46 - goalH / 2 - this.ledgerExt / 2;
    const ledgerY = L.topH + 8 + goalH / 2 - (L.w < 360 ? 10 : L.w < 480 ? 6 : 0);
    this.ledgerBtn.setPosition(ledgerX, ledgerY);
    this.ledgerBtn.setSize(ledgerW, goalH);
    (this.ledgerBtn.input?.hitArea as Phaser.Geom.Rectangle | undefined)?.setTo(0, 0, ledgerW, goalH);
    this.ledgerSize = goalH;
    this.drawLedgerButton();
    // The clock row can run under the bank button on a narrow phone: the clock then drops "DAY n" and keeps the time.
    const lb = this.ledgerBtn.getBounds();
    const clockH = this.clockPill.pillHeight;
    // In the phone workshop (quiet mode) it keeps only the time, so it stays clear of the machine.
    this.clockPill.setMaxWidth(
      this.clockStacked && this.quiet ? 0 : this.clockStacked && this.ledgerBtn.visible && lb.bottom > this.clockPill.y - clockH / 2 - 2 && lb.top < this.clockPill.y + clockH / 2 + 2
        ? lb.left - 6 - this.clockPill.leftEdge
        : Infinity,
    );
    this.depthGauge.layout(L.depth.x, L.depth.y, L.depth.w, L.depth.h);
    const beltR = L.compact || L.short ? 22 : 26;
    // The belt stands in the bottom-left of the dig site, under whatever the left column of the top bar holds.
    let leftBottom = L.topH;
    for (const part of [this.goalPill, this.dailyChip, this.clockStacked ? this.clockPill : null]) {
      if (!part || !part.visible) continue;
      const bb = part.getBounds();
      if (bb.x < 14 + beltR * 2 + 8) leftBottom = Math.max(leftBottom, bb.bottom);
    }
    const beltBottom = L.play.y + L.play.h - 12;
    this.belt.place(14 + beltR, beltBottom, beltR, beltBottom - leftBottom - 12);
    this.syncBelt();
  }

  // ---------- state -> UI ----------

  /** Phone: the level bar and daily chip only show while digging for real (not in the workshop or the dream). */
  private wantQuiet(compact: boolean): boolean {
    return compact && (state.mode === 'workshop' || state.inDream);
  }

  /** Re-lays the top rows out when the quiet state changed. Public so the dream can call it when it ends. */
  syncQuiet(): void {
    if ((this.L?.compact || this.L?.short || (this.L?.h ?? 9999) < 600) && this.wantQuiet(true) !== this.quiet) this.onResize();
    this.lockForTutorial();
  }

  /** A short message under the top bar. Not in the dream: the tutorial is wordless. */
  private say(message: string, durationMs?: number, iconKey?: string, tries = 0): void {
    if (state.inDream) return;
    // A centre banner (level up, new deposit) is up: the message waits until it has gone, so they never overlap.
    if (this.banner?.active && tries < 4) {
      this.time.delayedCall(800, () => this.say(message, durationMs, iconKey, tries + 1));
      return;
    }
    this.toast.show(message, durationMs, iconKey);
  }

  /**
   * The dream is the tutorial: buttons that do nothing there (shop, collection, bank, goals) are greyed out and
   * ignore taps, so the player sees at once what can be used. They come back when the dream ends.
   */
  private lockForTutorial(): void {
    const locked = state.inDream;
    if (locked === this.tutorialLocked) return;
    this.tutorialLocked = locked;
    const parts: (Phaser.GameObjects.Container | null)[] = [this.storeBtn, this.collectBtn, this.ledgerBtn, this.goalPill, this.dailyChip];
    for (const part of parts) {
      if (!part) continue;
      part.setAlpha(locked ? 0.35 : 1);
      if (part.input) part.input.enabled = !locked;
    }
  }

  private refresh(): void {
    this.syncQuiet();
    this.refreshSlots();
    const inv = state.inventory;

    if (state.mode === 'dig') {
      const ready = state.workshopReady && state.canWork;
      if (!state.canWork) {
        this.action.setIcon(uiIcon('moon')).setLabel('').setColors(BUTTON_COLORS.blue).setEnabled(false).setPulse(false);
      } else if (ready) {
        this.action.setIcon(ICON_SAW).setLabel(`${inv.uncutCount}`).setColors(BUTTON_COLORS.orange).setEnabled(true).setPulse(true);
      } else if (state.workshopAvailable) {
        // Any rock can be cut right away; the button only starts pulsing once a trip is worth it.
        this.action.setIcon(ICON_SAW).setLabel(`${inv.uncutCount}`).setColors(BUTTON_COLORS.orange).setEnabled(true).setPulse(false);
      } else {
        const need = GAME_CONFIG.inventory.rocksToUnlockWorkshop;
        this.action.setIcon(uiIcon('pickaxe')).setLabel(`${inv.uncutCount}/${need}`).setColors(BUTTON_COLORS.orange).setEnabled(false).setPulse(false);
      }
    } else if (!state.canWork) {
      // Closing time: no way back to the dig site. The bag has to be emptied first.
      const n = state.rocksLeft;
      this.action
        .setIcon(n > 0 ? ICON_SAW : uiIcon('moon'))
        .setLabel(n > 0 ? `${n}` : '')
        .setColors(BUTTON_COLORS.blue)
        .setEnabled(false)
        .setPulse(false);
    } else {
      const nothingLeft = inv.uncutCount === 0 && !state.busy;
      this.action.setIcon(uiIcon('back')).setLabel('').setColors(BUTTON_COLORS.blue).setEnabled(!state.busy).setPulse(nothingLeft);
    }
  }

  private refreshSlots(): void {
    const inv = state.inventory;
    this.slots.forEach((slot, i) => {
      const rock = inv.get(i);
      slot.show({
        rock,
        incoming: !!rock && this.incoming.has(rock.id),
        onBench: !!rock && this.benchRockIds.has(rock.id) && state.mode === 'workshop',
      });
    });
  }

  // ---------- actions ----------

  private onAction(): void {
    if (this.switching) return;
    if (state.mode === 'dig') {
      if (state.workshopAvailable && state.canWork) this.switchMode('workshop');
    } else if (!state.busy && state.canWork) {
      this.switchMode('dig');
    }
  }

  private onSlotPressed(index: number): void {
    const rock = state.inventory.get(index);
    if (!rock) return;
    if (state.mode === 'workshop' && !rock.cut) {
      state.bus.emit(EVT.slotSelected, rock.id);
    } else {
      this.slots[index].wiggle();
    }
  }

  private switchMode(to: GameMode): void {
    this.switching = true;
    const fromKey = to === 'workshop' ? 'Dig' : 'Workshop';
    const toKey = to === 'workshop' ? 'Workshop' : 'Dig';
    const cam = this.scene.get(fromKey).cameras.main;
    cam.fadeOut(170, 30, 20, 12);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.sleep(fromKey);
      state.setMode(to);
      if (this.scene.isSleeping(toKey)) this.scene.wake(toKey);
      else this.scene.launch(toKey);
      this.switching = false;
    });
  }

  // ---------- day events ----------

  private onDayPhaseChanged(phase: string): void {
    if (phase === 'closing') this.showClosingBanner();
    this.refresh();
  }

  private showClosingBanner(): void {
    if (this.closingBanner) return;
    const banner = this.add.container(view(this).width / 2, view(this).height / 2 - 60);
    const bg = this.add.graphics();
    const title = this.add.image(0, 0, uiIcon('clock')).setDisplaySize(76, 76);
    const w = 76 + 64;
    const h = 88;
    bg.fillStyle(0x000000, 0.5).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    bg.fillStyle(PALETTE.tray, 0.95).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    bg.lineStyle(2, PALETTE.gold, 0.8).strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
    banner.add([bg, title]);
    banner.setAlpha(0).setScale(0.8).setDepth(50);
    this.closingBanner = banner;

    this.closingBannerTween = this.tweens.add({
      targets: banner,
      alpha: 1,
      scale: 1,
      duration: 280,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(CLOSING_BANNER_DURATION, () => {
          this.hideClosingBanner();
        });
      },
    });
    sfx.timesUp();
  }

  private hideClosingBanner(): void {
    if (!this.closingBanner) return;
    this.closingBannerTween?.remove();
    this.tweens.add({
      targets: this.closingBanner,
      alpha: 0,
      scale: 0.8,
      duration: 220,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.closingBanner?.destroy();
        this.closingBanner = null;
      },
    });
  }

  private onDaySummary(summary: DaySummary): void {
    this.hideClosingBanner();
    this.scene.launch('EndOfDay', summary);
  }

  private onDayStarted(_day: number): void {
    this.hideClosingBanner();
    if (state.mode === 'workshop') {
      this.switchMode('dig');
    }
    this.refresh();
    sfx.newDay();
    if (FEATURES.v2) this.time.delayedCall(1400, () => this.maybeShowDebtNotice());
    // daily goals: announce the fresh set once the summary has cleared.
    if (FEATURES.v2 && state.daily.total > 0) {
      this.time.delayedCall(800, () => {
        if (this.storeOpen || this.scene.isActive('EndOfDay')) return;
        this.say('New daily goals!', 1800, uiIcon('target'));
      });
    }
    // The weather of the new day (sunny days need no announcement).
    const w = state.weather.current;
    if (w !== 'sunny') {
      this.time.delayedCall(2900, () => {
        if (this.storeOpen || this.scene.isActive('EndOfDay')) return;
        this.say(`${WEATHER[w].label}: ${WEATHER[w].line}`, 2600, uiIcon(WEATHER[w].icon));
      });
    }
  }

  private onLayerEntered(_layerIndex: number): void {
    sfx.layerEnter();
  }

  // ---------- effects ----------

  private flyRockToBag(rock: Rock, x: number, y: number, scale: number): void {
    const index = state.inventory.indexOf(rock.id);
    if (index < 0) return;
    this.incoming.add(rock.id);
    this.refreshSlots();
    const img = this.add.image(x, y, rockKeys(rock).outside).setScale(scale).setDepth(15);
    const end = slotCenter(this.L, index);
    const endScale = iconScale(this.L.slotSize * GAME_CONFIG.rock.inventoryScale);
    const ctrl = { x: (x + end.x) / 2 + (end.x > x ? -60 : 60), y: Math.min(y, end.y) - 140 };
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 560,
      ease: 'Sine.easeInOut',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        const u = 1 - t;
        img.setPosition(u * u * x + 2 * u * t * ctrl.x + t * t * end.x, u * u * y + 2 * u * t * ctrl.y + t * t * end.y);
        img.setScale(Phaser.Math.Linear(scale, endScale, t));
        img.setAngle(t * 360);
      },
      onComplete: () => {
        img.destroy();
        this.incoming.delete(rock.id);
        this.refreshSlots();
        this.slots[index]?.bump();
        sfx.collect();
      },
    });
  }

  private celebrateSale(amount: number, x: number, y: number, tier: number): void {
    if (amount <= 0) {
      // A worthless rock: no coins, no cheer, just a grey "$0" and a letdown sound.
      sfx.denied();
      const dud = this.floats[this.floatIndex++ % this.floats.length];
      this.tweens.killTweensOf(dud);
      dud.setText(formatMoney(0)).setColor('#cfc6b8').setPosition(x, y).setAlpha(1).setScale(0.8).setVisible(true);
      this.tweens.add({ targets: dud, y: y - 50, alpha: 0, delay: 350, duration: 500, ease: 'Quad.easeIn', onComplete: () => { dud.setVisible(false).setColor(PALETTE.money); } });
      return;
    }
    sfx.sell();
    const float = this.floats[this.floatIndex++ % this.floats.length];
    this.tweens.killTweensOf(float);
    float.setText(`+${formatMoney(amount)}`).setPosition(x, y).setAlpha(1).setScale(0.6).setVisible(true);
    this.tweens.add({ targets: float, scale: 1.15, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: float, y: y - 90, alpha: 0, delay: 500, duration: 650, ease: 'Quad.easeIn',
      onComplete: () => float.setVisible(false),
    });

    const target = this.money.coinTarget;
    const count = Math.min(COIN_POOL, 5 + tier * 2);
    const flight = 620;
    // Display diameter in screen pixels: starts at ~39, shrinks to ~26 by the money pill.
    const coinBase = this.textures.get('coin').getSourceImage().width || 52;
    for (let i = 0; i < count; i++) {
      const coin = this.coins[i];
      this.tweens.killTweensOf(coin);
      const sx = x + Phaser.Math.Between(-40, 40);
      const sy = y + Phaser.Math.Between(-30, 30);
      const ctrl = { x: (sx + target.x) / 2 + Phaser.Math.Between(-80, 80), y: Math.min(sy, target.y) - Phaser.Math.Between(60, 160) };
      coin.setPosition(sx, sy).setScale(0).setVisible(true).setAlpha(1);
      this.tweens.addCounter({
        from: 0,
        to: 1,
        delay: 80 + i * 55,
        duration: flight,
        ease: 'Quad.easeIn',
        onStart: () => coin.setScale(39 / coinBase),
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          const u = 1 - t;
          coin.setPosition(u * u * sx + 2 * u * t * ctrl.x + t * t * target.x, u * u * sy + 2 * u * t * ctrl.y + t * t * target.y);
          coin.setScale((39 - 13 * t) / coinBase);
        },
        onComplete: () => {
          coin.setVisible(false);
          this.money.pulse();
          sfx.coin();
        },
      });
    }
    this.money.countTo(state.economy.money, 80 + flight, count * 55 + 250);
  }

  // ---------- mute ----------

  /** The gear: opens Settings (sound, auto-scroll, vibration, what's new). A small red mark shows when sound is off. */
  private buildMuteButton(): void {
    this.muteIcon = this.add.graphics();
    this.gearImg = this.add.image(0, 0, uiIcon('gear'));
    this.muteBadge = this.add.graphics();
    this.mute = this.add.container(0, 0, [this.muteIcon, this.gearImg, this.muteBadge]);
    this.mute.setSize(40, 40);
    this.mute.setInteractive({ useHandCursor: true });
    this.mute.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.openSettings());
    // The settings card changes the sound: redraw the little "sound off" mark.
    const redraw = (): void => this.drawMuteIcon(this.iconR);
    this.game.events.on('settings-changed', redraw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off('settings-changed', redraw));
  }

  private openSettings(): void {
    if (this.switching || this.storeOpen) return;
    sfx.click();
    this.tweens.add({ targets: this.mute, scale: { from: 0.85, to: 1 }, duration: 200, ease: 'Back.easeOut' });
    this.scene.launch('Settings');
  }

  /** Returning players see what changed once per version; a brand-new player has nothing to compare with. */
  private maybeShowWhatsNew(tries = 0): void {
    if (settings.seenVersion === UPDATE.version) return;
    if (!state.returningPlayer) {
      settings.set({ seenVersion: UPDATE.version });
      return;
    }
    if (state.inDream || state.isGameOver) return;
    const busy = ['EndOfDay', 'Store', 'Goals', 'Collection', 'Relocate', 'Ledger', 'GameOver', 'Reset', 'DebtNotice', 'Dream', 'Settings', 'WhatsNew'];
    if (this.switching || busy.some((k) => this.scene.isActive(k))) {
      if (tries < 8) this.time.delayedCall(1500, () => this.maybeShowWhatsNew(tries + 1));
      return;
    }
    this.scene.launch('WhatsNew');
  }

  private buildStoreButton(): void {
    this.storeIcon = this.add.graphics();
    this.storeBtn = this.add.container(0, 0, [this.storeIcon]);
    this.storeBtn.setSize(40, 40);
    this.storeBtn.setInteractive({ useHandCursor: true });
    this.storeBtn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.openStore());
  }

  /** Opens the store overlay. It pauses the world while open (see StoreScene). */
  private openStore(): void {
    if (state.inDream) return; // no shopping in the dream
    if (this.switching || this.storeOpen || this.scene.isActive('EndOfDay')) return;
    sfx.click();
    this.tweens.add({ targets: this.storeBtn, scale: { from: 0.85, to: 1 }, duration: 200, ease: 'Back.easeOut' });
    this.scene.launch('Store');
  }

  /** A little shop front: striped awning over a window and door. */
  private drawStoreIcon(r: number): void {
    const g = this.storeIcon;
    g.clear();
    g.fillStyle(0x000000, 0.25).fillCircle(0, 3, r);
    g.fillStyle(PALETTE.tray, 0.85).fillCircle(0, 0, r);
    g.lineStyle(Math.max(2, r * 0.07), PALETTE.gold, 0.9).strokeCircle(0, 0, r - 1);
    const s = r * 0.5;
    // Shop body.
    g.fillStyle(0xfff3dc).fillRect(-s * 0.85, -s * 0.15, s * 1.7, s * 1.05);
    g.fillStyle(0x4fb0ff).fillRect(-s * 0.62, s * 0.1, s * 0.6, s * 0.5);
    g.fillStyle(0x8a5a2c).fillRect(s * 0.15, s * 0.1, s * 0.45, s * 0.8);
    // Awning stripes.
    const stripes = 4;
    const top = -s * 0.95;
    const bottom = -s * 0.15;
    const topW = s * 1.5;
    const botW = s * 1.15;
    for (let i = 0; i < stripes; i++) {
      const t0 = i / stripes;
      const t1 = (i + 1) / stripes;
      g.fillStyle(i % 2 === 0 ? 0xff6b4a : 0xffffff);
      g.fillPoints(
        [
          new Phaser.Geom.Point(-topW + 2 * topW * t0, top),
          new Phaser.Geom.Point(-topW + 2 * topW * t1, top),
          new Phaser.Geom.Point(-botW + 2 * botW * t1, bottom),
          new Phaser.Geom.Point(-botW + 2 * botW * t0, bottom),
        ],
        true,
      );
    }
    g.lineStyle(Math.max(1.5, r * 0.06), PALETTE.inkHex, 0.7).strokeRect(-s * 0.85, -s * 0.15, s * 1.7, s * 1.05);
    if (this.storeDeal) {
      // Red "!" badge: something worth buying is affordable right now.
      const bx = r * 0.72;
      const by = -r * 0.72;
      g.fillStyle(0xe5533d).fillCircle(bx, by, r * 0.34);
      g.lineStyle(2, 0xffffff).strokeCircle(bx, by, r * 0.34);
      g.fillStyle(0xffffff).fillRect(bx - r * 0.04, by - r * 0.2, r * 0.08, r * 0.24).fillCircle(bx, by + r * 0.16, r * 0.06);
    }
  }

  private buildCollectionButton(): void {
    this.collectBg = this.add.graphics();
    this.collectIcon = this.add.image(0, 0, uiIcon('album'));
    this.collectCount = this.add.text(0, 0, '', outlinedStyle(11)).setOrigin(0.5);
    this.collectBtn = this.add.container(0, 0, [this.collectBg, this.collectIcon, this.collectCount]);
    this.collectBtn.setSize(40, 40);
    this.collectBtn.setInteractive({ useHandCursor: true });
    this.collectBtn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.openCollection());
  }

  /** The album button: the number of different collection items found so far. */
  private drawCollectionButton(r: number): void {
    const g = this.collectBg;
    g.clear();
    g.fillStyle(0x000000, 0.25).fillCircle(0, 3, r);
    g.fillStyle(PALETTE.tray, 0.85).fillCircle(0, 0, r);
    g.lineStyle(Math.max(2, r * 0.07), 0xb98cff, 0.9).strokeCircle(0, 0, r - 1);
    this.collectIcon.setDisplaySize(r * 1.3, r * 1.3).setPosition(0, -r * 0.05);
    this.collectCount.setFontSize(Math.max(10, Math.round(r * 0.52))).setPosition(r * 0.62, r * 0.66).setText(`${state.collectionFound}`);
    this.collectCount.setVisible(state.collectionFound > 0);
  }

  /** Bedrock reached: offer a fresh deposit (never over another card or mid-trip). */
  private offerRelocation(): void {
    if (state.inDream) return; // no "new deposit" card in the dream
    if (this.storeOpen || this.switching || state.mode !== 'dig' || !state.canRelocate) return;
    if (this.scene.isActive('EndOfDay')) return;
    // Declined a moment ago? Do not nag on every swing at bedrock.
    if (this.time.now - this.lastRelocateCard < 20000) {
      sfx.denied();
      return;
    }
    this.lastRelocateCard = this.time.now;
    this.scene.launch('Relocate');
  }

  private openCollection(): void {
    if (state.inDream) return;
    if (this.switching || this.storeOpen || this.scene.isActive('EndOfDay')) return;
    sfx.click();
    this.scene.launch('Collection');
  }

  // ---------- household ledger (debt) ----------

  private buildLedgerButton(): void {
    this.ledgerBg = this.add.graphics();
    this.ledgerIcon = this.add.image(0, 0, uiIcon('ledger'));
    this.ledgerBadge = this.add.graphics();
    this.ledgerBtn = this.add.container(0, 0, [this.ledgerBg, this.ledgerIcon, this.ledgerBadge]);
    this.ledgerDays = null;
    if (FEATURES.v2) {
      this.ledgerDays = this.add.text(0, 0, '', outlinedStyle(18, '#ffffff')).setOrigin(0.5);
      this.ledgerBtn.add(this.ledgerDays);
    }
    this.ledgerBtn.setSize(44, 44);
    this.ledgerBtn.setInteractive({ useHandCursor: true });
    this.ledgerBtn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.openLedger());
  }

  /** 'late' = something is overdue, 'soon' = a payment falls due within two days, 'ok' otherwise. */
  private ledgerMood(): 'ok' | 'soon' | 'late' {
    if (state.hasOverdue) return 'late';
    const v = state.ledger;
    if (FEATURES.v2) return !v.debtFree && v.paymentLeft > 0 && v.daysToPayment <= 7 ? 'soon' : 'ok';
    if (!v.debtFree && v.nextInstallmentDay !== null && v.daysUntilNextInstallment <= 2) return 'soon';
    return 'ok';
  }

  private drawLedgerButton(): void {
    if (!this.ledgerBg) return;
    const r = this.ledgerSize / 2;
    const mood = this.ledgerMood();
    const ring = mood === 'late' ? 0xe5533d : mood === 'soon' ? 0xffb627 : PALETTE.gold;
    const g = this.ledgerBg;
    g.clear();
    // Debt reminder pill: a rounded bar with the icon on the left and the days left on the right.
    const ext = this.ledgerDays ? this.ledgerExt : 0;
    const left = -r - ext / 2; // left edge of the button (the container is centred on the whole pill)
    const cx = ext / 2; // centre of the icon circle (right end of the pill)
    g.fillStyle(0x000000, 0.22).fillRoundedRect(left, -r + 3, r * 2 + ext, r * 2, r);
    g.fillStyle(PALETTE.tray, 0.88).fillRoundedRect(left, -r, r * 2 + ext, r * 2, r);
    g.lineStyle(Math.max(2, r * 0.08), ring, mood === 'ok' ? 0.55 : 1).strokeRoundedRect(left + 1, -r + 1, r * 2 + ext - 2, r * 2 - 2, r - 1);
    this.ledgerIcon.setDisplaySize(r * 1.35, r * 1.35).setPosition(cx, -r * 0.04);
    if (this.ledgerDays) {
      const v = state.ledger;
      let label = '';
      if (v.debtFree) label = '';
      else if (v.overdue > 0 || (v.paymentLeft > 0 && v.daysToPayment === 0)) label = '!';
      else if (v.paymentLeft <= 0) label = 'OK';
      else label = v.daysToPayment + 'd';
      this.ledgerDays
        .setText(label)
        .setFontSize(Math.round(r * (ext > 0 ? 0.9 : 0.62)))
        .setColor(mood === 'late' || (mood === 'soon' && v.daysToPayment <= 3) ? '#ff8f7a' : mood === 'soon' ? '#ffd36b' : '#ffffff')
        .setPosition(ext > 0 ? -r * 0.9 : 0, ext > 0 ? 0 : r + 7);
    }
    const b = this.ledgerBadge;
    b.clear();
    if (mood !== 'ok') {
      const bx = cx + r * 0.7;
      const by = -r * 0.7;
      b.fillStyle(mood === 'late' ? 0xe5533d : 0xffb627).fillCircle(bx, by, r * 0.3);
      b.lineStyle(2, 0xffffff).strokeCircle(bx, by, r * 0.3);
      b.fillStyle(0xffffff).fillRect(bx - r * 0.035, by - r * 0.17, r * 0.07, r * 0.2).fillCircle(bx, by + r * 0.14, r * 0.055);
    }
  }

  private openLedger(): void {
    if (state.inDream) return;
    if (this.switching || this.storeOpen || this.scene.isActive('EndOfDay') || state.isGameOver) return;
    sfx.click();
    this.tweens.add({ targets: this.ledgerBtn, scale: { from: 0.85, to: 1 }, duration: 200, ease: 'Back.easeOut' });
    this.scene.launch('Ledger');
  }

  /**
   * Retention update: tells the player about the bank payment. Opens the "bank is waiting" card on the first day of a
   * month and again when 7, 3 and 1 days are left and the month's payment is not covered. Once per milestone and run.
   */
  maybeShowDebtNotice(tries = 0): void {
    if (!FEATURES.v2 || state.isGameOver || state.inDream) return;
    const v = state.ledger;
    if (v.debtFree) return;
    let kind: 'start' | 'warn' | null = null;
    let key = '';
    if (v.dayInMonth === 1) {
      kind = 'start';
      key = v.monthIndex + ':start';
    } else if (v.paymentLeft > 0 && (v.daysToPayment === 7 || v.daysToPayment === 3 || v.daysToPayment === 1)) {
      kind = 'warn';
      key = v.monthIndex + ':' + v.daysToPayment;
    }
    if (!kind || this.noticeShown.has(key)) return;
    const busy = ['EndOfDay', 'Store', 'Goals', 'Collection', 'Relocate', 'Ledger', 'GameOver', 'Reset', 'DebtNotice', 'Dream', 'Settings', 'WhatsNew'];
    if (this.switching || busy.some((k) => this.scene.isActive(k))) {
      if (tries < 6) this.time.delayedCall(1500, () => this.maybeShowDebtNotice(tries + 1));
      return;
    }
    this.noticeShown.add(key);
    this.scene.launch('DebtNotice', { kind });
  }

  /** The month ended with unpaid debt: the run is over until the player restarts it. */
  private onGameOver(): void {
    if (this.scene.isActive('GameOver')) return;
    this.scene.launch('GameOver');
  }

  /** The run was reset: every scene starts over from day one. */
  private onRunReset(): void {
    for (const key of ['EndOfDay', 'Store', 'Goals', 'Collection', 'Relocate', 'Ledger', 'GameOver', 'Reset', 'Workshop', 'DebtNotice', 'Settings', 'WhatsNew']) {
      if (this.scene.isActive(key) || this.scene.isPaused(key) || this.scene.isSleeping(key)) this.scene.stop(key);
    }
    // The dig site sleeps while the player is in the workshop; a sleeping scene cannot rebuild its ground, so wake it.
    if (this.scene.isSleeping('Dig')) this.scene.wake('Dig');
    this.time.delayedCall(0, () => this.scene.restart());
  }

  private openGoals(): void {
    if (state.inDream) return;
    if (this.switching || this.storeOpen || this.scene.isActive('EndOfDay')) return;
    sfx.click();
    this.scene.launch('Goals');
  }

  /** Shows or hides the red badge on the store icon. */
  private updateStoreDeal(): void {
    const deal = state.storeHasDeal;
    if (deal === this.storeDeal) return;
    this.storeDeal = deal;
    this.drawStoreIcon(this.iconR);
    if (!deal) return;
    this.tweens.add({ targets: this.storeBtn, scale: { from: 1.25, to: 1 }, duration: 420, ease: 'Back.easeOut' });
  }

  private onLevelUp(level: number, bonus: number): void {
    if (state.inDream) return; // the dream levels up constantly: no star banner there
    sfx.newDay();
    this.goalPill.refresh();
    this.goalPill.bump();
    this.showCenterBanner(`${level}`, `+${formatMoney(bonus)}`, ICON_STAR);
  }

  private showCenterBanner(titleText: string, subText = '', iconKey?: string): void {
    this.banner?.destroy();
    const banner = this.add.container(view(this).width / 2, 0);
    const bg = this.add.graphics();
    const title = this.add.text(0, subText ? -18 : 0, titleText, outlinedStyle(44, '#ffd34d')).setOrigin(0.5);
    const sub = subText ? this.add.text(0, 26, subText, outlinedStyle(22, '#8dff9a')).setOrigin(0.5) : null;
    const icon = iconKey ? this.add.image(0, subText ? -18 : 0, iconKey).setDisplaySize(72, 72) : null;
    const rowW = (icon ? 82 : 0) + title.width;
    if (icon) {
      icon.x = -rowW / 2 + 36;
      title.x = rowW / 2 - title.width / 2;
      // The line under the title belongs to the title, not under the picture.
      if (sub) sub.x = Math.max(title.x, -rowW / 2 + 82 + sub.width / 2);
    }
    const w = Math.max(rowW, sub ? (icon ? 82 + sub.width : sub.width) : 0) + 64;
    const h = subText ? 108 : 84;
    bg.fillStyle(0x000000, 0.5).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 18);
    bg.fillStyle(PALETTE.tray, 0.95).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    bg.lineStyle(3, PALETTE.gold, 0.9).strokeRoundedRect(-w / 2, -h / 2, w, h, 18);
    banner.add([bg, title, ...(icon ? [icon] : []), ...(sub ? [sub] : [])]).setAlpha(0).setScale(0.7).setDepth(60);
    banner.setY(this.bannerY(h));
    this.banner = banner;
    this.tweens.add({
      targets: banner, alpha: 1, scale: 1, duration: 300, ease: 'Back.easeOut',
      onComplete: () => this.time.delayedCall(1900, () => {
        this.tweens.add({ targets: banner, alpha: 0, y: banner.y - 24, duration: 260, onComplete: () => banner.destroy() });
      }),
    });
  }

  /**
   * Where a centre banner goes: the middle of the screen, but never over the top bar's rows or a message bubble that
   * is up. With no room for both, the bubble steps aside (it is only a passing message).
   */
  private bannerY(bannerH: number): number {
    const L = this.L;
    let top = L.topH;
    for (const part of [this.goalPill, this.dailyChip, this.clockPill, this.ledgerBtn]) {
      if (!part || !part.visible || part.alpha < 0.05) continue;
      top = Math.max(top, part.getBounds().bottom);
    }
    const floor = L.tray.y - 6 - bannerH / 2;
    let y = Math.max(view(this).height / 2 - 70, top + 8 + bannerH / 2);
    const t = this.toast.box;
    if (t) {
      const below = t.bottom + 8 + bannerH / 2;
      if (y - bannerH / 2 < t.bottom + 8 && y + bannerH / 2 > t.top - 8) {
        if (below <= floor) y = below;
        else this.toast.hideNow();
      }
    }
    return Math.min(y, Math.max(top + 8 + bannerH / 2, floor));
  }

  private toggleMute(): void {
    if (portal.muteForced) return; // the portal's mute setting wins
    sfx.setMuted(!sfx.muted);
    this.drawMuteIcon(this.mute.width / 2);
    this.tweens.add({ targets: this.mute, scale: { from: 0.85, to: 1 }, duration: 200, ease: 'Back.easeOut' });
  }

  private drawMuteIcon(r: number): void {
    const g = this.muteIcon;
    g.clear();
    g.fillStyle(0x000000, 0.25).fillCircle(0, 3, r);
    g.fillStyle(PALETTE.tray, 0.85).fillCircle(0, 0, r);
    g.lineStyle(Math.max(2, r * 0.07), PALETTE.gold, 0.9).strokeCircle(0, 0, r - 1);
    this.gearImg.setDisplaySize(r * 1.3, r * 1.3);
    const b = this.muteBadge;
    b.clear();
    if (sfx.muted) {
      // Sound off: a small red badge with a white slash.
      const bx = r * 0.68;
      const by = r * 0.68;
      b.fillStyle(0xe5533d).fillCircle(bx, by, r * 0.36);
      b.lineStyle(2, 0xffffff).strokeCircle(bx, by, r * 0.36);
      b.lineStyle(Math.max(2, r * 0.1), 0xffffff).lineBetween(bx - r * 0.18, by + r * 0.18, bx + r * 0.18, by - r * 0.18);
    }
  }
}
