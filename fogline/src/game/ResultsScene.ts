import Phaser from 'phaser';
import { type BeatId, type IntroData, beatAfter } from '../data/storyBeats';
import { audio } from '../audio/AudioManager';
import { GearId, MISSIONS, MissionDef, RadioLine, missionById } from '../data/missions';
import { SKINS, type SkinId } from '../data/retention';
import { ModeOutcome, RunRewards } from '../systems/Retention';
import { MODS, SUPPORT, DEFENSES } from '../data/upgrades';
import { weaponById } from '../data/weapons';
import { gunPicture } from '../ui/gunTile';
import { skinTexture } from '../rendering/SkinArt';
import {
  BUNKER_STAR_FRACTION, LossFix, MissionOutcome, MissionResult, NextFight, applyLossFix, buyGun, lossFix, savingFor, campaignComplete, completionPercent, featuredBuy, gunStatus, gunsForSale, isActFinale,
  catsInMission, needsLoadout, nextFight, nextMission, playerPower, veteranMedals, workshopOpen,
} from '../systems/Campaign';
import { recruitById } from '../data/squad';
import { profile } from '../systems/Profile';
import { portal } from '../portal/Portal';
import { telemetry } from '../portal/telemetry';
import { RETRY_CASH_BONUS } from '../portal/adRules';
import { backdrop } from '../rendering/Margins';
import { VIEW } from './config';
import { bonusValue } from '../ui/messages';
import { ITEM_ICON, icon, iconWidth, type IconName } from '../ui/icons';
import { C, STENCIL, centreRow, chip, meter, pushButton, text, type Button, type Part } from '../ui/kit';
import { isTouchDevice } from './touchControls';
import { gunPrize, questPrize, showReveals, soldierPrize } from '../ui/prizeReveal';
import { NEXT_CARD_H, nextFightCard } from '../ui/nextFightCard';
import { questById } from '../data/quests';
import { questDone, type QuestOutcome } from '../systems/Quests';
import { relicById, toolById } from '../data/tools';
import { resultHeadline } from '../ui/catHeadline';
import { CURRENCY } from '../ui/currency';

export interface ResultsData {
  missionId: string;
  /** The mission as played (Fog Surge and Last Stand are generated, not looked up). */
  mission?: MissionDef;
  result: MissionResult;
  outcome: MissionOutcome | ModeOutcome;
  /** Contracts, Field Notes pages and skins this battle earned. */
  rewards?: RunRewards;
  /** Supplies for retaking a contested node today. */
  contested?: number;
  /** False in test mode: the result is shown but not kept. */
  saved: boolean;
  /** Why a lost mission was lost (bunker, asset, evacuation). */
  failReason?: string;
}

/** One thing a battle earned. */
interface Reward {
  icon: IconName;
  /** A gun's picture instead of the icon, in the skin named. */
  gun?: { id: string; skin?: SkinId };
  value: string;
  label: string;
  /** The headline reward gets a brass border. */
  first?: boolean;
  /** A goal being saved for: how far along, 0 to 1 (drawn as a bar). */
  goal?: number;
}

export function gearName(g: GearId | string): string {
  const [kind, id] = g.split(':');
  if (kind === 'mod') return MODS.find((m) => m.id === id)?.name ?? id;
  if (kind === 'support') return SUPPORT.find((s) => s.id === id)?.name ?? id;
  return DEFENSES.find((d) => d.id === id)?.name ?? id;
}

/** Where things sit. A win that leads on draws closer together, to make room for the next fight. */
interface Layout { title: number; stars: number; starSize: number; reasons: number; tiles: number; rewards: number; scale: number }
const ROOMY: Layout = { title: 66, stars: 168, starSize: 82, reasons: 232, tiles: 268, rewards: 398, scale: 1 };
const LEADS_ON: Layout = { title: 52, stars: 134, starSize: 68, reasons: 190, tiles: 214, rewards: 308, scale: 0.78 };
/** The top of the next fight's card, clear of the rewards above and the buttons below. */
const CARD_TOP = 618 - NEXT_CARD_H;

