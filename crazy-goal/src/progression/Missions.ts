import type { Stage } from '../levels/LevelDefinition';
import { seededRandom } from '../core/math';
import { bonusMet } from '../scoring/Bonus';
import type { ShotResult } from '../scoring/ShotAnalyzer';
import { hash } from './Daily';

/**
 * DAILY MISSIONS, THE DREAM: three missions a day, the same for everyone, picked from what the player can do. The
 * first is always scoring goals; the other two are drawn from the rest, so each one can be done today. Finishing all
 * three pays a bonus once.
 */
export type MissionId = 'goals' | 'clears' | 'stars' | 'bend' | 'lob' | 'pass' | 'rocket' | 'post' | 'rush' | 'matchday';

/** What a mission needs before it can be drawn: nothing, a trick learnt, a rush unlocked, or enough chances or stars left. */
export type MissionNeed = 'none' | 'bend' | 'air' | 'pass' | 'rush' | 'chances' | 'stars';

export interface MissionDef {
  /** The line the player reads, with `{n}` for the target (English; `tr()` translates it). */
  label: string;
  /** The target by stage 1 to 5. */
  targets: readonly [number, number, number, number, number];
  needs: MissionNeed;
}

export const MISSIONS: Readonly<Record<MissionId, MissionDef>> = {
  goals: { label: 'SCORE {n} GOALS', targets: [5, 6, 8, 10, 12], needs: 'none' },
  clears: { label: 'CLEAR {n} NEW CHANCES', targets: [2, 2, 2, 2, 2], needs: 'chances' },
  stars: { label: 'WIN {n} NEW STARS', targets: [3, 3, 4, 4, 5], needs: 'stars' },
  bend: { label: 'CURL IN {n} GOALS', targets: [1, 2, 2, 3, 3], needs: 'bend' },
  lob: { label: 'LOB THE KEEPER {n} TIMES', targets: [1, 1, 2, 2, 3], needs: 'air' },
  pass: { label: 'SCORE {n} GOALS AFTER A PASS', targets: [2, 3, 3, 4, 5], needs: 'pass' },
  rocket: { label: 'SCORE {n} ROCKETS', targets: [1, 2, 2, 3, 3], needs: 'none' },
  post: { label: 'SCORE IN OFF THE POST', targets: [1, 1, 1, 1, 1], needs: 'none' },
  rush: { label: 'SCORE {n} IN ONE GOAL RUSH RUN', targets: [3, 4, 5, 6, 8], needs: 'rush' },
  matchday: { label: "PLAY TODAY'S MATCHDAY", targets: [1, 1, 1, 1, 1], needs: 'none' },
};

/** What the player has learnt and unlocked, read from the save and the career. */
export interface MissionGate {
  bend: boolean;
  air: boolean;
  pass: boolean;
  rush: boolean;
  chancesLeft: number;
  starsLeft: number;
}

export interface Mission {
  id: MissionId;
  target: number;
  progress: number;
  done: boolean;
}

export interface MissionsState {
  day: string;
  stage: Stage;
  list: Mission[];
  /** The bonus for all three has been paid today. */
  bonus: boolean;
}

export type MissionEvent =
  | { kind: 'goal'; facts: ShotResult }
  | { kind: 'clear' }
  | { kind: 'stars'; n: number }
  | { kind: 'rush-over'; goals: number }
  | { kind: 'matchday-done' };

const CANDIDATES: readonly MissionId[] = ['bend', 'lob', 'pass', 'rocket', 'post', 'rush', 'matchday', 'clears', 'stars'];

const targetOf = (id: MissionId, stage: Stage): number => MISSIONS[id].targets[stage - 1];

function open(id: MissionId, stage: Stage, gate: MissionGate): boolean {
  switch (MISSIONS[id].needs) {
    case 'none':
      return true;
    case 'bend':
      return gate.bend;
    case 'air':
      return gate.air;
    case 'pass':
      return gate.pass;
    case 'rush':
      return gate.rush;
    case 'chances':
      return gate.chancesLeft >= targetOf(id, stage);
    case 'stars':
      return gate.starsLeft >= targetOf(id, stage);
  }
}

