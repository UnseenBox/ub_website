/**
 * Ad offers: the rules for the three rewarded-ad offers, with no Phaser and no DOM.
 *
 * Scenes only draw and call this module. The only browser API touched is
 * `localStorage` (and only inside try/catch), so the module also runs headless
 * (see dev/offers-check.ts).
 *
 * Time is always passed in by the caller (`now` in ms). `Date.now()` is never
 * called here.
 */

import { ALL_TOOLS } from '../data/store';
import { TOOL_DEFS } from '../data/tools';

export type Rng = () => number;

/** Storage key for the discount/roulette/multiplier bookkeeping. */
export const OFFERS_STORAGE_KEY = 'dig-and-discover-offers-main2';

export const OFFERS_CONFIG = {
  // ---- shop discounts ----
  discountPct: 15,
  cooldownAfterAdMs: 60000,
  pendingLifetimeSeconds: 900,
  maxPending: { tools: 1, upgrades: 3, skills: 2 },
  minCandidatePrice: 150,
  // ---- roulette ----
  rouletteCooldownSeconds: 480,
  rouletteWeightsTotal: 10000,
  jackpotCoins: 5000,
  coinScaleCap: 40,
  coinScalePerLevel: 0.5,
  // ---- rock multiplier ----
  minRockValue: 30,
  brokeBelow: 150,
  maxBonus: 50000,
  multiplierCooldownSeconds: 180,
  nearMilestonePct: 15,
  multiplierChance: 0.35,
  multiplierChanceBroke: 0.6,
  multiplierChanceNearMilestone: 0.5,
  multiplierWeights: {
    normal: [62, 30, 8],
    broke: [35, 40, 25],
    nearMilestone: [50, 35, 15],
  },
} as const;

// ---------------------------------------------------------------------------
// 1. Roulette
// ---------------------------------------------------------------------------

export type RouletteKind = 'coins' | 'stamina' | 'lucky' | 'tool' | 'jackpot';

export interface RouletteEntry {
  id: string;
  label: string;
  kind: RouletteKind;
  /** Integer basis points out of 10000. The whole table must sum to 10000. */
  weight: number;
  /** Coin prizes: inclusive base range, before `coinScale(level)`. */
  min?: number;
  max?: number;
  color: number;
}

export interface PlayerView {
  level: number;
  money: number;
  ownedToolIds: readonly string[];
  equippedPower: number;
}

export interface RouletteResult {
  entry: RouletteEntry;
  amount: number;
  toolId?: string;
}

const rouletteTable: RouletteEntry[] = [
  { id: 'coins-small', label: 'Small coins', kind: 'coins', weight: 4000, min: 90, max: 199, color: 0xffd166 },
  { id: 'coins-medium', label: 'Coins', kind: 'coins', weight: 2500, min: 200, max: 399, color: 0xf4a261 },
  { id: 'coins-large', label: 'Big coins', kind: 'coins', weight: 1500, min: 400, max: 699, color: 0xe76f51 },
  { id: 'coins-big', label: 'Huge coins', kind: 'coins', weight: 600, min: 700, max: 999, color: 0x9b5de5 },
  { id: 'stamina-full', label: 'Full stamina', kind: 'stamina', weight: 800, color: 0x4cc9f0 },
  { id: 'lucky-sale', label: 'Lucky sale', kind: 'lucky', weight: 500, color: 0x2ec4b6 },
  { id: 'tool-loan', label: 'Tool loan', kind: 'tool', weight: 99, color: 0xf15bb5 },
  { id: 'jackpot', label: 'Jackpot', kind: 'jackpot', weight: 1, min: OFFERS_CONFIG.jackpotCoins, max: OFFERS_CONFIG.jackpotCoins, color: 0xffd700 },
];

const ROULETTE_WEIGHT_SUM = rouletteTable.reduce((sum, entry) => sum + entry.weight, 0);
if (ROULETTE_WEIGHT_SUM !== OFFERS_CONFIG.rouletteWeightsTotal) {
  throw new Error(
    `ROULETTE_TABLE weights must sum to ${OFFERS_CONFIG.rouletteWeightsTotal}, got ${ROULETTE_WEIGHT_SUM}`,
  );
}