/** Mission results: stars, what earned them, Supplies, unlocks and what comes next. */
export class ResultsScene extends Phaser.Scene {
  private busy = false;
  /** A newly won gun is being shown: the buttons beneath wait for it. */
  private revealing = false;
  /** A story beat that plays before going on (a beat mission's first win). */
  private beat: BeatId | null = null;
  private saved = false;
  private suppliesValue: Phaser.GameObjects.Text | null = null;
  private next: NextFight | null = null;
  /** The buttons along the bottom, redrawn when the featured gun is bought. */
  private actions: Phaser.GameObjects.GameObject[] = [];
  /** What Enter does: the same as the biggest button. */
  private primary: () => void = () => undefined;
  /** The gun bought on this screen. */
  private bought: string | null = null;
  /** The gap between the buttons on the left and those on the right. */
  private gap = { from: 0, to: 0 };

  constructor() {
    super('Results');
  }

  create(data: ResultsData): void {
    this.busy = false;
    this.revealing = false;
    this.saved = data.saved;
    this.suppliesValue = null;
    this.actions = [];
    this.bought = null;
    const mission = data.mission ?? missionById(data.missionId)!;
    const mode = mission.mode;
    const { result, outcome } = data;
    const win = result.victory;
    this.input.setDefaultCursor('default');
    const beat = win && outcome.firstClear && data.saved && !mode ? beatAfter(mission.id) : null;
    this.beat = beat && !profile.get().beats.includes(beat) ? beat : null;

    const title = resultHeadline(
      { win, mode, home: result.cats ?? 0, taken: result.taken ?? 0 },
      data.failReason ?? 'BUNKER OVERRUN',
    );
    backdrop(this, win || mode === 'endless' ? C.night : 0x1a100e).setInteractive();
    this.next = data.saved ? nextFight(profile.get(), mission, win) : null;
    const at = this.next ? LEADS_ON : ROOMY;
    const heading = text(this, VIEW.centerX, at.title, title, {
      size: 64, font: STENCIL, color: win || mode === 'endless' ? C.title : C.red,
    }).setOrigin(0.5);
    if (heading.width > VIEW.width - 80) heading.setScale((VIEW.width - 80) / heading.width);
    if (mission.veteran) centreRow([chip(this, { icon: 'medal', text: 'VETERAN', tone: 'gold', size: 18 })], VIEW.centerX, 116);

    if (mode === 'side') this.drawQuest(mission.id, win);
    else if (mode) this.drawScore(mode, outcome as ModeOutcome, result.wavesCleared);
    else this.drawStars(mission.bonus, data, at);

    // Battle stats: an icon and a number each. Waves only matter when they were not all cleared.
    const tiles: [IconName, string][] = [];
    if (!win && mode !== 'endless') tiles.push(['wave', `${result.wavesCleared}/${result.totalWaves}`]);
    tiles.push(['skull', `${result.kills}`], ['head', `${result.headshots}`], ['gauge', `${Math.round(result.accuracy * 100)}%`]);
    if (result.vehicles !== undefined) tiles.push(['truck', `${result.saved}/${result.vehicles}`]);
    if (result.assetFraction !== undefined) tiles.push(['mast', `${Math.round(result.assetFraction * 100)}%`]);
    this.drawTiles(tiles, at.tiles, at.scale);

    const p = profile.get();
    this.drawRewards(this.rewards(data, mission), at.rewards, at.scale);
    if (this.next) this.drawNextFight(data, mission);

    // A defeat shows the power the player had against the threat of the mission.
    if (!win && !mode) this.drawGauge(playerPower(p), mission.threat, 548);
    if (!data.saved) centreRow([chip(this, { icon: 'cross', text: 'NOT SAVED', tone: 'muted', size: 16 })], VIEW.centerX, 600);

    this.drawActions(data, mission);
    this.input.keyboard!.on('keydown-ENTER', () => { if (!this.revealing) this.primary(); });
    // Optional rewarded ads (only in a CrazyGames build with ads on).
    if (data.saved) this.rewardOffers(data, mission.id, win, win ? (this.gap.from + this.gap.to) / 2 : VIEW.centerX + 60, VIEW.height - 52);

    // A gun, tool or keepsake won in this battle gets its own moment, once the stars have landed.
    const reward = mode === 'side' ? (outcome as QuestOutcome).reward : undefined;
    // A gun that can be bought on this screen needs no trip to the armory.
    const here = data.saved ? featuredBuy(p, mission, win) : null;
    const prizes = reward ? [questPrize(reward)] : mode ? [] : (outcome as MissionOutcome).unlockedWeapons.map((id) => (id === here
      ? gunPrize(id, undefined, `YOURS FOR ${gunStatus(p, id).cost} ${CURRENCY.label}`)
      : gunPrize(id, {
        label: 'ARMORY', icon: 'cart', go: () => {
          // The way out is held while a reveal plays; this button is the reveal's own way out.
          this.revealing = false;
          this.leave(() => this.scene.start('Workshop', { select: id }));
        },
      })));
    // A cat soldier freed this battle is shown first.
    if (!reward) prizes.unshift(...((outcome as MissionOutcome).unlockedRecruits ?? []).map(soldierPrize));
    if (prizes.length) {
      this.revealing = true;
      this.time.delayedCall(1300, () => showReveals(this, prizes, () => { this.revealing = false; }));
    }

    // CrazyGames: the portal's celebration for a boss kill, a finished act, a first three-star result.
    if (data.saved && win) {
      const proud = mission.objective.kind === 'boss' || (outcome.stars === 3 && outcome.previousStars < 3) || ((mode === 'surge' || mode === 'side') && outcome.firstClear);
      if (proud) portal.happytime();
      portal.reportCompleted(completionPercent(profile.get()));
    }
  }

