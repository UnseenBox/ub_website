import { ALL_TOOLS } from '../data/store';
import { storage } from '../core/storage';
import { ONBOARDING, rollGoal, type GoalContext, type GoalDef, type GoalMetric } from '../data/goals';
import { TOOL_DEFS } from '../data/tools';
import type { FinanceSave } from './FinanceSystem';
import type { FindsSave } from './FindSystem';
import type { DailyGoalsSave } from '../data/dailyGoals';

export interface Goal extends GoalDef {
  progress: number;
}

export interface SaveData {
  v: 2;
  money: number;
  day: number;
  found: number;
  cut: number;
  xp: number;
  owned: string[];
  /** The owned tool the player chose to use (absent/null = the strongest). */
  selected?: string | null;
  /** A prize tool on loan until the end of the given in-game day. */
  loan?: { id: string; day: number } | null;
  /** Percent added to the next sale (roulette prize). */
  lucky?: number;
  upgrades: Record<string, number>;
  goals: Goal[];
  goalSeq: number;
  bestDepth: number;
  /** Finds inventory save data. */
  finds?: FindsSave;
  /** Which deposit the digger is working (1 = the first). */
  deposit?: number;
  /** Deepest layer already paid out with XP in this deposit. */
  bestLayer?: number;
  /** The household ledger of the run. */
  finance?: FinanceSave;
  /** Why the run ended, null while the run is alive. */
  gameOver?: string | null;
  /** Today's three daily goals (only when FEATURES.v2 is on). */
  daily?: DailyGoalsSave;
  /** The hole in the current deposit: depth per column below the grass line (December 2026 update). */
  hole?: { deposit: number; floors: number[] };
  /** Today's weather and tomorrow's forecast, and the tool belt (December 2026 update). */
  weather?: unknown;
  belt?: string[];
  /** Broken obstacles and taken pockets of the current deposit. */
  underground?: unknown;
}

export interface ProgressHooks {
  /** Something visible changed (level, XP, goals, owned tools, upgrades). */
  changed: () => void;
  levelUp: (level: number, bonus: number) => void;
  goalDone: (goal: Goal) => void;
  /** Hand out cash (goal and level rewards). */
  grant: (cash: number) => void;
}

/**
 * main_2 uses its own save slot on purpose, so every player starts fresh. Saves from earlier versions of the
 * game ('dig-and-discover-save-v2') are never read; they stay untouched in the browser, so going back to an
 * earlier version later would still find them.
 */
const SAVE_KEY = 'dig-and-discover-save-main2';
const GOAL_SLOTS = 3;

/** XP needed to climb from `level` to `level + 1`. */
export const xpToNext = (level: number): number => Math.round(60 * Math.pow(level, 1.5));
/** Cash for reaching a level. */
export const levelBonus = (level: number): number => 15 * level;
/** XP for cutting a rock, by rarity tier. */
export const ROCK_XP = [3, 8, 20, 50, 150] as const;

/**
 * Long-term progress: prospector level and XP, owned tools, upgrade levels,
 * the three active goals and the save file. Framework-free; GameState wires it up.
 */
export class ProgressSystem {
  xp = 0;
  bestDepth = 0;
  /** 1 for the first deposit; +1 every time the digger relocates. */
  deposit = 1;
  /** Deepest layer index already paid out with XP (stops reload farming). */
  bestLayer = 0;
  goals: Goal[] = [];
  private goalSeq = 0;
  private readonly owned = new Set<string>(['tool-old-shovel']);
  /** The tool the player chose to use (null = the strongest owned). */
  private selected: string | null = null;
  /** A prize tool on loan until the end of the day it was won. */
  private loan: { id: string; day: number } | null = null;
  /** Roulette "lucky sale": percent added to the next sale (0 = none). */
  lucky = 0;
  private readonly upgrades: Record<string, number> = {};
  private totalDepth = 30;

  constructor(private readonly hooks: ProgressHooks) {}

  setTotalDepth(meters: number): void {
    this.totalDepth = meters;
  }

  private get context(): GoalContext {
    return { level: this.level, bestDepth: this.bestDepth, totalDepth: this.totalDepth };
  }

  // ---------- level ----------

  get level(): number {
    return this.levelProgress.level;
  }

  /** XP gathered inside the current level, and what the level needs in total. */
  get levelProgress(): { level: number; into: number; need: number; fraction: number } {
    let level = 1;
    let rest = this.xp;
    while (rest >= xpToNext(level)) {
      rest -= xpToNext(level);
      level++;
    }
    const need = xpToNext(level);
    return { level, into: rest, need, fraction: rest / need };
  }