/** Weights are basis points out of 10000 (module load above fails otherwise). */
export const ROULETTE_TABLE: readonly RouletteEntry[] = rouletteTable;

/** Index of an entry on the wheel (the animation lands on it); -1 when unknown. */
export function rouletteEntryIndex(id: string): number {
  return rouletteTable.findIndex((entry) => entry.id === id);
}

/**
 * Coin prize scale (the 90-999 table is the level 1 size): 1 at level 1, then 1 + 0.5 * n + 0.1 * n^2 with n = level - 1, capped at 40.
 * Measured with dev/econ-sim.ts, a player earns about 2,000-7,000 a day in month 1 and tens of thousands from month 2, so a flat
 * 90-999 prize would be pointless after the first days; this keeps a spin worth about half a day of income.
 */
export function coinScale(level: number): number {
  const n = Math.max(0, level - 1);
  const raw = 1 + OFFERS_CONFIG.coinScalePerLevel * n + 0.1 * n * n;
  return Math.min(OFFERS_CONFIG.coinScaleCap, Math.max(1, raw));
}

function coinAmount(rng: Rng, min: number, max: number, level: number): number {
  const lo = Math.max(0, Math.floor(min));
  const hi = Math.max(lo, Math.floor(max));
  const base = lo + Math.floor(rng() * (hi - lo + 1));
  const scale = coinScale(level);
  const lowest = Math.ceil((lo * scale) / 5) * 5;
  const highest = Math.floor((hi * scale) / 5) * 5;
  const rounded = Math.round((base * scale) / 5) * 5;
  if (highest < lowest) return rounded >= lowest ? rounded : lowest;
  return Math.min(highest, Math.max(lowest, rounded));
}

function isLoanable(toolId: string): boolean {
  const tool = ALL_TOOLS.find((item) => item.id === toolId);
  if (!tool) return false;
  if (tool.kind !== 'dig' || tool.placeholder || tool.comingSoon) return false;
  return TOOL_DEFS[toolId] !== undefined;
}

/**
 * The tool for the "tool loan" prize: the STRONGEST digging tool the player does not own that is stronger than the one in use and
 * whose store level is at most 3 levels above the player (a taste of what is coming, for the rest of one in-game day only).
 * `null` when nothing fits.
 */
export function pickLoanTool(p: PlayerView): string | null {
  const owned = new Set(p.ownedToolIds);
  let best: { id: string; power: number } | null = null;
  for (const tool of ALL_TOOLS) {
    if (owned.has(tool.id) || !isLoanable(tool.id)) continue;
    if (tool.minLevel > p.level + 3) continue;
    const def = TOOL_DEFS[tool.id];
    if (def.power <= p.equippedPower) continue;
    if (best === null || def.power > best.power) best = { id: tool.id, power: def.power };
  }
  return best ? best.id : null;
}

const BIG_COINS_ENTRY = rouletteTable.find((entry) => entry.id === 'coins-big') as RouletteEntry;

/** One spin: an integer cumulative-weight walk over the table (rolls 0..9999). */
export function spinRoulette(rng: Rng, p: PlayerView): RouletteResult {
  const roll = Math.min(OFFERS_CONFIG.rouletteWeightsTotal - 1, Math.max(0, Math.floor(rng() * OFFERS_CONFIG.rouletteWeightsTotal)));
  let accumulated = 0;
  let entry = rouletteTable[rouletteTable.length - 1];
  for (const candidate of rouletteTable) {
    accumulated += candidate.weight;
    if (roll < accumulated) {
      entry = candidate;
      break;
    }
  }

  if (entry.kind === 'tool') {
    const toolId = pickLoanTool(p);
    if (toolId !== null) return { entry, amount: 0, toolId };
    // Never anything outside the table: the loan slot pays the big coin prize.
    return { entry: BIG_COINS_ENTRY, amount: coinAmount(rng, BIG_COINS_ENTRY.min ?? 0, BIG_COINS_ENTRY.max ?? 0, p.level) };
  }

  if (entry.kind === 'coins' || entry.kind === 'jackpot') {
    return {
      entry,
      amount: coinAmount(rng, entry.min ?? 0, entry.max ?? 0, p.level),
    };
  }

  if (entry.kind === 'stamina') return { entry, amount: 100 };
  // 'lucky': the next sale bonus, in percent.
  return { entry, amount: 50 };
}