  /** The way on: into the next battle, or back by the map where an act turns. */
  private goOn(data: ResultsData, mission: MissionDef): () => void {
    const next = this.next;
    return next?.straight ? () => this.fight(next.mission, mission.debrief) : () => this.toMap(data, mission);
  }

  private drawNextFight(data: ResultsData, mission: MissionDef): void {
    const card = nextFightCard(this, profile.get(), this.next!.mission, VIEW.centerX, CARD_TOP, this.noted('CARD', this.goOn(data, mission)));
    card.setAlpha(0).setY(CARD_TOP + 24);
    this.tweens.add({ targets: card, alpha: 1, y: CARD_TOP, duration: 300, delay: 1100, ease: 'Cubic.easeOut' });
  }

  /** The same action, counted as a press of the button named. */
  private noted(id: string, run: () => void): () => void {
    return () => {
      telemetry.track('button', { screen: 'results', id });
      run();
    };
  }

  /** Straight into a battle: by the loadout only when there is more to carry than fits. */
  private fight(m: MissionDef, debrief: RadioLine[]): void {
    this.leave(() => {
      audio.play('radio', { volume: 0.6 });
      if (needsLoadout(profile.get())) this.go('Loadout', { missionId: m.id, deploy: true, debrief });
      else this.go('Game', { missionId: m.id, debrief });
    });
  }

  /** Back to the map; or, after the last battle of a later act, to its epilogue. */
  private toMap(data: ResultsData, mission: MissionDef): void {
    const side = mission.mode === 'side';
    const { result, outcome } = data;
    const win = result.victory;
    // The Heart (Act 3) and the Bloom (Act 4) each end with an epilogue.
    const finale = win && outcome.firstClear && data.saved && !mission.mode && isActFinale(mission) && mission.act >= 3;
    const debrief = win && !mission.mode ? mission.debrief : [];
    this.leave(() => (finale
      ? this.go('Ending', { act: mission.act })
      : this.go('Map', side ? { act: mission.act } : { reveal: win && outcome.firstClear && data.saved ? mission.id : undefined, debrief })));
  }

