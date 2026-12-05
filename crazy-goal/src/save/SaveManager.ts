import { STORE } from '../edition';
import type { Boost } from '../abilities/Cards';
import { SKINS } from '../ball/Skins';
import { noUpgrades, UPGRADE_MAX, type UpgradeLevels } from '../progression/Upgrades';
import { parseMissions, type MissionsState } from '../progression/Missions';
import { CLUB_START, xpToNext, type Club } from '../progression/Club';
import { WORLD_COUNT } from '../progression/Worlds';
import { freshLeague, parseLeague, type League } from '../progression/League';

const KEY = `${STORE}save`;
/**
 * Version 2 added the economy and onboarding fields; version 3 moved to the two worlds of chances. A save is never
 * wiped for being a different version: older ones are migrated, newer ones keep every field this build understands.
 */
export const SAVE_VERSION = 4;

/** Goals in the old campaign that make a player a veteran. */
const VETERAN_GOALS = 10;

export interface LevelRecord {
  best: number;
  attempts: number;
  goals: number;
  /** Best star rating so far, 0 to 3. */
  stars: number;
  /** The level's coin has been collected once, ever. */
  coin: boolean;
  /** Stars already paid out in coins (never pay for the same star twice). */
  paidStars: number;
  /** The match's bonus objective was met once, and its coins were paid then. */
  bonus: boolean;
  /** The stars of a chance with a task, as bits (see ScoreSystem.starMask). 0 on other levels. */
  mask: number;
  /** The player skipped it when stuck. */
  skipped: boolean;
}

export interface SaveData {
  version: number;
  levels: Record<string, LevelRecord>;
  muted: boolean;
  /** Volumes, 0 to 1. */
  sound: number;
  music: number;
  /** Id of the chosen ball (see Skins). */
  skin: string;
  /** coins: earned by progress (first clears, new stars), spent on shot abilities. */
  coins: number;
  /** One-time tips already shown. */
  tips: string[];
  /** The boost column has been introduced. */
  boostIntro: boolean;
  /** Free boost charges, spent before any coins. */
  freeBoosts: Partial<Record<Boost, number>>;
  /** Skins the player has already been told about (toast / NEW dot). */
  seenSkins: string[];
  /** Shot upgrades bought in the store, 0 to 3 each. */
  upgrades: UpgradeLevels;
  /** CLUB LEVEL: the level and the XP into it. */
  club: Club;
  /** Balls a club level has unlocked for free, on top of the ones the stars open. */
  grantedSkins: string[];
  /** STREET LEAGUE: the season in progress, the table standing, and the last season's prize. */
  league: League;
  /** WORLDS: the worlds whose boss match has been cleared (each one pays its reward once). */
  worlds: number[];
  /** GOAL RUSH (FRENZY before it): the best run. */
  rushBest: number;
  /** The records of the old campaign's matches, kept when the worlds replaced them. */
  legacy: Record<string, LevelRecord>;
  /** A player of the old campaign: starts with the second world open and knows the moves. */
  veteran: boolean;
  /** The moves the player has been taught, so their controls show. */
  taught: { bend: boolean; air: boolean; pass: boolean };
  /** MATCHDAY: the last day played (`YYYY-MM-DD`) and the days in a row. */
  daily: { lastDay: string; streak: number };
  /** The gift calendar: the last day a gift was taken and how many have been. */
  gifts: { lastDay: string; claimed: number };
  /** DAILY MISSIONS: today's three and whether their bonus is paid. Null until the first one is started. */
  missions: MissionsState | null;
  /** The travel tickets bought: the stage each one takes the player into (stage 1 needs none). */
  tickets: number[];
  /** The stages whose story card has been shown. */
  story: number[];
}

const freshLevel = (): LevelRecord => ({ best: 0, attempts: 0, goals: 0, stars: 0, coin: false, paidStars: 0, bonus: false, mask: 0, skipped: false });