  addXp(amount: number): void {
    const before = this.level;
    this.xp += Math.max(0, Math.round(amount));
    const after = this.level;
    for (let l = before + 1; l <= after; l++) {
      const bonus = levelBonus(l);
      this.hooks.grant(bonus);
      this.hooks.levelUp(l, bonus);
    }
    this.hooks.changed();
  }

  // ---------- tools & upgrades ----------

  owns(id: string): boolean {
    return this.owned.has(id);
  }

  own(id: string): void {
    this.owned.add(id);
    this.selected = null; // a new tool is used at once (the best one owned)
    this.hooks.changed();
  }

  upgradeLevel(id: string): number {
    return this.upgrades[id] ?? 0;
  }

  setUpgradeLevel(id: string, level: number): void {
    this.upgrades[id] = level;
    this.hooks.changed();
  }

  /** The owned digging tool with the most power. */
  get bestToolId(): string {
    let best = 'tool-old-shovel';
    for (const id of this.owned) {
      const def = TOOL_DEFS[id];
      if (def && def.power > TOOL_DEFS[best].power) best = id;
    }
    return best;
  }

  /**
   * The tool in your hands: a tool on loan (a roulette prize) wins, then the tool the player picked in the store,
   * otherwise the strongest one owned.
   */
  get equippedToolId(): string {
    if (this.loan && TOOL_DEFS[this.loan.id]) return this.loan.id;
    if (this.selected && this.owned.has(this.selected) && TOOL_DEFS[this.selected]) return this.selected;
    return this.bestToolId;
  }

  /** Owned digging tools, weakest first (the store's "use this one" list). */
  get ownedDigToolIds(): string[] {
    return [...this.owned].filter((id) => TOOL_DEFS[id]).sort((a, b) => TOOL_DEFS[a].power - TOOL_DEFS[b].power);
  }

  /** Picks an owned digging tool to use. Costs nothing; refused for a tool that is not owned or while a loan is running. */
  selectTool(id: string): boolean {
    if (this.loan || !this.owned.has(id) || !TOOL_DEFS[id]) return false;
    this.selected = id === this.bestToolId ? null : id;
    this.hooks.changed();
    return true;
  }

  /** The tool on loan, if any, and the in-game day it ends after. */
  get loanToolId(): string | null {
    return this.loan ? this.loan.id : null;
  }

  /** A stronger tool for the rest of today (roulette prize). Never owned, never saved as owned. */
  grantLoan(id: string, day: number): void {
    if (!TOOL_DEFS[id]) return;
    this.loan = { id, day };
    this.hooks.changed();
  }

  /** Roulette prize: the next sale pays this many percent more. */
  setLucky(pct: number): void {
    this.lucky = Math.max(0, Math.min(200, Math.round(pct)));
    this.hooks.changed();
  }

  /** The bonus is used up by one sale. */
  clearLucky(): void {
    if (this.lucky === 0) return;
    this.lucky = 0;
    this.hooks.changed();
  }

  /** The loan ends when the day it was won on is over. */
  expireLoan(currentDay: number): void {
    if (this.loan && currentDay > this.loan.day) {
      this.loan = null;
      this.hooks.changed();
    }
  }

  /** Every owned scanner id. */
  get scanners(): string[] {
    return ALL_TOOLS.filter((t) => t.kind === 'scanner' && this.owned.has(t.id)).map((t) => t.id);
  }

  // ---------- deposits ----------

  /** Moves on to the next deposit: depth records start over, everything owned stays. */
  advanceDeposit(): void {
    this.deposit++;
    this.bestDepth = 0;
    this.bestLayer = 0;
    // Depth goals from the old hole make no sense any more.
    this.goals = this.goals.filter((g) => g.metric !== 'depth');
    this.ensureGoals();
    this.hooks.changed();
  }

  /** True the first time a layer is entered in this deposit (so XP is paid once). */
  claimLayer(index: number): boolean {
    if (index <= this.bestLayer) return false;
    this.bestLayer = index;
    return true;
  }

  // ---------- goals ----------

  /** Fills any empty goal slot (a save may already have restored them). */
  ensureGoals(): void {
    while (this.goals.length < GOAL_SLOTS) this.goals.push({ ...this.nextGoalDef(), progress: 0 });
  }

  private nextGoalDef(): GoalDef {
    const active = this.goals.map((g) => g.metric);
    const scripted = ONBOARDING[this.goalSeq];
    if (scripted && !active.includes(scripted.metric)) {
      this.goalSeq++;
      return scripted;
    }
    return rollGoal(this.context, active);
  }