  /** Goes on to a scene, by way of the story beat this win earned if there is one. */
  private go(scene: string, data: object): void {
    const beat = this.beat;
    this.beat = null;
    if (!beat) {
      this.scene.start(scene, data);
      return;
    }
    // The reunion is the end of the story: it leads into the last epilogue whatever was picked.
    const then = beat === 'reunion' ? { scene: 'Ending', data: { act: 5 } } : { scene, data };
    this.scene.start('Intro', { beat, then } satisfies IntroData);
  }

  private buy(id: string, data: ResultsData, mission: MissionDef): void {
    if (this.busy || this.revealing) return;
    let done = false;
    profile.update((d) => { done = buyGun(d, id) === 'ok'; });
    if (!done) return;
    audio.play('buy', { volume: 0.9 });
    this.bought = id;
    telemetry.track('buy', { item: id, supplies: profile.get().supplies, screen: 'results' });
    this.drawActions(data, mission);
  }

  /** Buys what a loss pointed at, and shows the screen again: the gauge has moved, and maybe there is more to buy. */
  private fixIt(fix: LossFix, data: ResultsData): void {
    if (this.busy || this.revealing) return;
    let done = false;
    profile.update((d) => { done = applyLossFix(d, fix); });
    if (!done) return;
    audio.play('buy', { volume: 0.9 });
    telemetry.track('buy', { item: fix.kind === 'gun' ? fix.id : fix.kind, supplies: profile.get().supplies, screen: 'results' });
    this.scene.restart(data);
  }

