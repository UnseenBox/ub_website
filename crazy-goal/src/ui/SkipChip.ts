import { tr } from '../core/i18n';

export interface SkipChipHandlers {
  /** The skip on offer, and whether it costs an ad; null while there is nothing to offer. */
  offer(): { ad: boolean } | null;
  claim(): void;
}

/** SKIP: after many misses on one chance the player may move on. The game never holds anyone back. */
export class SkipChip {
  readonly el: HTMLButtonElement;
  private last = '';

  constructor(private readonly handlers: SkipChipHandlers) {
    this.el = document.createElement('button');
    this.el.type = 'button';
    this.el.className = 'skip-chip';
    this.el.hidden = true;
    this.el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handlers.claim();
    });
  }

  refresh(): void {
    const offer = this.handlers.offer();
    const key = offer ? String(offer.ad) : '';
    if (key === this.last) return;
    this.last = key;
    this.el.hidden = !offer;
    if (!offer) return;
    this.el.classList.toggle('is-ad', offer.ad);
    this.el.textContent = offer.ad ? `${tr('SKIP')} \u25b6` : `${tr('SKIP')} \u25b8\u25b8`;
    this.el.setAttribute('aria-label', offer.ad ? `${tr('SKIP')}. ${tr('WATCH AN AD')}` : tr('SKIP'));
  }
}
