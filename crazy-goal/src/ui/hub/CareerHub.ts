import './hub.css';
import type { Kit } from '../../../data/clubs';
import type { Stage } from '../../../data/career';
import type { RoadState } from '../../progression/Career';
import { rtl, tr } from '../../core/i18n';
import { logoSvg } from '../Logo';
import { GLYPH } from './glyphs';
import { roadFill } from './road';
import { shirtSvg } from './shirt';

/** What the hub shows. The Game builds it from the save; the hub never reads the save itself. */
export interface HubInfo {
  coins: number;
  level: { n: number; xp: number; need: number };
  stage: Stage;
  /** The stage's name, as the road and the card show it (English; `tr()` translates it). */
  stageName: string;
  /** The player's title (English; `tr()` translates it). */
  title: string;
  kit: Kit;
  road: { stage: Stage; name: string; state: RoadState }[];
  /** The chances done in the current stage, out of all of them: the road's line fills with it. */
  progress: { done: number; total: number };
  /** The main button: the next chance, or the travel ticket that must be bought first. */
  next: { kind: 'play'; number: string; name: string } | { kind: 'travel'; ticket: string; price: number; short: number };
  rush: { unlocked: boolean; after: string; best: number };
  matchday: { streak: number; played: boolean };
  missions: { done: number; total: number };
  /** A new ball, or a gear level the coins can buy: the locker tile shows a dot. */
  lockerNews: boolean;
  /** The duel tile shows only where the server is reachable (not on portals). */
  duel: boolean;
}

export interface HubHandlers {
  play(): void;
  travel(): void;
  map(): void;
  rush(): void;
  matchday(): void;
  missions(): void;
  locker(): void;
  settings(): void;
  duel(): void;
}

/**
 * THE DREAM's career hub, the main menu: the player's card (shirt, title, stage, level), the road of five stages, the
 * main button (the next chance, or the ticket to travel), and four tiles (GOAL RUSH, MATCHDAY, MISSIONS, LOCKER).
 * Built from HTML, CSS and drawn icons only.
 */
export class CareerHub {
  readonly el: HTMLElement;

  constructor(private readonly h: HubHandlers) {
    this.el = document.createElement('div');
    this.el.className = 'hub';
    this.el.dir = rtl ? 'rtl' : 'ltr';
    this.el.innerHTML = `
      <div class="hub-top">
        <button class="hub-gear hub-round" type="button" aria-label="${tr('SETTINGS')}">${GLYPH.gear}</button>
        <div class="hub-mark">${logoSvg('hub-logo')}</div>
        <div class="hub-coins" aria-label="">${GLYPH.coin}<bdi class="hub-coin-n">0</bdi></div>
      </div>
      <div class="hub-main">
        <div class="hub-left">
          <div class="hub-card hub-player">
            <div class="hub-shirt"></div>
            <div class="hub-title"></div>
            <div class="hub-stage"></div>
            <div class="hub-level"><span class="hub-level-n"></span><span class="hub-bar"><span class="hub-fill"></span></span></div>
          </div>
          <div class="hub-card hub-journey">
            <div class="hub-journey-head">
              <span class="hub-journey-title">${tr('CAREER ROAD')}</span>
              <span class="hub-journey-count"><bdi></bdi></span>
            </div>
            <div class="hub-road"></div>
          </div>
          <button class="hub-play" type="button">
            <span class="hub-play-icon"></span>
            <span class="hub-play-label"></span>
            <span class="hub-play-sub"></span>
          </button>
          <button class="hub-map" type="button"><span class="hub-glyph">${GLYPH.map}</span><span>${tr('CAREER MAP')}</span></button>
        </div>
        <div class="hub-right">
          <div class="hub-tiles">
            <button class="hub-tile hub-tile-rush" type="button"><span class="hub-glyph">${GLYPH.bolt}</span><span class="hub-tile-name">${tr('GOAL RUSH')}</span><span class="hub-tile-status"></span></button>
            <button class="hub-tile hub-tile-matchday" type="button"><span class="hub-glyph">${GLYPH.calendar}</span><span class="hub-tile-name">${tr('MATCHDAY')}</span><span class="hub-tile-status"></span></button>
            <button class="hub-tile hub-tile-missions" type="button"><span class="hub-glyph">${GLYPH.list}</span><span class="hub-tile-name">${tr('MISSIONS')}</span><span class="hub-tile-status"></span></button>
            <button class="hub-tile hub-tile-locker" type="button"><span class="hub-glyph">${GLYPH.shirt}</span><span class="hub-tile-name">${tr('LOCKER')}</span><span class="hub-tile-status"></span><span class="hub-dot" hidden></span></button>
          </div>
          <button class="hub-duel" type="button">${tr('DUEL A FRIEND')}</button>
        </div>
      </div>`;
    this.on('.hub-gear', () => this.h.settings());
    this.on('.hub-play', () => this.h.play());
    this.on('.hub-map', () => this.h.map());
    this.on('.hub-tile-rush', () => this.h.rush());
    this.on('.hub-tile-matchday', () => this.h.matchday());
    this.on('.hub-tile-missions', () => this.h.missions());
    this.on('.hub-tile-locker', () => this.h.locker());
    this.on('.hub-duel', () => this.h.duel());
  }