  /** The buttons: the way on at the bottom right, the others at the bottom left. */
  private drawActions(data: ResultsData, mission: MissionDef): void {
    for (const o of this.actions) o.destroy();
    this.actions = [];
    // A side quest leads back to the map, like a mission; surges and Last Stand to the HQ.
    const side = mission.mode === 'side';
    const mode = mission.mode === 'side' ? undefined : mission.mode;
    const win = data.result.victory;
    const p = profile.get();
    const toMap = (): void => this.toMap(data, mission);
    const retry = (): void => this.leave(() => this.scene.start('Game', { missionId: mission.id, veteran: mission.veteran }));
    const menu = (): void => this.leave(() => this.scene.start('Menu'));
    const y = VIEW.height - 52;
    const left: Button[] = [];
    const small = (o: Omit<Parameters<typeof pushButton>[3], 'h'>): void => {
      left.push(pushButton(this, 0, y, { h: 48, size: 20, ...o, onClick: this.noted(o.label ?? '', o.onClick) }));
    };
    let way: Parameters<typeof pushButton>[3];
    // The gun the next mission unlocks, shown beside the way on.
    let nextGun: string | null = null;
    // A gun worth buying right now takes the biggest button, and the way on steps beside it.
    const offer = data.saved && !this.bought ? featuredBuy(p, mission, win) : null;
    // A loss that found the player weaker than the mission asks points at what would change it.
    const fix = data.saved && !win && !mode && !side ? lossFix(p, mission) : null;
    if (mode) {
      const hq = (): void => this.leave(() => this.scene.start('HQ', { tab: mode === 'surge' ? 'surge' : 'endless' }));
      way = { icon: 'play', label: 'HQ', onClick: hq, tone: 'go' };
      small({ icon: 'replay', label: 'AGAIN', onClick: () => this.leave(() => this.scene.start('Game', { missionId: mission.id })) });
    } else if (win) {
      if (this.next) {
        // The card shows what comes next, so the button only has to say go.
        way = { icon: 'play', label: this.next.straight ? 'NEXT' : 'CONTINUE', onClick: this.goOn(data, mission), tone: 'go' };
      } else {
        const next = data.saved && !side && !campaignComplete(p) ? nextMission(p) : null;
        const prize = next ? next.firstClear.weapons[0] ?? null : null;
        const gear = next && !prize ? next.firstClear.gear[0] ?? null : null;
        const trail = gear ? ITEM_ICON[gear.split(':')[1]] : undefined;
        nextGun = prize;
        way = { icon: 'play', label: trail || prize ? 'NEXT:' : 'CONTINUE', trail, onClick: toMap, tone: 'go' };
      }
      small({ icon: 'replay', label: 'AGAIN', onClick: retry });
      // A gun the player can afford is a step away.
      const buyable = offer ? undefined : gunsForSale(p).find((id) => gunStatus(p, id).status === 'ok');
      if (buyable) small({ icon: 'cart', label: 'ARMORY', tone: 'brass', onClick: () => this.leave(() => this.scene.start('Workshop', { select: buyable })) });
      if (this.next?.straight) small({ icon: 'map', label: 'MAP', onClick: toMap });
    } else {
      way = { icon: 'replay', label: 'RETRY', onClick: retry, tone: 'go' };
      small(workshopOpen(p)
        ? { icon: 'cart', label: 'ARMORY', onClick: () => this.leave(() => this.scene.start('Workshop')), tone: 'brass' }
        : { icon: 'map', label: 'MAP', onClick: toMap });
    }
    small({ icon: 'home', label: 'MENU', onClick: menu });
    let x = 26;
    for (const b of left) {
      b.c.x = x + b.w / 2;
      x += b.w + 12;
    }
    const onward = { ...way, onClick: this.noted(way.label ?? '', way.onClick) };
    way = onward;
    if (offer) {
      way = { icon: 'cart', label: `BUY  ${gunStatus(p, offer).cost}`, trail: 'crate', tone: 'buy', onClick: this.noted('BUY', () => this.buy(offer, data, mission)) };
    } else if (fix) {
      const icon_ = fix.kind === 'gun' ? 'cart' : fix.kind === 'bunker' ? 'shield' : 'gauge';
      way = { icon: icon_, label: `${fix.kind === 'gun' ? 'BUY' : 'UPGRADE'}  ${fix.cost}`, trail: 'crate', tone: 'buy', onClick: this.noted('FIX', () => this.fixIt(fix, data)) };
    }
    const keyed = { ...way, h: 62, size: 28, key: isTouchDevice() ? undefined : 'ENTER' };
    const go = pushButton(this, 0, y - 6, keyed);
    go.c.x = VIEW.width - 26 - go.w / 2;
    this.primary = keyed.onClick;
    this.actions.push(go.c, ...left.map((b) => b.c));
    let edge = go.c.x - go.w / 2;
    // A gun beside the button: the one on offer, the one just bought, or the one next in line.
    const shown = offer ?? (fix?.kind === 'gun' ? fix.id : null) ?? this.bought ?? nextGun;
    if (shown) {
      const gx = edge - 44;
      this.actions.push(gunPicture(this, gx, y - 6, 62, shown, { locked: shown === nextGun }));
      this.actions.push(this.add.rectangle(gx, y - 6, 62, 62).setStrokeStyle(2, shown === this.bought ? C.health : C.brass));
      if (shown === this.bought) this.actions.push(icon(this, 'check', gx + 20, y - 26, 30, C.ok, { stroke: 3 }));
      edge = gx - 31;
    }
    if (offer || fix) {
      const label = fix ? 'RETRY' : this.next?.straight ? 'NEXT' : 'CONTINUE';
      const aside = pushButton(this, 0, y - 6, { ...onward, label, trail: undefined, tone: 'plain', h: 56, size: 24 });
      aside.c.x = edge - 14 - aside.w / 2;
      edge = aside.c.x - aside.w / 2;
      this.actions.push(aside.c);
    }
    this.gap = { from: x, to: edge };
  }

