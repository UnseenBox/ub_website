import { lang, saveLang, tr } from '../core/i18n';
import type { LevelDefinition } from '../levels/LevelDefinition';
import { gem } from '../ui/Football';
import type { HeistRun } from './HeistRun';
import { heistLookOf, PLACES, type LootId } from './places';
import './menu.css';

/**
 * SNEAKY FLICK's main menu: the title, one big button that goes on with the furthest job, and every job as a card
 * (its number, name, building, loot and stars; locked ones show a padlock). The job behind it keeps playing, dimmed,
 * so the menu sits in front of a live heist.
 */

export interface HeistMenuHooks {
  /** Start `def`, already made the run's current job. */
  play(def: LevelDefinition): void;
}

export class HeistMenu {
  private readonly root: HTMLElement;
  private readonly playButton: HTMLButtonElement;
  private readonly playSub: HTMLElement;
  private readonly grid: HTMLElement;

  constructor(
    parent: HTMLElement,
    private readonly run: HeistRun,
    private readonly hooks: HeistMenuHooks,
  ) {
    this.root = el('div', 'hm');
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    const panel = el('div', 'hm-panel');

    const title = el('div', 'hm-title');
    const mask = el('div', 'hm-mask');
    mask.innerHTML = MASK;
    title.append(mask, el('h1', 'hm-name', 'SNEAKY FLICK'));

    this.playButton = document.createElement('button');
    this.playButton.type = 'button';
    this.playButton.className = 'hm-play';
    this.playSub = el('span', 'hm-play-sub');
    this.playButton.append(el('span', 'hm-play-label', tr('PLAY')), this.playSub);
    this.playButton.addEventListener('click', () => this.start(this.furthest()));

    this.grid = el('div', 'hm-jobs');
    const langButton = document.createElement('button');
    langButton.type = 'button';
    langButton.className = 'hm-lang';
    langButton.textContent = lang === 'ar' ? 'EN' : 'عربي';
    langButton.addEventListener('click', () => {
      saveLang(lang === 'ar' ? 'en' : 'ar');
      location.reload();
    });

    panel.append(title, this.playButton, el('h2', 'hm-heading', tr('JOBS')), this.grid, langButton);
    this.root.append(panel);
    parent.append(this.root);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  /** Shows the menu with the run's latest progress. */
  show(): void {
    this.fill();
    this.root.hidden = false;
    this.playButton.focus({ preventScroll: true });
  }

  hide(): void {
    this.root.hidden = true;
  }

  /** The furthest job open: where PLAY goes. */
  private furthest(): number {
    let i = this.run.jobs.length - 1;
    while (i > 0 && !this.run.isOpen(i)) i--;
    return i;
  }

  private start(index: number): void {
    const def = this.run.pick(index);
    if (!def) return;
    this.hide();
    this.hooks.play(def);
  }

  private fill(): void {
    const next = this.furthest();
    const nextDef = this.run.jobs[next];
    this.playSub.textContent = `${tr('JOB {n}/{of}', { n: next + 1, of: this.run.jobs.length })} · ${tr(nextDef.name)}`;
    this.grid.replaceChildren(...this.run.jobs.map((def, i) => this.card(def, i)));
  }

  private card(def: LevelDefinition, i: number): HTMLElement {
    const open = this.run.isOpen(i);
    const look = heistLookOf(def);
    const place = PLACES[look.place];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `hm-job is-${place.kind}${open ? '' : ' is-locked'}`;
    b.style.setProperty('--car', place.car);
    b.disabled = !open;
    const art = el('span', 'hm-job-art');
    art.innerHTML = open ? lootIcon(look.loot) : LOCK;
    const stars = this.run.stars(def.id);
    const starRow = el('span', 'hm-job-stars');
    for (let s = 0; s < 3; s++) starRow.append(el('span', s < stars ? 'hm-star is-won' : 'hm-star', '★'));
    b.append(
      el('span', 'hm-job-n', String(i + 1)),
      art,
      el('span', 'hm-job-name', open ? tr(def.name) : tr('LOCKED')),
      el('span', 'hm-job-place', tr(place.name)),
      starRow,
    );
    b.addEventListener('click', () => this.start(i));
    return b;
  }
}

function el(tag: string, className: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

const svg = (body: string): string => `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">${body}</svg>`;

/** Each loot as a little picture for its card. */
function lootIcon(loot: LootId): string {
  switch (loot) {
    case 'diamond':
      return svg(gem(50, 50, 40));
    case 'ruby':
      return svg(`<g style="filter:hue-rotate(160deg) saturate(1.6)">${gem(50, 50, 40)}</g>`);
    case 'crown':
      return svg(
        '<path d="M14 72 L10 30 L32 50 L50 22 L68 50 L90 30 L86 72 Z" fill="#f2c14a" stroke="#141826" stroke-width="5" stroke-linejoin="round"/>' +
          '<rect x="14" y="70" width="72" height="14" rx="3" fill="#a8761a" stroke="#141826" stroke-width="5"/>' +
          '<circle cx="50" cy="56" r="7" fill="#3f8cff" stroke="#141826" stroke-width="3"/><circle cx="10" cy="28" r="5" fill="#fff"/><circle cx="50" cy="20" r="5" fill="#fff"/><circle cx="90" cy="28" r="5" fill="#fff"/>',
      );
    case 'idol':
      return svg(
        '<ellipse cx="50" cy="70" rx="30" ry="20" fill="#a8761a" stroke="#141826" stroke-width="5"/>' +
          '<circle cx="50" cy="40" r="26" fill="#f2c14a" stroke="#141826" stroke-width="5"/>' +
          '<path d="M34 32h32M42 52h16" stroke="#a8761a" stroke-width="4" stroke-linecap="round"/><circle cx="41" cy="41" r="4.5" fill="#e0244a"/><circle cx="59" cy="41" r="4.5" fill="#e0244a"/>',
      );
    case 'gold':
      return svg(
        '<path d="M8 74 L20 46 H80 L92 74 Z" fill="#a8761a" stroke="#141826" stroke-width="5" stroke-linejoin="round"/>' +
          '<path d="M24 52 H76 L84 70 H16 Z" fill="#f2c14a"/>' +
          '<path d="M22 44 L32 24 H68 L78 44 Z" fill="#f2c14a" stroke="#141826" stroke-width="5" stroke-linejoin="round"/><path d="M38 30 H62" stroke="#fff1a8" stroke-width="4" stroke-linecap="round"/>',
      );
    case 'cash':
      return svg(
        '<ellipse cx="50" cy="60" rx="34" ry="30" fill="#e3c98c" stroke="#141826" stroke-width="5"/>' +
          '<ellipse cx="50" cy="26" rx="14" ry="8" fill="#b48d4e" stroke="#141826" stroke-width="4"/>' +
          '<path d="M38 34 H62" stroke="#7a3e1c" stroke-width="5" stroke-linecap="round"/>' +
          '<text x="50" y="74" text-anchor="middle" font-size="34" font-weight="900" fill="#2f7d4f" font-family="Arial Black, sans-serif">$</text>',
      );
  }
}

/** The crew's eye mask, for the title. */
const MASK = svg(
  '<path d="M6 44 C6 30 30 26 50 38 C70 26 94 30 94 44 C94 62 72 70 58 60 C54 57 46 57 42 60 C28 70 6 62 6 44 Z" fill="#141826" stroke="#ffd23f" stroke-width="5" stroke-linejoin="round"/>' +
    '<ellipse cx="30" cy="47" rx="11" ry="8" fill="#ffd23f"/><ellipse cx="70" cy="47" rx="11" ry="8" fill="#ffd23f"/>' +
    '<circle cx="32" cy="48" r="4.5" fill="#141826"/><circle cx="72" cy="48" r="4.5" fill="#141826"/>',
);

const LOCK = svg(
  '<path d="M32 46 V34 a18 18 0 0 1 36 0 V46" fill="none" stroke="#8b93a7" stroke-width="9" stroke-linecap="round"/>' +
    '<rect x="22" y="44" width="56" height="42" rx="8" fill="#8b93a7" stroke="#141826" stroke-width="5"/><circle cx="50" cy="63" r="6" fill="#141826"/>',
);
