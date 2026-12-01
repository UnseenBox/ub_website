import type { BonusId } from '../scoring/Bonus';
import { stageOfIndex, stageStart } from '../../data/career';
import type { Gift } from './Gifts';
/**
 * The rules of progress, with no browser, canvas or save file in sight: which levels are open,
 * what a goal pays, how many stars there are. Game, Overlay and the shell all ask here, so the
 * rules can be unit-tested and tuned in one place.
 */

/** The part of a level record the rules read. */
export interface ProgressRecord {
  goals: number;
  /** Skipped when stuck: the next level opens all the same. */
  skipped?: boolean;
  stars: number;
}

/** The part of the save the rules read. */
export interface ProgressSave {
  levels: Record<string, ProgressRecord | undefined>;
  /** A player of the old campaign starts with the second world open. */
  veteran?: boolean;
  /** The travel tickets bought: the stage each one takes the player into (stage 1 needs none). */
  tickets?: readonly number[];
}

/** The part of a level definition the rules read. */
export interface ProgressLevel {
  id: string;
}

/** The chapters are the worlds of the campaign, one stadium each: twelve chances in each of the first two, ten in each career stage after. */
export const CHAPTERS: ReadonlyArray<{ until: number; title: string }> = [
  { until: 12, title: 'THE HOUMA GROUND' },
  { until: 24, title: 'TOWN GROUND' },
  { until: 34, title: 'THE CITY STADIUM' },
  { until: 44, title: 'THE NATIONAL TEAM' },
  { until: 54, title: 'THE WORLD FINAL' },
];

/** The chapter a level (0-based index) belongs to, counted from 1. */
export function chapterOf(index: number): number {
  for (let i = 0; i < CHAPTERS.length; i++) if (index < CHAPTERS[i].until) return i + 1;
  return CHAPTERS.length;
}

/** English title of a chapter (1-based); `tr()` translates it where it is shown. */
export const chapterTitle = (chapter: number): string => CHAPTERS[Math.max(1, Math.min(CHAPTERS.length, chapter)) - 1].title;

/** Index of the first level of a chapter (1-based). */
export const chapterStart = (chapter: number): number => (chapter <= 1 ? 0 : CHAPTERS[Math.min(chapter, CHAPTERS.length) - 2].until);

/** A veteran of the old campaign may start anywhere up to the first chance of the second world. */
const VETERAN_OPEN = 12;

/**
 * A level is open once the one before it has been scored on or skipped. No stars gate anything; a veteran of the old
 * campaign also has everything up to the second world open.
 */
export function isLevelUnlocked(save: ProgressSave, levels: readonly ProgressLevel[], index: number): boolean {
  if (index === 0) return true;
  if (save.veteran && index <= VETERAN_OPEN) return true;
  // The first chance of a stage from the second on also needs that stage's ticket.
  const stage = stageOfIndex(index);
  if (stage > 1 && index === stageStart(stage) && !(save.tickets ?? []).includes(stage)) return false;
  const before = save.levels[levels[index - 1].id];
  return (before?.goals ?? 0) > 0 || before?.skipped === true;
}

/** Where a level sits in the campaign, as the player reads it: world and chance, `2-7`. */
export function levelNumber(index: number): string {
  const world = chapterOf(index);
  return `${world}-${index - chapterStart(world) + 1}`;
}

/** Stars across the whole career, plus whatever Free Kicks has earned. */
export function totalStars(save: ProgressSave, fkStars = 0): number {
  let sum = 0;
  for (const rec of Object.values(save.levels)) sum += rec?.stars ?? 0;
  return sum + fkStars;
}

/** Economy. Coins come from progress, never from replaying a level you have already beaten. */
export const FIRST_CLEAR_MIN_COINS = 10;
/** A first clear pays about a hundredth of its Crazy Score, but never less than the minimum. */
export const FIRST_CLEAR_SCORE_DIVISOR = 100;
/** Paid once for every star a level has ever shown, the first one included. */
export const STAR_COINS = 10;
/** The coin hanging in each alley: paid the first time it is hit, never again. */
export const LEVEL_COIN_VALUE = 10;

/**
 * What a level pays, by kind. The tutorial lessons keep the original numbers; after them, matches pay more
 * for every star and for the first clear, and a goal is worth more XP to the club.
 */
export const LESSON_REWARD = { starCoins: STAR_COINS, firstClearMin: FIRST_CLEAR_MIN_COINS, firstClearDivisor: FIRST_CLEAR_SCORE_DIVISOR, xpDivisor: 50 } as const;
export const MATCH_REWARD = { starCoins: 20, firstClearMin: 25, firstClearDivisor: 60, xpDivisor: 30 } as const;

/**
 * What a solo goal pays. `oldStars` is how many stars have already been paid for on this level
 * (`paidStars` in the save), `newStars` the best now. A replay that wins nothing new pays nothing.
 */
export function coinsForGoal(input: { firstClear: boolean; oldStars: number; newStars: number; total: number; match?: boolean }): number {
  const r = input.match ? MATCH_REWARD : LESSON_REWARD;
  const clear = input.firstClear ? Math.max(r.firstClearMin, Math.round(input.total / r.firstClearDivisor)) : 0;
  return clear + r.starCoins * Math.max(0, input.newStars - input.oldStars);
}

/** The two thresholds a level sets for its second and third star (`stars` in level data). */
export interface StarTargets {
  stars: readonly [number, number];
}

export interface NextStar {
  /** The star that is next to win: 2 or 3. */
  star: 2 | 3;
  /** The Crazy Score that wins it. */
  target: number;
}