  /** Double the Supplies after any finish, or retry a loss with extra cash: the player's choice, never forced. */
  private rewardOffers(data: ResultsData, missionId: string, win: boolean, x: number, y: number): void {
    if (!portal.rewardReady) return;
    const supplies = data.outcome.supplies;
    let cx = x;
    if (supplies > 0) {
      const b = pushButton(this, cx, y, {
        h: 48, size: 18, icon: 'crate', label: `×2  +${supplies}  ▶ AD`, tone: 'brass',
        onClick: () => {
          b.c.disableInteractive().setAlpha(0.5);
          const ok = portal.rewarded(() => {
            profile.update((d) => {
              d.supplies += supplies;
              d.suppliesEarned += supplies;
            });
            audio.play('buy', { volume: 0.8 });
            this.suppliesValue?.setText(`+${Number(this.suppliesValue.text.slice(1)) + supplies}`);
          }, () => b.c.destroy());
          if (!ok) b.c.destroy();
        },
      });
      cx += b.w + 12;
    }
    if (!win) {
      const r = pushButton(this, cx + 20, y, {
        h: 48, size: 18, icon: 'cash', label: `+${Math.round(RETRY_CASH_BONUS * 100)}%  ▶ AD`, tone: 'brass',
        onClick: () => {
          r.c.disableInteractive().setAlpha(0.5);
          let granted = false;
          const ok = portal.rewarded(() => { granted = true; }, () => {
            if (granted) this.leave(() => this.scene.start('Game', { missionId, bonusCash: RETRY_CASH_BONUS }), false);
            else r.c.destroy();
          });
          if (!ok) r.c.destroy();
        },
      });
    }
  }

  /** Three big stars; under each, the reason as an icon and a short value. */
  private drawStars(goal: Parameters<typeof bonusValue>[0], data: ResultsData, at: Layout): void {
    const { outcome, result } = data;
    const xs = [-122, 0, 122].map((d) => VIEW.centerX + d);
    xs.forEach((x, i) => {
      const lit = i < outcome.stars;
      const star = icon(this, 'star', x, at.stars, at.starSize, lit ? 0x000000 : C.lineStrong, { fill: lit ? C.star : C.track, stroke: 1.3 });
      if (lit) {
        const full = star.scale;
        star.setScale(0);
        this.tweens.add({ targets: star, scale: full, duration: 260, delay: 350 + i * 260, ease: 'Back.Out', onStart: () => audio.play('ui_click', { volume: 0.8, rate: 1 + i * 0.12 }) });
      }
    });
    const reasons: [boolean, IconName, string][] = [
      [result.victory, 'check', ''],
      [outcome.bunkerStar, 'shield', `${Math.round(BUNKER_STAR_FRACTION * 100)}%`],
      [outcome.bonusMet, 'head', bonusValue(goal)],
    ];
    if (goal.kind !== 'headshots') {
      reasons[2][1] = goal.kind === 'accuracy' ? 'gauge' : goal.kind === 'saveAll' ? 'truck' : goal.kind === 'assetHealth' ? 'mast' : ITEM_ICON[goal.id];
    }
    reasons.forEach(([ok, name, value], i) => {
      const color = ok ? 0xd8d0b4 : C.lineStrong;
      const t = value ? text(this, 0, at.reasons, value, { size: 20, color, bold: true }).setOrigin(0, 0.5) : null;
      const size = 28;
      const w = iconWidth(name, size) + (t ? 8 + t.width : 0);
      icon(this, name, xs[i] - w / 2 + iconWidth(name, size) / 2, at.reasons, size, color);
      t?.setX(xs[i] - w / 2 + iconWidth(name, size) + 8);
    });
  }

  /** A side quest: its prize, instead of stars. */
  private drawQuest(id: string, win: boolean): void {
    const q = questById(id)!;
    const def = q.reward.kind === 'tool' ? toolById(q.reward.id)! : relicById(q.reward.id)!;
    const held = win || questDone(profile.get(), id);
    const color = q.reward.kind === 'tool' ? toolById(q.reward.id)!.color : C.gold;
    icon(this, ITEM_ICON[q.reward.id], VIEW.centerX, 164, 86, held ? color : C.lineStrong);
    centreRow([chip(this, { icon: held ? 'check' : 'lock', text: def.name.toUpperCase(), tone: held ? 'green' : 'muted', size: 20 })], VIEW.centerX, 232);
  }

  /** Fog Surge and Last Stand: the score and today's or all-time best instead of stars. */
  private drawScore(mode: 'surge' | 'endless', o: ModeOutcome, wave: number): void {
    const big = mode === 'surge' ? o.score.toLocaleString('en-US') : `WAVE ${wave}`;
    text(this, VIEW.centerX, 160, big, { size: 70, color: C.star, font: STENCIL }).setOrigin(0.5);
    const best = mode === 'surge' ? o.best.toLocaleString('en-US') : `${o.best}`;
    centreRow([chip(this, {
      icon: 'star', text: o.newBest && o.score > 0 ? `NEW BEST ${best}` : `BEST ${best}`, tone: o.newBest ? 'green' : 'plain', size: 20,
    })], VIEW.centerX, 226);
    if (o.newBest && o.score > 0) audio.play('wave_clear', { volume: 0.6, rate: 1.2 });
  }