const fresh = (): SaveData => ({
  version: SAVE_VERSION,
  levels: {},
  muted: false,
  sound: 0.3,
  music: 0.2,
  skin: 'tex-hex',
  coins: 0,
  tips: [],
  boostIntro: false,
  freeBoosts: {},
  seenSkins: [],
  upgrades: noUpgrades(),
  club: { ...CLUB_START },
  grantedSkins: [],
  league: freshLeague(new Date()),
  worlds: [],
  rushBest: 0,
  legacy: {},
  veteran: false,
  taught: { bend: false, air: false, pass: false },
  daily: { lastDay: '', streak: 0 },
  gifts: { lastDay: '', claimed: 0 },
  missions: null,
  tickets: [],
  story: [],
});

const volume = (v: unknown, fallback: number): number => (typeof v === 'number' && v >= 0 && v <= 1 ? v : fallback);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
/** The stages (2 to 5) in a list of numbers, once each. */
const stages = (v: unknown): number[] => (Array.isArray(v) ? [...new Set(v.map((x) => num(x)))].filter((x) => Number.isInteger(x) && x >= 2 && x <= 5) : []);

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

const BOOSTS: readonly Boost[] = ['fire', 'magnet', 'rubber'];

const day = (v: unknown): string => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

const starsOf = (levels: Record<string, LevelRecord>): number => Object.values(levels).reduce((n, r) => n + r.stars, 0);

/** The well formed level records. A version 1 star was always paid for in goal coins, so it counts as paid. */
function records(raw: unknown, v1: boolean): Record<string, LevelRecord> {
  const out: Record<string, LevelRecord> = {};
  if (!isRecord(raw)) return out;
  for (const [id, rec] of Object.entries(raw)) {
    if (!isRecord(rec)) continue;
    const stars = Math.min(3, num(rec.stars));
    out[id] = {
      best: num(rec.best),
      attempts: num(rec.attempts),
      goals: num(rec.goals),
      stars,
      coin: rec.coin === true,
      bonus: rec.bonus === true,
      mask: Math.min(7, num(rec.mask)),
      skipped: rec.skipped === true,
      paidStars: v1 || rec.paidStars === undefined ? stars : Math.min(3, num(rec.paidStars)),
    };
  }
  return out;
}

/** Whether the player has ever scored, in this career or the one before it: someone who has is not new. */
export const hasScored = (data: SaveData): boolean => [...Object.values(data.levels), ...Object.values(data.legacy)].some((r) => r.goals > 0);

/**
 * Reads whatever is stored and keeps only what is well formed. Version 1 is migrated, a version
 * from the future still yields every field this build knows; only unreadable JSON throws.
 */