  /** Report progress. `absolute` metrics (depth) keep the maximum instead of adding up. */
  note(metric: GoalMetric, amount = 1, absolute = false): void {
    if (metric === 'depth' && amount > this.bestDepth) this.bestDepth = amount;
    let changed = false;
    for (const goal of [...this.goals]) {
      if (goal.metric !== metric) continue;
      const next = absolute ? Math.max(goal.progress, amount) : goal.progress + amount;
      if (next === goal.progress) continue;
      goal.progress = Math.min(goal.target, next);
      changed = true;
      if (goal.progress >= goal.target) this.complete(goal);
    }
    if (changed) this.hooks.changed();
  }

  private complete(goal: Goal): void {
    const index = this.goals.indexOf(goal);
    if (index < 0) return;
    this.hooks.grant(goal.cash);
    this.hooks.goalDone(goal);
    this.goals.splice(index, 1);
    // The replacement may already be satisfied (e.g. a depth goal): it starts from the current best.
    const next: Goal = { ...this.nextGoalDef(), progress: 0 };
    this.goals.splice(index, 0, next);
    this.addXp(goal.xp);
  }

  // ---------- save ----------

  toSave(extra: {
    money: number;
    day: number;
    found: number;
    cut: number;
    finds?: FindsSave;
    finance?: FinanceSave;
    gameOver?: string | null;
    daily?: DailyGoalsSave;
    hole?: { deposit: number; floors: number[] };
    weather?: unknown;
    belt?: string[];
    underground?: unknown;
  }): SaveData {
    return {
      v: 2,
      ...extra,
      xp: this.xp,
      owned: [...this.owned],
      selected: this.selected,
      loan: this.loan ? { ...this.loan } : null,
      lucky: this.lucky,
      upgrades: { ...this.upgrades },
      goals: this.goals.map((g) => ({ ...g })),
      goalSeq: this.goalSeq,
      bestDepth: this.bestDepth,
      deposit: this.deposit,
      bestLayer: this.bestLayer,
    };
  }

  /** Back to the start of a fresh run: no xp, no tools, no upgrades. */
  reset(): void {
    this.xp = 0;
    this.bestDepth = 0;
    this.deposit = 1;
    this.bestLayer = 0;
    this.goalSeq = 0;
    this.owned.clear();
    this.owned.add('tool-old-shovel');
    this.selected = null;
    this.loan = null;
    this.lucky = 0;
    for (const id of Object.keys(this.upgrades)) delete this.upgrades[id];
    this.goals = ONBOARDING.slice(0, GOAL_SLOTS).map((goal) => ({ ...goal, progress: 0 }));
  }

  restore(data: SaveData): void {
    this.xp = Math.max(0, data.xp | 0);
    this.bestDepth = Math.max(0, data.bestDepth || 0);
    this.owned.clear();
    this.owned.add('tool-old-shovel');
    for (const id of data.owned ?? []) if (typeof id === 'string') this.owned.add(id);
    this.selected = typeof data.selected === 'string' && this.owned.has(data.selected) ? data.selected : null;
    this.lucky = Math.max(0, Math.min(200, (data.lucky ?? 0) | 0));
    this.loan = data.loan && typeof data.loan.id === 'string' && TOOL_DEFS[data.loan.id] ? { id: data.loan.id, day: data.loan.day | 0 } : null;
    for (const [id, lv] of Object.entries(data.upgrades ?? {})) this.upgrades[id] = Math.max(0, lv | 0);
    this.deposit = Math.max(1, (data.deposit ?? 1) | 0);
    this.bestLayer = Math.max(0, (data.bestLayer ?? 0) | 0);
    this.goalSeq = Math.max(0, data.goalSeq | 0);
    this.goals = (data.goals ?? []).slice(0, GOAL_SLOTS).map((g) => ({ ...g }));
  }
}

export function readSave(): SaveData | null {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.has('reset')) {
      storage.setItem(SAVE_KEY, '', true);
      return null;
    }
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveData;
    return data && data.v === 2 ? data : null;
  } catch {
    return null;
  }
}

/** Set by wipeAllData: from then on nothing is written until the page is reloaded. */
let wiped = false;

/**
 * Erases EVERYTHING the game keeps in this browser: the current save, the saves of every earlier version and
 * the sound setting. Nothing is written again afterwards (an autosave must not bring the old game back), so
 * the caller reloads the page; the next start is a brand new game (Old Shovel, no money).
 */
export function wipeAllData(): void {
  wiped = true;
  storage.eraseEverything();
  storage.markFreshStart();
}

/** Removes the save file (used when a run is restarted from scratch). */
export function clearSave(): void {
  storage.removeItem(SAVE_KEY);
}

/** urgent: on CrazyGames send it to the Data Module now (otherwise within 30 seconds). */
export function writeSave(data: SaveData, urgent = false): void {
  if (wiped) return;
  storage.setItem(SAVE_KEY, JSON.stringify(data), urgent);
}