  private drawTiles(tiles: [IconName, string][], top: number, scale: number): void {
    const gap = 13, h = 106;
    const parts: Part[] = tiles.map(([name, value]) => {
      const t = text(this, 0, 75, value, { size: 36, font: STENCIL }).setOrigin(0.5);
      const w = Math.max(128, Math.ceil(t.width + 40));
      t.x = w / 2;
      const bg = this.add.rectangle(0, 0, w, h, C.tile).setOrigin(0).setStrokeStyle(1, C.lineSoft);
      return { c: this.add.container(0, 0, [bg, icon(this, name, w / 2, 31, 34, C.soft), t]), w, h };
    });
    this.placeRow(parts, top, gap, scale);
  }

  /** A row of cards, centred, shrunk to `most` and further if it would not fit. */
  private placeRow(parts: Part[], top: number, gap: number, most: number): void {
    const width = parts.reduce((s, q) => s + q.w, 0) + gap * Math.max(0, parts.length - 1);
    const scale = Math.min(most, (VIEW.width - 60) / Math.max(1, width));
    let x = VIEW.centerX - (width * scale) / 2;
    for (const q of parts) {
      q.c.setPosition(x, top).setScale(scale);
      x += (q.w + gap) * scale;
    }
  }

  /** What was earned, one card each: the item's icon, a number or name, a small word. */
  private drawRewards(rewards: Reward[], top: number, scale: number): void {
    const gap = 13, h = 126;
    const parts: Part[] = rewards.map((r, i) => {
      const value = text(this, 0, 76, r.value, { size: 28, font: STENCIL }).setOrigin(0.5);
      const label = text(this, 0, 106, r.label, { size: 14, color: C.soft, bold: true, spacing: 1 }).setOrigin(0.5);
      const w = Math.max(138, Math.ceil(Math.max(value.width, label.width) + 32));
      value.x = label.x = w / 2;
      if (r.first) this.suppliesValue = value;
      const bg = this.add.rectangle(0, 0, w, h, C.raised).setOrigin(0).setStrokeStyle(2, r.first ? C.brass : C.lineReward);
      const picture = r.gun
        ? gunPicture(this, w / 2, 36, 60, r.gun.id, { source: skinTexture(this, weaponById(r.gun.id).viewTexture, r.gun.skin ?? '') })
        : icon(this, r.icon, w / 2, 35, 44, C.brass);
      const parts: Phaser.GameObjects.GameObject[] = [bg, picture, value, label];
      if (r.goal !== undefined) {
        const g = this.add.graphics();
        meter(g, 16, 91, w - 32, 7, r.goal, C.brass);
        parts.push(g);
      }
      const c = this.add.container(0, 0, parts).setAlpha(0);
      this.tweens.add({ targets: c, alpha: 1, duration: 220, delay: 900 + i * 120 });
      return { c, w, h };
    });
    // A very good battle can earn many things: the row shrinks to stay on screen.
    this.placeRow(parts, top, gap, scale);
  }