// ---------------------------------------------------------------------------
// 2. Shop discounts
// ---------------------------------------------------------------------------

export type DiscountSection = 'tools' | 'upgrades' | 'skills';

export interface DiscountCandidate {
  id: string;
  section: DiscountSection;
  /** Base price (before any discount). */
  price: number;
}

export type DiscountState = 'pending' | 'active';

type OfferStore = Pick<Storage, 'getItem' | 'setItem'>;

interface BookEntry {
  id: string;
  section: DiscountSection;
  price: number;
  state: DiscountState;
  /** When the pending offer was created (ms). */
  createdAt: number;
  /** When the ad finished (ms), for active offers. */
  activatedAt: number | null;
}

interface StoredState {
  v: 1;
  offers: BookEntry[];
  lastSpinAt: number;
  lastSpinDay: number;
  cooldownUntil: number;
  lastMultiplierAt: number;
}

function isSection(value: unknown): value is DiscountSection {
  return value === 'tools' || value === 'upgrades' || value === 'skills';
}

function isState(value: unknown): value is DiscountState {
  return value === 'pending' || value === 'active';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function readStoredState(value: unknown): StoredState | null {
  if (typeof value !== 'object' || value === null) return null;
  const data = value as Record<string, unknown>;
  if (data.v !== 1 || !Array.isArray(data.offers)) return null;
  if (!isFiniteNumber(data.lastSpinAt) || !isFiniteNumber(data.lastSpinDay)) return null;
  if (!isFiniteNumber(data.cooldownUntil) || !isFiniteNumber(data.lastMultiplierAt)) return null;

  const offers: BookEntry[] = [];
  for (const raw of data.offers) {
    if (typeof raw !== 'object' || raw === null) return null;
    const offer = raw as Record<string, unknown>;
    if (typeof offer.id !== 'string' || !isSection(offer.section) || !isState(offer.state)) return null;
    if (!isFiniteNumber(offer.price) || !isFiniteNumber(offer.createdAt)) return null;
    if (offer.activatedAt !== null && !isFiniteNumber(offer.activatedAt)) return null;
    offers.push({
      id: offer.id,
      section: offer.section,
      price: offer.price,
      state: offer.state,
      createdAt: offer.createdAt,
      activatedAt: offer.activatedAt as number | null,
    });
  }

  return {
    v: 1,
    offers,
    lastSpinAt: data.lastSpinAt,
    lastSpinDay: data.lastSpinDay,
    cooldownUntil: data.cooldownUntil,
    lastMultiplierAt: data.lastMultiplierAt,
  };
}

function defaultStore(): OfferStore | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // Private mode / blocked storage: offers simply do not persist.
  }
  return null;
}

/**
 * All discount-offer bookkeeping plus the roulette and multiplier cooldown
 * state. Callers pass `now`; the class never reads the clock.
 */
export class OfferBook {
  private readonly store: OfferStore | null;
  private offers = new Map<string, BookEntry>();
  private cooldownUntil = 0;
  private lastSpinAt = 0;
  private lastSpinDay = 0;
  private lastMultiplierAt = 0;

  constructor(store?: OfferStore) {
    this.store = store ?? defaultStore();
  }

  /** Replaces the in-memory state with the saved one; corrupt data is ignored. */
  load(): void {
    if (!this.store) return;
    let raw: string | null = null;
    try {
      raw = this.store.getItem(OFFERS_STORAGE_KEY);
    } catch {
      return;
    }
    if (raw === null) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    const state = readStoredState(parsed);
    if (!state) return;
    this.offers = new Map(state.offers.map((offer) => [offer.id, { ...offer }]));
    this.cooldownUntil = state.cooldownUntil;
    this.lastSpinAt = state.lastSpinAt;
    this.lastSpinDay = state.lastSpinDay;
    this.lastMultiplierAt = state.lastMultiplierAt;
  }

