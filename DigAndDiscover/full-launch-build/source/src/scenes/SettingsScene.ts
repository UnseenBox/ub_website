import type Phaser from 'phaser';
import { BUTTON_COLORS, textStyle } from '../config/Theme';
import { settings, type ScrollMode } from '../core/settings';
import { uiIcon, type UiIconKey } from '../art/UiIcons';
import { sfx } from '../audio/Sfx';
import { portal } from '../ads/Portal';
import { Button } from '../ui/Button';
import { CardScene } from '../ui/CardScene';

const INK = '#3b2616';
const SOFT_INK = '#7a5a3a';
const ROW_H = 64;
const PAD = 26;

const SCROLL_LABEL: Record<ScrollMode, string> = { follow: 'Follow', gentle: 'Gentle', off: 'Off' };
const SCROLL_HELP: Record<ScrollMode, string> = {
  follow: 'Follows your hole',
  gentle: 'Moves near the bottom',
  off: 'You scroll yourself',
};

/** Shrinks a text until it fits a width (never wider than its room, so it can never run under a button). */
function fitWidth(t: Phaser.GameObjects.Text, room: number): void {
  t.setScale(1);
  if (t.width > room) t.setScale(room / t.width);
}

/** Settings: sound, auto-scroll, vibration (phones) and the "What's new" card. Opened from the gear in the top bar. */
export class SettingsScene extends CardScene {
  private soundBtn!: Button;
  private scrollBtn!: Button;
  private scrollHelp!: Phaser.GameObjects.Text;
  private vibrateBtn: Button | null = null;

  constructor() {
    super('Settings');
  }

  protected buildContent(): number {
    this.ribbonColor = 0x8a6a4a;
    this.ribbon('Settings', uiIcon('gear'));
    let y = 96;

    this.soundBtn = this.row(y, 'speaker', 'Sound', () => this.toggleSound());
    y += ROW_H;

    this.scrollBtn = this.row(y, 'scroll', 'Auto-scroll', () => this.cycleScroll());
    this.scrollHelp = this.add.text(PAD + 52, y + 46, '', textStyle(15, SOFT_INK)).setOrigin(0, 0.5);
    this.content.add(this.scrollHelp);
    y += ROW_H + 10;

    if (!this.sys.game.device.os.desktop) {
      this.vibrateBtn = this.row(y, 'vibrate', 'Vibration', () => this.toggleVibrate());
      y += ROW_H;
    }

    const news = new Button(this, {
      width: this.cardW - PAD * 2, height: 52, label: "What's new", fontSize: 22, colors: BUTTON_COLORS.green, icon: uiIcon('news'),
      onClick: () => {
        sfx.click();
        this.scene.launch('WhatsNew');
      },
    });
    news.setPosition(this.cardW / 2, y + 34);
    this.content.add(news);
    y += 70;

    const resume = new Button(this, { width: 240, height: 56, label: 'Resume', fontSize: 24, colors: BUTTON_COLORS.orange, onClick: () => this.close() });
    resume.setPosition(this.cardW / 2, y + 36);
    this.content.add(resume);
    y += 76;

    this.paint();
    return y + 12;
  }

  /** Width a row's text may use: from after the icon to 10 px before the button. */
  private get textRoom(): number {
    return this.cardW - PAD - 132 - 10 - (PAD + 52);
  }

  private row(y: number, icon: UiIconKey, label: string, onClick: () => void): Button {
    const g = this.add.graphics();
    g.fillStyle(0xf1dcb8, 1).fillRoundedRect(PAD - 6, y + 4, this.cardW - (PAD - 6) * 2, ROW_H - 10, 14);
    const img = this.add.image(PAD + 22, y + ROW_H / 2, uiIcon(icon)).setDisplaySize(34, 34);
    const text = this.add.text(PAD + 52, y + ROW_H / 2 - (label === 'Auto-scroll' ? 8 : 0), label, textStyle(22, INK)).setOrigin(0, 0.5);
    const btn = new Button(this, { width: 132, height: 44, label: '', fontSize: 20, colors: BUTTON_COLORS.green, onClick });
    btn.setPosition(this.cardW - PAD - 66, y + ROW_H / 2);
    fitWidth(text, this.textRoom);
    this.content.add([g, img, text, btn]);
    return btn;
  }

  private paint(): void {
    const muted = sfx.muted;
    this.soundBtn.setLabel(muted ? 'Off' : 'On').setColors(muted ? BUTTON_COLORS.disabled : BUTTON_COLORS.green);
    // The portal's own mute wins: then the in-game switch cannot turn sound on.
    this.soundBtn.setEnabled(!portal.muteForced);
    const mode = settings.scroll;
    this.scrollBtn.setLabel(SCROLL_LABEL[mode]).setColors(mode === 'off' ? BUTTON_COLORS.disabled : BUTTON_COLORS.green);
    this.scrollHelp.setText(SCROLL_HELP[mode]);
    fitWidth(this.scrollHelp, this.textRoom);
    if (this.vibrateBtn) {
      const on = settings.vibrate;
      this.vibrateBtn.setLabel(on ? 'On' : 'Off').setColors(on ? BUTTON_COLORS.green : BUTTON_COLORS.disabled);
    }
  }

  private toggleSound(): void {
    if (portal.muteForced) return;
    sfx.setMuted(!sfx.muted);
    sfx.click();
    this.paint();
    this.game.events.emit('settings-changed');
  }

  private cycleScroll(): void {
    settings.set({ scroll: settings.nextScroll() });
    sfx.click();
    this.paint();
  }

  private toggleVibrate(): void {
    settings.set({ vibrate: !settings.vibrate });
    sfx.click();
    this.paint();
  }
}