/**
 * What the next star on a level needs, given the stars already won there (the stored best, not
 * this shot). `null` once all three are in.
 */
export function nextStarTarget(level: StarTargets, earned: number): NextStar | null {
  if (earned >= 3) return null;
  return earned >= 2 ? { star: 3, target: level.stars[1] } : { star: 2, target: level.stars[0] };
}

/** The next star of any level: a score to beat, or the level's task. */
export interface NextGoal {
  star: 2 | 3;
  target?: number;
  task?: BonusId;
}

/** `nextStarTarget` for a level with a task too: there each star is its own goal, kept in the record's mask. */
export function nextGoal(level: StarTargets & { task?: BonusId }, record: { stars: number; mask: number }): NextGoal | null {
  if (!level.task) return nextStarTarget(level, record.stars);
  if (!(record.mask & 2)) return { star: 2, target: level.stars[0] };
  if (!(record.mask & 4)) return { star: 3, task: level.task };
  return null;
}

/** What a goal did, for choosing the nudge toward a better one. */
export interface GoalFacts {
  bounces: number;
  /** The shot used something in the street (a wall prop, a mechanic) that scored a label. */
  street: boolean;
}

/** One line of advice toward the next star; `tr()` translates it. */
export function starHint(goal: GoalFacts): string {
  if (goal.bounces === 0) return 'BOUNCE IT OFF A WALL';
  if (!goal.street) return 'USE THE STREET';
  return 'GO CRAZIER';
}

/** Onboarding: the boost shop stays hidden until World 1 is done (0-based level index of 2-1). */
export const BOOST_INTRO_LEVEL = 12;

/** The store and the boosts bar stay hidden until World 1 is done: the first ten minutes are only football. */
export const shopOpen = (save: ProgressSave, levels: readonly ProgressLevel[]): boolean => {
  // Open once the stage before the second is cleared: the boss scored or skipped. A ticket is not needed to shop.
  if (save.veteran) return true;
  const boss = levels[BOOST_INTRO_LEVEL - 1];
  const rec = boss ? save.levels[boss.id] : undefined;
  return (rec?.goals ?? 0) > 0 || rec?.skipped === true;
};
/** The free MAGNET handed over with the boost introduction. */
export const BOOST_INTRO_FREE_MAGNETS = 1;
/** The level where the scoring tip about banks is shown, before its first shot (0-based: 1-5, OFF THE BOARDS). */
export const BANK_TIP_LEVEL = 4;

/** Keys of the one-time tips kept in `save.tips`. */
export type TipKey = 'bank' | 'labels' | 'chain';

/** The part of a ball the unlock rules read. */
export interface UnlockableSkin {
  id: string;
  need: number;
}

/** Balls the player has earned but has not been told about: open, not the free starter, not yet seen. */
export function unseenSkins<T extends UnlockableSkin>(total: number, skins: readonly T[], seen: readonly string[]): T[] {
  return skins.filter((s) => s.need > 0 && s.need <= total && !seen.includes(s.id));
}

/** Stars still missing for the next locked ball, or null when every ball is open. */
export function starsToNextSkin(total: number, skins: readonly UnlockableSkin[]): number | null {
  let best: number | null = null;
  for (const s of skins) if (Number.isFinite(s.need) && s.need > total && (best === null || s.need < best)) best = s.need;
  return best === null ? null : best - total;
}

/** Rewarded help: misses on one houma before the "stuck" offer (a free MAGNET for an ad) appears. */
export const STUCK_MISSES = 4;
/** The pause-menu +30 coins ad, replaced by the moments above. Flip to true only if the owner wants it kept as a fallback. */
export const PAUSE_REWARD_ENABLED = false;

export const isStuck = (misses: number): boolean => misses >= STUCK_MISSES;

/** Misses on one chance before the SKIP chip appears: the game never holds a player back. */
export const SKIP_MISSES = 8;

/** The first skip ever costs nothing; later ones cost an ad, and where there are no ads they stay free. */
export function skipIsFree(levels: Record<string, Partial<ProgressRecord> | undefined>, ads: boolean): boolean {
  return !ads || !Object.values(levels).some((r) => r?.skipped === true);
}


/** The one line under every end screen: the nearest thing still to be had. */
export type NextLine = { kind: 'ball'; stars: number } | { kind: 'stadium'; chances: number; name: string } | { kind: 'gift'; gift: Gift };

export function nextLine(o: { ball: number | null; stadium: { chances: number; name: string } | null; gift: Gift }): NextLine {
  if (o.ball !== null) return { kind: 'ball', stars: o.ball };
  return o.stadium ? { kind: 'stadium', ...o.stadium } : { kind: 'gift', gift: o.gift };
}

/** Chances still to be scored (or skipped) in the world of level `index`, or null in the last world: no stadium follows. */
export function chancesLeft(save: ProgressSave, levels: readonly ProgressLevel[], index: number): number | null {
  const world = chapterOf(index);
  if (world >= CHAPTERS.length) return null;
  return levels.slice(chapterStart(world), CHAPTERS[world - 1].until).filter((l) => !((save.levels[l.id]?.goals ?? 0) > 0 || save.levels[l.id]?.skipped)).length;
}

/** How far through the career a player is: the chances scored or skipped, in whole percent, 100 only when all are. */
export function completedPercent(records: Readonly<Record<string, { goals?: number; skipped?: boolean } | undefined>>, levels: readonly { id: string }[]): number {
  if (levels.length === 0) return 0;
  const done = levels.filter((l) => (records[l.id]?.goals ?? 0) > 0 || records[l.id]?.skipped).length;
  return Math.floor((done / levels.length) * 100);
}