export function parseSave(raw: string | null): SaveData {
  if (!raw) return fresh();
  const data: unknown = JSON.parse(raw);
  if (!isRecord(data)) return fresh();
  // Only our own saves carry a numeric version; anything else is not ours to migrate.
  if (typeof data.version !== 'number' || data.version < 1) return fresh();
  const legacy = data.version === 1;
  const out = fresh();
  out.muted = data.muted === true;
  out.sound = volume(data.sound, out.sound);
  out.music = volume(data.music, out.music);
  out.coins = num(data.coins);
  if (typeof data.skin === 'string') out.skin = data.skin;
  const old = data.version < 3;
  if (old) {
    // The old campaign is gone: its records are kept aside, and the player starts the worlds fresh.
    out.legacy = records(data.levels, legacy);
  } else {
    out.levels = records(data.levels, false);
    out.legacy = records(data.legacy, false);
  }
  out.tips = strings(data.tips);
  out.boostIntro = data.boostIntro === true;
  if (isRecord(data.freeBoosts)) {
    for (const id of BOOSTS) {
      const n = Math.floor(num(data.freeBoosts[id]));
      if (n > 0) out.freeBoosts[id] = n;
    }
  }
  if (isRecord(data.club)) {
    const level = Math.max(1, Math.floor(num(data.club.level)));
    // Never more XP than the level holds: a bad value must not level up silently on load.
    out.club = { level, xp: Math.min(num(data.club.xp), xpToNext(level) - 1) };
  }
  out.grantedSkins = strings(data.grantedSkins);
  out.league = parseLeague(data.league, new Date());
  out.rushBest = Math.floor(num(old ? data.frenzyBest : data.rushBest));
  // The old worlds' trophies belong to the old campaign.
  if (!old && Array.isArray(data.worlds)) {
    out.worlds = [...new Set(data.worlds.map((w) => num(w)))].filter((w) => Number.isInteger(w) && w >= 1 && w <= WORLD_COUNT);
  }
  if (isRecord(data.upgrades)) {
    for (const id of ['power', 'curl', 'aim'] as const) out.upgrades[id] = Math.min(UPGRADE_MAX, Math.floor(num(data.upgrades[id])));
  }
  if (legacy) {
    // A v1 player who has already played houma 6 had the boost column all along: no introduction.
    const six = out.legacy['houma-06'];
    out.boostIntro = !!six && (six.attempts > 0 || six.goals > 0);
    // Everything a v1 player has already earned is old news, not a surprise to announce.
    out.seenSkins = SKINS.filter((s) => s.need <= starsOf(out.legacy)).map((s) => s.id);
  } else {
    out.seenSkins = strings(data.seenSkins);
  }
  if (old) {
    // Every ball the old stars had unlocked stays the player's, for good.
    const stars = starsOf(out.legacy);
    for (const s of SKINS) if (s.need > 0 && s.need <= stars && !out.grantedSkins.includes(s.id)) out.grantedSkins.push(s.id);
    out.veteran = Object.values(out.legacy).reduce((n, r) => n + r.goals, 0) >= VETERAN_GOALS;
    if (out.veteran) out.taught = { bend: true, air: true, pass: true };
  } else {
    out.veteran = data.veteran === true;
    const t = isRecord(data.taught) ? data.taught : {};
    out.taught = { bend: t.bend === true, air: t.air === true, pass: t.pass === true };
    if (isRecord(data.daily)) out.daily = { lastDay: day(data.daily.lastDay), streak: Math.floor(num(data.daily.streak)) };
    if (isRecord(data.gifts)) out.gifts = { lastDay: day(data.gifts.lastDay), claimed: Math.floor(num(data.gifts.claimed)) };
    out.missions = parseMissions(data.missions);
    out.tickets = stages(data.tickets);
    out.story = stages(data.story);
  }
  if (data.version < 4) {
    // Before THE DREAM: a player who has beaten World 1, played any World 2 chance, or is a veteran already has the bus ticket.
    const played = Object.entries(out.levels).some(([id, r]) => id.startsWith('w2-') && (r.attempts > 0 || r.goals > 0));
    out.tickets = out.worlds.includes(1) || played || out.veteran ? [2] : [];
  }
  return out;
}

/** Where a save is kept: the browser's localStorage, or a portal's store with the same two calls. */
export interface KeyStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The key the save is kept under. */
export const SAVE_KEY = KEY;

/** Versioned save. If storage is blocked the game simply runs without remembering. */
export class SaveManager {
  readonly data: SaveData;

  /** `store` defaults to the browser's localStorage. */
  constructor(private readonly store?: KeyStore) {
    let data = fresh();
    try {
      data = parseSave((this.store ?? localStorage).getItem(KEY));
    } catch {
      /* private mode, blocked storage or a corrupt entry: start clean */
    }
    this.data = data;
  }

  level(id: string): LevelRecord {
    let rec = this.data.levels[id];
    if (!rec) {
      rec = freshLevel();
      this.data.levels[id] = rec;
    }
    return rec;
  }

  save(): void {
    try {
      (this.store ?? localStorage).setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* nothing useful to do; progress lives for this session only */
    }
  }
}

export const freshSaveData = fresh;
export const freshLevelRecord = freshLevel;
