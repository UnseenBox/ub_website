import './locker.css';
import { tr } from '../../core/i18n';
import { stageDef, type Stage } from '../../../data/career';
import type { TicketState } from '../../progression/Career';
import { UPGRADES, type UpgradeId } from '../../progression/Upgrades';
import { cardOf, type Boost } from '../../abilities/Cards';
import { ABILITY_ICON } from '../abilityIcons';
import { GLYPH } from '../hub/glyphs';

/** What the locker shows. The Game builds it from the save. */
export interface LockerInfo {
  coins: number;
  gear: {
    id: UpgradeId;
    name: string;
    /** The level the player has, 0 to 5, and the most. */
    level: number;
    max: number;
    /** The name of the gear now, and of the next level (null once maxed). */
    now: string;
    next: string | null;
    hint: string;
    /** The price of the next level, or null once maxed. */
    price: number | null;
    /** The stage the next level needs, when the player has not reached it (its name), else null. */
    needs: string | null;
  }[];
  travel: { stage: Stage; destination: string; ticket: string; price: number; state: TicketState; after: string }[];
  boosts: { open: boolean; items: { id: Boost; owned: number; single: number; pack: number }[] };
}

export interface LockerHandlers {
  info(): LockerInfo;
  buyGear(id: UpgradeId): boolean;
  buyTicket(stage: Stage): boolean;
  buyBoosts(id: Boost, count: number): boolean;
  balls(): void;
  back(): void;
}

export type LockerTab = 'gear' | 'travel' | 'boosts' | 'balls';

/** The words on a gear row's button: the price to buy, the stage it needs, or MAX. */
export function gearAction(row: LockerInfo['gear'][number]): { kind: 'buy'; price: number } | { kind: 'reach'; stage: string } | { kind: 'max' } {
  if (row.price === null) return { kind: 'max' };
  if (row.needs !== null) return { kind: 'reach', stage: row.needs };
  return { kind: 'buy', price: row.price };
}

/**
 * The locker: GEAR (boots, training, coach), TRAVEL (the tickets to the next stages), BOOSTS (the abilities, once
 * the second stage is reached) and BALLS. Built from HTML, CSS and drawn icons only.
 */
export class Locker {
  readonly el: HTMLElement;
  private tab: LockerTab = 'gear';
  private readonly body: HTMLElement;
  private readonly tabs: HTMLElement;

  constructor(private readonly h: LockerHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'locker';
    this.el.dir = 'auto';
    this.el.innerHTML = `
      <div class="locker-head">
        <button class="locker-back" type="button" data-act="back" aria-label="${tr('BACK')}">${GLYPH.map}</button>
        <h2 class="locker-title">${tr('LOCKER')}</h2>
        <span class="locker-coins">${GLYPH.coin}<bdi class="locker-coins-n"></bdi></span>
      </div>
      <div class="locker-tabs" role="tablist"></div>
      <div class="locker-body"></div>`;
    this.body = this.el.querySelector('.locker-body') as HTMLElement;
    this.tabs = this.el.querySelector('.locker-tabs') as HTMLElement;
    this.el.addEventListener('click', (e) => this.click(e));
    this.paintTabs();
  }

  /** Opens the locker on a tab, freshly drawn from the save. */
  show(tab: LockerTab): void {
    this.tab = tab;
    this.render();
  }

  /** Redraws the open tab after a purchase. */
  render(): void {
    const info = this.h.info();
    (this.el.querySelector('.locker-coins-n') as HTMLElement).textContent = String(info.coins);
    this.paintTabs();
    if (this.tab === 'gear') this.body.innerHTML = info.gear.map((row) => this.gearRow(row, info.coins)).join('');
    else if (this.tab === 'travel') this.body.innerHTML = info.travel.map((row) => this.travelRow(row, info.coins)).join('');
    else if (this.tab === 'boosts') this.body.innerHTML = this.boostRows(info);
    else this.body.innerHTML = `<button class="locker-balls btn" type="button" data-act="balls">${tr('BALLS')}</button>`;
  }

  private paintTabs(): void {
    const names: [LockerTab, string][] = [
      ['gear', 'GEAR'],
      ['travel', 'TRAVEL'],
      ['boosts', 'BOOSTS'],
      ['balls', 'BALLS'],
    ];
    this.tabs.innerHTML = names
      .map(([id, name]) => `<button class="locker-tab${id === this.tab ? ' is-on' : ''}" type="button" role="tab" aria-selected="${id === this.tab}" data-tab="${id}">${tr(name)}</button>`)
      .join('');
  }