  save(): void {
    if (!this.store) return;
    const state: StoredState = {
      v: 1,
      offers: [...this.offers.values()].map((offer) => ({ ...offer })),
      lastSpinAt: this.lastSpinAt,
      lastSpinDay: this.lastSpinDay,
      cooldownUntil: this.cooldownUntil,
      lastMultiplierAt: this.lastMultiplierAt,
    };
    try {
      this.store.setItem(OFFERS_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage full / blocked: keep playing without persistence.
    }
  }

  /** A new run: no offers, no cooldowns. */
  reset(): void {
    this.offers.clear();
    this.cooldownUntil = 0;
    this.lastSpinAt = 0;
    this.lastSpinDay = 0;
    this.lastMultiplierAt = 0;
    this.save();
  }

  /**
   * Called by the shop whenever it opens or a purchase happens. Drops offers
   * that are no longer valid, expires old pending ones, and creates at most one
   * new pending offer when the 60 s ad cooldown has passed.
   */
  sync(candidates: readonly DiscountCandidate[], now: number, rng: Rng): void {
    const candidateById = new Map<string, DiscountCandidate>();
    for (const candidate of candidates) candidateById.set(candidate.id, candidate);

    for (const [id, entry] of [...this.offers]) {
      if (!candidateById.has(id)) {
        this.offers.delete(id);
        continue;
      }
      if (entry.state === 'pending' && now - entry.createdAt >= OFFERS_CONFIG.pendingLifetimeSeconds * 1000) {
        this.offers.delete(id);
      }
    }

    if (now < this.cooldownUntil) return;

    const counts: Record<DiscountSection, number> = { tools: 0, upgrades: 0, skills: 0 };
    for (const entry of this.offers.values()) counts[entry.section]++;

    const eligible: DiscountCandidate[] = [];
    for (const candidate of candidates) {
      if (this.offers.has(candidate.id)) continue;
      if (candidate.price < OFFERS_CONFIG.minCandidatePrice) continue;
      if (counts[candidate.section] >= OFFERS_CONFIG.maxPending[candidate.section]) continue;
      eligible.push(candidate);
    }
    if (eligible.length === 0) return;

    const chosen = eligible[Math.min(eligible.length - 1, Math.floor(rng() * eligible.length))];
    this.offers.set(chosen.id, {
      id: chosen.id,
      section: chosen.section,
      price: chosen.price,
      state: 'pending',
      createdAt: now,
      activatedAt: null,
    });
  }

  stateOf(id: string): DiscountState | null {
    return this.offers.get(id)?.state ?? null;
  }

  /** Active -> discounted price; pending / no offer -> the base price unchanged. */
  priceFor(id: string, basePrice: number): number {
    return this.offers.get(id)?.state === 'active' ? discountedPrice(basePrice) : basePrice;
  }

  /** Pending -> active. Only once; a duplicate SDK callback changes nothing and returns false. */
  activate(id: string, now: number): boolean {
    const entry = this.offers.get(id);
    if (!entry || entry.state !== 'pending') return false;
    entry.state = 'active';
    entry.activatedAt = now;
    this.cooldownUntil = now + OFFERS_CONFIG.cooldownAfterAdMs;
    return true;
  }

  /** The item was bought: its offer disappears. */
  consume(id: string): void {
    this.offers.delete(id);
  }

  /** Pending offers in one section (active ones are not counted). */
  readonly pendingCount = (section: DiscountSection): number => {
    let count = 0;
    for (const entry of this.offers.values()) {
      if (entry.section === section && entry.state === 'pending') count++;
    }
    return count;
  };

  /** 0 = ready. Otherwise the longer of the 8 minute cooldown and the same-day block. */
  rouletteWaitSeconds(now: number, gameDay: number): number {
    if (this.lastSpinAt === 0) return 0;
    const sinceSeconds = (now - this.lastSpinAt) / 1000;
    const cooldown = Math.max(0, OFFERS_CONFIG.rouletteCooldownSeconds - sinceSeconds);
    // Once per in-game day: any positive value means "blocked for this day".
    const dayBlock = this.lastSpinDay === gameDay ? 1 : 0;
    return Math.max(Math.ceil(cooldown), dayBlock);
  }

  /** What the Special Offers tab shows: ready, a countdown, or "come back tomorrow" (one spin per in-game day). */
  rouletteStatus(now: number, gameDay: number): { ready: boolean; seconds: number; tomorrow: boolean } {
    if (this.lastSpinAt === 0) return { ready: true, seconds: 0, tomorrow: false };
    const seconds = Math.max(0, Math.ceil(OFFERS_CONFIG.rouletteCooldownSeconds - (now - this.lastSpinAt) / 1000));
    const tomorrow = this.lastSpinDay === gameDay;
    return { ready: seconds === 0 && !tomorrow, seconds, tomorrow };
  }

  markSpin(now: number, gameDay: number): void {
    this.lastSpinAt = now;
    this.lastSpinDay = gameDay;
  }

  multiplierWaitSeconds(now: number): number {
    if (this.lastMultiplierAt === 0) return 0;
    const sinceSeconds = (now - this.lastMultiplierAt) / 1000;
    return Math.max(0, Math.ceil(OFFERS_CONFIG.multiplierCooldownSeconds - sinceSeconds));
  }

  markMultiplierOffer(now: number): void {
    this.lastMultiplierAt = now;
  }
}

/** `pct`% off, rounded, for at least 1 coin. */
export function discountedPrice(base: number, pct: number = OFFERS_CONFIG.discountPct): number {
  return Math.max(1, Math.round(base * (1 - pct / 100)));
}

// ---------------------------------------------------------------------------
// 3. Rock multiplier
// ---------------------------------------------------------------------------

export interface MultiplierContext {
  money: number;
  level: number;
  rockValue: number;
  nextMilestone: number | null;
}

export interface MultiplierOffer {
  id: string;
  mult: 1.5 | 2 | 3;
  rockIds: readonly string[];
  baseValue: number;
  bonus: number;
}

function isBroke(ctx: MultiplierContext): boolean {
  return ctx.money < OFFERS_CONFIG.brokeBelow;
}

function isNearMilestone(ctx: MultiplierContext): boolean {
  if (ctx.nextMilestone === null) return false;
  const gap = ctx.nextMilestone - (ctx.money + ctx.rockValue);
  return gap >= 0 && gap <= ctx.nextMilestone * (OFFERS_CONFIG.nearMilestonePct / 100);
}

/** A multiplier button is offered only for a worthwhile rock and never during the pause. */
export function shouldOfferMultiplier(rng: Rng, ctx: MultiplierContext, waitSeconds: number): boolean {
  if (ctx.rockValue < OFFERS_CONFIG.minRockValue) return false;
  if (waitSeconds > 0) return false;
  let chance: number = OFFERS_CONFIG.multiplierChance;
  if (isBroke(ctx)) chance = Math.max(chance, OFFERS_CONFIG.multiplierChanceBroke);
  if (isNearMilestone(ctx)) chance = Math.max(chance, OFFERS_CONFIG.multiplierChanceNearMilestone);
  return rng() < chance;
}

/** Weighted pick out of 100, fixed inside the offer once made. */
export function pickMultiplier(rng: Rng, ctx: MultiplierContext): 1.5 | 2 | 3 {
  const weights = isBroke(ctx)
    ? OFFERS_CONFIG.multiplierWeights.broke
    : isNearMilestone(ctx)
      ? OFFERS_CONFIG.multiplierWeights.nearMilestone
      : OFFERS_CONFIG.multiplierWeights.normal;
  const roll = Math.min(99, Math.max(0, Math.floor(rng() * 100)));
  if (roll < weights[0]) return 1.5;
  if (roll < weights[0] + weights[1]) return 2;
  return 3;
}

let multiplierOfferSeq = 0;

export function makeMultiplierOffer(rng: Rng, ctx: MultiplierContext, rockIds: readonly string[]): MultiplierOffer {
  const mult = pickMultiplier(rng, ctx);
  const baseValue = ctx.rockValue;
  const bonus = Math.min(OFFERS_CONFIG.maxBonus, Math.round(baseValue * (mult - 1)));
  multiplierOfferSeq += 1;
  return {
    id: `multiplier-${multiplierOfferSeq}`,
    mult,
    rockIds: [...rockIds],
    baseValue,
    bonus,
  };
}

/** Pays each offer at most once, however many SDK callbacks arrive. */
export class MultiplierLedger {
  private readonly redeemed = new Set<string>();

  redeem(offerId: string): boolean {
    if (this.redeemed.has(offerId)) return false;
    this.redeemed.add(offerId);
    return true;
  }
}