/** The day's missions for a stage and gate, from the day's seed: the same for everyone who plays that day. */
export function freshMissions(day: string, stage: Stage, gate: MissionGate): MissionsState {
  const random = seededRandom(hash(day));
  const order = CANDIDATES.filter((id) => open(id, stage, gate));
  // Fisher-Yates, from the end.
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const picks: MissionId[] = ['goals'];
  for (const id of order) {
    if (picks.length >= 3) break;
    // Never both new chances and new stars on one day: they ask for the same thing.
    const clash = (id === 'clears' && picks.includes('stars')) || (id === 'stars' && picks.includes('clears'));
    if (!clash) picks.push(id);
  }
  return {
    day,
    stage,
    list: picks.map((id) => ({ id, target: targetOf(id, stage), progress: 0, done: false })),
    bonus: false,
  };
}

/** Today's missions: the saved ones when they are for today, otherwise a fresh set. */
export function ensureMissions(saved: MissionsState | null, day: string, stage: Stage, gate: MissionGate): MissionsState {
  return saved && saved.day === day ? saved : freshMissions(day, stage, gate);
}

/** Moves the missions on for one event, and reports the ones it finished and whether the bonus was earned by it. */
export function advanceMissions(state: MissionsState, event: MissionEvent): { state: MissionsState; done: Mission[]; bonus: boolean } {
  const before = new Set(state.list.filter((m) => m.done).map((m) => m.id));
  const list = state.list.map((m) => ({ ...m }));
  const add = (id: MissionId, n: number): void => {
    const m = list.find((x) => x.id === id);
    if (!m) return;
    m.progress += n;
    m.done = m.progress >= m.target;
  };
  if (event.kind === 'goal') {
    const r = event.facts;
    add('goals', 1);
    if (bonusMet('bend-in', r)) add('bend', 1);
    if (bonusMet('lob-keeper', r)) add('lob', 1);
    if (r.passes.length > 0) add('pass', 1);
    if (bonusMet('rocket', r)) add('rocket', 1);
    if (bonusMet('post', r)) add('post', 1);
  } else if (event.kind === 'clear') {
    add('clears', 1);
  } else if (event.kind === 'stars') {
    add('stars', event.n);
  } else if (event.kind === 'rush-over') {
    const m = list.find((x) => x.id === 'rush');
    if (m) {
      m.progress = Math.max(m.progress, event.goals);
      m.done = m.progress >= m.target;
    }
  } else {
    add('matchday', 1);
  }
  const done = list.filter((m) => m.done && !before.has(m.id));
  const allDone = list.every((m) => m.done);
  const bonus = allDone && !state.bonus;
  return { state: { ...state, list, bonus: state.bonus || allDone }, done, bonus };
}

/** Coins a finished mission pays at a stage: 30, then 10 more each stage. */
export const missionCoins = (stage: Stage): number => 30 + 10 * (stage - 1);
/** Coins for finishing all three: 100, then 25 more each stage. */
export const bonusCoins = (stage: Stage): number => 100 + 25 * (stage - 1);

/** The line a mission is shown with, before `tr()` and the target. */
export const missionLabel = (id: MissionId): string => MISSIONS[id].label;

/** Reads a saved set of missions, or null when it is not one. */
export function parseMissions(raw: unknown): MissionsState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.day !== 'string' || typeof r.stage !== 'number' || !Array.isArray(r.list) || typeof r.bonus !== 'boolean') return null;
  const list: Mission[] = [];
  for (const item of r.list) {
    if (typeof item !== 'object' || item === null) return null;
    const m = item as Record<string, unknown>;
    if (typeof m.id !== 'string' || !(m.id in MISSIONS) || typeof m.target !== 'number' || typeof m.progress !== 'number' || typeof m.done !== 'boolean') return null;
    list.push({ id: m.id as MissionId, target: m.target, progress: m.progress, done: m.done });
  }
  if (list.length !== 3 || r.stage < 1 || r.stage > 5) return null;
  return { day: r.day, stage: r.stage as Stage, list, bonus: r.bonus };
}