  /** Redraws the hub from the Game's view of the career. */
  render(info: HubInfo): void {
    this.q('.hub-coin-n').textContent = String(info.coins);
    this.q('.hub-coins').setAttribute('aria-label', tr('{n} COINS', { n: info.coins }));
    this.q('.hub-shirt').innerHTML = shirtSvg(info.kit, 10, 72);
    this.q('.hub-title').textContent = tr(info.title);
    this.q('.hub-stage').textContent = tr(info.stageName);
    this.q('.hub-level-n').textContent = tr('LV {n}', { n: info.level.n });
    this.q<HTMLElement>('.hub-fill').style.width = `${Math.min(100, Math.round((info.level.xp / info.level.need) * 100))}%`;

    const road = this.q('.hub-road');
    const fills = roadFill(info.road, info.progress);
    road.innerHTML = info.road
      .map((stop, i) => {
        const icon = stop.state === 'done' ? GLYPH.check : stop.state === 'locked' ? GLYPH.lock : stop.state === 'next' ? GLYPH.ticket : `<b>${stop.stage}</b>`;
        // The stretch of line that arrives at this stop.
        const line = i > 0 ? `<span class="hub-link"><span style="width:${fills[i - 1]}%"></span></span>` : '';
        return `<div class="hub-stop is-${stop.state}">${line}<div class="hub-node is-${stop.state}">${icon}</div><span class="hub-node-name">${tr(stop.name)}</span></div>`;
      })
      .join('');
    this.q('.hub-journey-count bdi').textContent = `${info.progress.done} / ${info.progress.total}`;

    const play = this.q<HTMLButtonElement>('.hub-play');
    const travel = info.next.kind === 'travel';
    play.classList.toggle('is-travel', travel);
    this.q('.hub-play-icon').innerHTML = travel ? GLYPH.ticket : GLYPH.play;
    if (info.next.kind === 'play') {
      this.q('.hub-play-label').textContent = tr('PLAY');
      this.q('.hub-play-sub').textContent = `${info.next.number} · ${tr(info.next.name)}`;
      play.setAttribute('aria-label', `${tr('PLAY')}, ${info.next.number} · ${tr(info.next.name)}`);
    } else {
      this.q('.hub-play-label').textContent = tr('TRAVEL');
      const sub = info.next.short > 0 ? tr('NEED {n} MORE COINS', { n: info.next.short }) : `${tr(info.next.ticket)} · ${info.next.price}`;
      this.q('.hub-play-sub').textContent = sub;
      play.setAttribute('aria-label', `${tr('TRAVEL')}, ${tr(info.next.ticket)}`);
    }

    const rush = this.q<HTMLButtonElement>('.hub-tile-rush');
    rush.disabled = !info.rush.unlocked;
    rush.classList.toggle('is-locked', !info.rush.unlocked);
    this.q('.hub-tile-rush .hub-tile-status').textContent = info.rush.unlocked ? tr('BEST {n}', { n: info.rush.best }) : tr('AFTER {level}', { level: info.rush.after });

    this.q('.hub-tile-matchday .hub-tile-status').textContent = info.matchday.played || info.matchday.streak > 0 ? tr('DAY STREAK {n}', { n: info.matchday.streak }) : tr('TODAY');

    const missions = info.missions.done === info.missions.total ? tr('DONE') : `⁦${info.missions.done} / ${info.missions.total}⁩`;
    this.q('.hub-tile-missions .hub-tile-status').textContent = missions;
    this.q('.hub-tile-locker .hub-tile-status').textContent = tr('COINS {n}', { n: info.coins });
    this.q('.hub-tile-locker .hub-dot').toggleAttribute('hidden', !info.lockerNews);
    this.q('.hub-duel').hidden = !info.duel;
  }

  /** Puts the keyboard and screen-reader focus on the main button. */
  focusPlay(): void {
    this.q<HTMLButtonElement>('.hub-play').focus({ preventScroll: true });
  }

  private q<T extends HTMLElement = HTMLElement>(selector: string): T {
    const node = this.el.querySelector<T>(selector);
    if (!node) throw new Error(`hub: no ${selector}`);
    return node;
  }

  private on(selector: string, action: () => void): void {
    this.q(selector).addEventListener('click', action);
  }
}
