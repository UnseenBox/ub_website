import { BUTTON_COLORS, textStyle } from '../config/Theme';
import { settings } from '../core/settings';
import { uiIcon } from '../art/UiIcons';
import { UPDATE } from '../data/updates';
import { sfx } from '../audio/Sfx';
import { Button } from '../ui/Button';
import { CardScene } from '../ui/CardScene';

const INK = '#3b2616';
const GREEN_INK = '#2a8a3a';
const PAD = 26;

/** "What's new": the notes of the latest update, one line and one picture each. Shown once per version, and from Settings. */
export class WhatsNewScene extends CardScene {
  constructor() {
    super('WhatsNew');
  }

  protected buildContent(): number {
    this.cardW = 480;
    this.ribbonColor = 0x4a9a3a;
    this.ribbon(UPDATE.title, uiIcon('news'));
    let y = 92;
    const wrap = this.cardW - PAD * 2 - 52;
    UPDATE.notes.forEach((note, i) => {
      const text = this.add.text(PAD + 48, y, note.text, textStyle(17, INK, { wordWrap: { width: wrap } })).setOrigin(0, 0);
      const h = Math.max(36, text.height + 8);
      text.setY(y + (h - text.height) / 2);
      if (i % 2 === 0) {
        const g = this.add.graphics();
        g.fillStyle(0xf1dcb8, 0.8).fillRoundedRect(PAD - 8, y - 2, this.cardW - (PAD - 8) * 2, h + 4, 10);
        this.content.add(g);
      }
      const img = this.add.image(PAD + 18, y + h / 2, uiIcon(note.icon)).setDisplaySize(30, 30);
      this.content.add([img, text]);
      y += h + 4;
    });
    y += 6;
    const footer = this.add.text(this.cardW / 2, y + 12, UPDATE.footer, textStyle(18, GREEN_INK)).setOrigin(0.5);
    this.content.add(footer);
    y += 34;
    const ok = new Button(this, { width: 240, height: 54, label: 'Resume', fontSize: 24, colors: BUTTON_COLORS.orange, onClick: () => this.close() });
    ok.setPosition(this.cardW / 2, y + 34);
    this.content.add(ok);
    y += 72;
    // Seen: it will not pop up again for this version.
    if (settings.seenVersion !== UPDATE.version) settings.set({ seenVersion: UPDATE.version });
    return y + 12;
  }

  protected close(): void {
    if (!this.closing) sfx.click();
    super.close();
  }
}