  private gearRow(row: LockerInfo['gear'][number], coins: number): string {
    const def = UPGRADES.find((u) => u.id === row.id)!;
    const pips = Array.from({ length: row.max }, (_, i) => `<span class="locker-pip${i < row.level ? ' is-on' : ''}"></span>`).join('');
    const action = gearAction(row);
    const button =
      action.kind === 'max'
        ? `<span class="locker-state">${tr('MAX')}</span>`
        : action.kind === 'reach'
          ? `<span class="locker-state is-locked">${GLYPH.lock}${tr('REACH {stage}', { stage: tr(action.stage) })}</span>`
          : `<button class="locker-buy${coins < action.price ? ' is-dear' : ''}" type="button" data-act="buy-gear" data-id="${row.id}">${GLYPH.coin}<bdi>${action.price}</bdi></button>`;
    return `<div class="locker-row locker-gear">
      <div class="locker-words"><span class="locker-name">${tr(row.name)}</span><span class="locker-now">${tr(row.now)}</span>
      <span class="locker-pips">${pips}</span><span class="locker-hint">${tr(def.hint)}${row.next ? ` · ${tr('NEXT')}: ${tr(row.next)}` : ''}</span></div>
      ${button}
    </div>`;
  }

  private travelRow(row: LockerInfo['travel'][number], coins: number): string {
    const ticket = stageDef(row.stage).ticket!;
    const action =
      row.state === 'owned'
        ? `<span class="locker-state is-owned">${GLYPH.check}${tr('OWNED')}</span>`
        : row.state === 'locked'
          ? `<span class="locker-state is-locked">${GLYPH.lock}${tr('FINISH {stage}', { stage: tr(row.after) })}</span>`
          : `<button class="locker-buy${coins < row.price ? ' is-dear' : ''}" type="button" data-act="buy-ticket" data-stage="${row.stage}">${GLYPH.ticket}<bdi>${row.price}</bdi></button>`;
    return `<div class="locker-row locker-travel">
      <div class="locker-words"><span class="locker-name">${tr(row.destination)}</span><span class="locker-now">${tr(ticket.name)}</span></div>
      ${action}
    </div>`;
  }

  private boostRows(info: LockerInfo): string {
    if (!info.boosts.open) return `<p class="locker-note">${tr('REACH {stage}', { stage: tr(stageDef(2).name) })}</p>`;
    return info.boosts.items
      .map((b) => {
        const card = cardOf(b.id);
        return `<div class="locker-row locker-boost">
          <div class="locker-words"><span class="locker-name">${tr(card.name)}</span><span class="locker-now">${tr('OWNED {n}', { n: b.owned })}</span></div>
          <div class="locker-boost-buys">
            <button class="locker-buy" type="button" data-act="buy-boost" data-id="${b.id}" data-count="1">${GLYPH.coin}<bdi>×1 ${b.single}</bdi></button>
            <button class="locker-buy" type="button" data-act="buy-boost" data-id="${b.id}" data-count="5">${GLYPH.coin}<bdi>×5 ${b.pack}</bdi></button>
          </div>
          <img class="locker-boost-art" src="${ABILITY_ICON[b.id]}" alt="" draggable="false" />
        </div>`;
      })
      .join('');
  }

  private click(e: Event): void {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-tab],[data-act]');
    if (!target) return;
    if (target.dataset.tab) {
      this.tab = target.dataset.tab as LockerTab;
      this.render();
      return;
    }
    const act = target.dataset.act;
    let done = true;
    if (act === 'back') this.h.back();
    else if (act === 'balls') this.h.balls();
    else if (act === 'buy-gear') done = this.h.buyGear(target.dataset.id as UpgradeId);
    else if (act === 'buy-ticket') done = this.h.buyTicket(Number(target.dataset.stage) as Stage);
    else if (act === 'buy-boost') done = this.h.buyBoosts(target.dataset.id as Boost, Number(target.dataset.count));
    if (act && act.startsWith('buy') && !done) {
      target.classList.add('is-short');
      window.setTimeout(() => target.classList.remove('is-short'), 400);
    }
    if (act && act.startsWith('buy')) this.render();
  }
}