  private rewards(data: ResultsData, mission: MissionDef): Reward[] {
    const p = profile.get();
    const rw = data.rewards;
    const mode = mission.mode === 'side' ? undefined : mission.mode;
    const outcome = data.outcome;
    // Last Stand milestones get cards of their own, so the first card shows the rest.
    const milestones = mode ? (outcome as ModeOutcome).milestones : [];
    const base = outcome.supplies - milestones.reduce((n, ms) => n + ms.supplies, 0);
    const out: Reward[] = [{
      icon: 'crate',
      value: `+${base}`,
      label: outcome.firstClear ? (mode === 'surge' ? 'FIRST TODAY' : mode ? CURRENCY.label : 'FIRST CLEAR') : CURRENCY.label,
      first: true,
    }];
    if (data.contested) out.push({ icon: 'flame', value: `+${data.contested}`, label: 'RETAKEN' });
    // The cats this battle: home, carried off, and the medal for every one of them home.
    const home = data.result.cats ?? 0, taken = data.result.taken ?? 0;
    if (home > 0) out.push({ icon: 'cat', value: `${home}`, label: 'CATS HOME' });
    if (taken > 0) out.push({ icon: 'cat', value: `${taken}`, label: 'TAKEN' });
    if (!mode && data.saved && taken === 0 && home > 0 && home >= catsInMission(mission)) out.push({ icon: 'medal', value: 'EVERY', label: 'CAT HOME' });
    if (mode) {
      for (const ms of milestones) out.push({ icon: 'wave', value: `+${ms.supplies}`, label: `WAVE ${ms.wave}` });
    } else {
      const o = outcome as MissionOutcome;
      if (o.veteranMedal) out.push({ icon: 'medal', value: `${veteranMedals(p)}/${MISSIONS.length}`, label: 'VETERAN' });
      for (const w of o.unlockedWeapons) out.push({ icon: 'cart', gun: { id: w }, value: weaponById(w).shortName, label: 'UNLOCKED' });
      for (const g of o.unlockedGear) {
        const id = g.split(':')[1];
        const short = MODS.find((m) => m.id === id)?.short ?? gearName(g).split(' ').pop()!.toUpperCase();
        out.push({ icon: ITEM_ICON[id], value: short, label: 'UNLOCKED' });
      }
      for (const r of o.unlockedRecruits ?? []) out.push({ icon: 'people', value: recruitById(r)!.name.split(' ')[0].toUpperCase(), label: 'JOINS' });
    }
    for (const c of rw?.contracts ?? []) out.push({ icon: 'check', value: `+${c.reward}`, label: 'CONTRACT' });
    if (rw?.setBonus) out.push({ icon: 'check', value: `+${rw.setBonus}`, label: 'ALL THREE' });
    if (rw?.codex.length) out.push({ icon: 'book', value: `+${rw.codex.reduce((n, c) => n + c.supplies, 0)}`, label: 'FIELD NOTES' });
    // A gun on sale that is not yet paid for: how close the player is.
    const saving = !mode && data.result.victory && data.saved ? savingFor(p) : null;
    if (saving) out.push({ icon: 'cart', gun: { id: saving.id }, value: `${saving.have}/${saving.cost}`, label: 'SAVING UP', goal: Math.min(1, saving.have / saving.cost) });
    for (const skin of rw?.skins ?? []) out.push({ icon: 'cart', gun: { id: skin.weapon, skin: skin.skin }, value: SKINS[skin.skin].name.toUpperCase(), label: 'NEW SKIN' });
    return out;
  }

  /** Power against threat: the bar is the player's power, the red mark the mission's threat. */
  private drawGauge(power: number, threat: number, y: number): void {
    const w = 440, x = VIEW.centerX - w / 2;
    const max = Math.max(power, threat) * 1.25;
    const g = this.add.graphics();
    meter(g, x, y, w, 18, power / max, 0xe0b040);
    g.fillStyle(0xff7a5a, 1).fillRect(x + w * (threat / max) - 2, y - 8, 5, 34);
    text(this, x, y + 24, `POWER ${power}`, { size: 17, color: 0xc8c2a6, bold: true });
    text(this, x + w, y + 24, `${threat}`, { size: 17, color: 0xff7a5a, bold: true }).setOrigin(1, 0);
  }

  /** Leaves the results; a CrazyGames midgame break may run first (never in the first missions, three minutes apart). */
  private leave(then: () => void, allowBreak = true): void {
    if (this.busy || this.revealing) return;
    this.busy = true;
    this.scene.stop('Game');
    const wins = Object.values(profile.get().missions).filter((r) => r.wins > 0).length;
    if (allowBreak && this.saved && portal.midgame(wins, then)) return;
    then();
  }
}
