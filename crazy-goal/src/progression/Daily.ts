import { OPPONENTS, type ClubId } from '../../data/clubs';
import { RUSH_POOL } from '../../data/levels/rushPool';
import { rng } from '../levels/generate';

/**
 * MATCHDAY: one match a day, the same for everyone. Three chances, two tries each; two goals win it. Coming back on
 * days in a row grows the streak, and a win pays more with it. The day is counted in UTC.
 */
export const MATCHDAY = { tries: 2, winGoals: 2, winCoins: 60, perStreak: 10, maxCoins: 150, loseCoins: 15 } as const;

/** The day's name, `YYYY-MM-DD` in UTC. */
export const dayKey = (now: Date): string => now.toISOString().slice(0, 10);

export const nextDay = (day: string): string => dayKey(new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000));

/** FNV-1a: a number from a day's name. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The day's three chances (seeds of the pool) and the club they are against. */
export function matchdayFor(day: string): { seeds: [number, number, number]; club: ClubId } {
  const random = rng(hash(day));
  const left = [...RUSH_POOL[2]];
  const draw = (): number => left.splice(Math.floor(random() * left.length), 1)[0];
  const seeds: [number, number, number] = [draw(), draw(), draw()];
  return { seeds, club: OPPONENTS[Math.floor(random() * OPPONENTS.length)] };
}

export interface DailyState {
  /** The last day a match was finished, or ''. */
  lastDay: string;
  /** Days in a row, counting that one. */
  streak: number;
}

/** A finished match: what it pays and where the streak stands. Only the first match of a day counts. */
export function settleMatchday(state: DailyState, day: string, goals: number): { state: DailyState; coins: number; won: boolean } {
  const won = goals >= MATCHDAY.winGoals;
  if (state.lastDay === day) return { state, coins: 0, won };
  const streak = state.lastDay !== '' && nextDay(state.lastDay) === day ? state.streak + 1 : 1;
  const coins = won ? Math.min(MATCHDAY.maxCoins, MATCHDAY.winCoins + MATCHDAY.perStreak * (streak - 1)) : MATCHDAY.loseCoins;
  return { state: { lastDay: day, streak }, coins, won };
}

const CHANCES = 3;

/** A match in progress. */
export interface MatchRun {
  day: string;
  /** The chance being played, from 0; 3 once the match is over. */
  chance: number;
  /** Tries left on it. */
  tries: number;
  goals: number;
  over: boolean;
}

export const newMatch = (day: string): MatchRun => ({ day, chance: 0, tries: MATCHDAY.tries, goals: 0, over: false });

const onward = (m: MatchRun, goals: number): MatchRun => ({ ...m, goals, chance: m.chance + 1, tries: MATCHDAY.tries, over: m.chance + 1 >= CHANCES });

export const matchGoal = (m: MatchRun): MatchRun => (m.over ? m : onward(m, m.goals + 1));

export function matchMiss(m: MatchRun): MatchRun {
  if (m.over) return m;
  return m.tries > 1 ? { ...m, tries: m.tries - 1 } : onward(m, m.goals);
}

/** The other side of the scoreboard: one for each chance that went without a goal. */
export const awayGoals = (m: MatchRun): number => m.chance - m.goals;

/** The streak a visit on `day` still holds: it lapses once a whole day has gone by without a match. */
export const liveStreak = (state: DailyState, day: string): number => (state.lastDay !== '' && (state.lastDay === day || nextDay(state.lastDay) === day) ? state.streak : 0);
