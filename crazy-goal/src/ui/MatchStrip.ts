import { tr } from '../core/i18n';
import type { MatchRow } from './matchRow';
import { phoneBars } from './phoneLayout';

const span = (className: string, text = ''): HTMLSpanElement => {
  const node = document.createElement('span');
  node.className = className;
  node.textContent = text;
  return node;
};

/** `total` pips, the first `left` of them lit: kicks, lives or tries. */
const pips = (className: string, total: number, left: number): HTMLSpanElement => {
  const row = span(className);
  for (let i = 0; i < total; i++) row.append(span(i < left ? 'ms-pip is-left' : 'ms-pip'));
  return row;
};

/**
 * The match row of a phone: the star targets (or a run's lives and score) and the kicks left, in the control bar so
 * they never sit on the pitch. On other screens the canvas HUD draws them and this stays hidden.
 */
export class MatchStrip {
  readonly el: HTMLElement;
  private last = '';

  constructor(private readonly row: () => MatchRow | null) {
    this.el = document.createElement('div');
    this.el.className = 'match-strip';
    this.el.dir = 'auto';
    this.el.hidden = true;
  }

  refresh(): void {
    const row = phoneBars() ? this.row() : null;
    const key = row ? JSON.stringify(row) : '';
    if (key === this.last) return;
    this.last = key;
    this.el.hidden = !row;
    if (!row) return;
    const parts: HTMLElement[] = [];
    for (const t of row.targets ?? []) {
      const seg = span(`ms-seg${t.won ? ' is-won' : ''}${t.next ? ' is-next' : ''}`);
      seg.append(span('ms-stars', '★'.repeat(t.stars)), span('ms-label', t.label));
      parts.push(seg);
    }
    if (row.run) {
      const seg = span('ms-seg is-next');
      seg.append(pips('ms-pips', row.run.balls, row.run.left), span('ms-label', row.run.label));
      parts.push(seg);
    }
    if (row.kicks) {
      const kicks = pips('ms-pips ms-kicks', row.kicks.total, row.kicks.left);
      kicks.setAttribute('role', 'img');
      kicks.setAttribute('aria-label', tr('KICKS LEFT: {n}', { n: row.kicks.left }));
      parts.push(kicks);
    }
    this.el.replaceChildren(...parts);
  }
}
