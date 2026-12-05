import { CLUBS } from '../../data/clubs';
import type { Game } from '../core/Game';
import { tr } from '../core/i18n';
import { formatScore } from '../rendering/DrawUtils';
import { cardWord } from '../rendering/HeistArt';
import { MATCHDAY, awayGoals, matchdayFor } from '../progression/Daily';
import { RUSH } from '../progression/Rush';
import { BONUS_OBJECTIVES } from '../scoring/Bonus';

/**
 * What the row of a solo match says: what each star needs (or a run's lives and score) and the kicks left. The canvas
 * HUD draws it over the stands; on a phone it sits in the control bar instead (ui/MatchStrip.ts).
 */

export interface TargetSeg {
  stars: 1 | 2 | 3;
  label: string;
  won: boolean;
  /** The first star not yet won: the one to play for, drawn lit. */
  next: boolean;
}

export interface RunPill {
  balls: number;
  left: number;
  label: string;
}

export interface MatchRow {
  targets: TargetSeg[] | null;
  run: RunPill | null;
  kicks: { total: number; left: number } | null;
}

export function targetSegs(g: Game): TargetSeg[] {
  const [two, three] = g.level.def.stars;
  const { stars: earned, mask } = g.record;
  // A chance with a task shows its three goals, each lit once won; other levels light the stars counted so far.
  const task = g.level.def.task;
  const word = (label: string): string => tr(cardWord(g.level.def, label));
  const labels = [word('GOAL'), formatScore(two), task ? word(BONUS_OBJECTIVES[task].label) : formatScore(three)];
  const won = (n: number): boolean => (task ? (mask & (1 << (n - 1))) !== 0 : earned >= n);
  const next = [1, 2, 3].find((n) => !won(n)) ?? 3;
  return ([1, 2, 3] as const).map((n) => ({ stars: n, label: labels[n - 1], won: won(n), next: n === next && !won(n) }));
}

/** GOAL RUSH and MATCHDAY: the lives or tries and the score, or null in any other match. */
export function runPill(g: Game): RunPill | null {
  if (g.rush) return g.rush.over ? null : { balls: RUSH.lives, left: g.rush.lives, label: tr('GOALS {n}', { n: g.rush.goals }) };
  const m = g.matchday;
  if (!m || m.over) return null;
  const club = tr(CLUBS[matchdayFor(m.day).club].name);
  return { balls: MATCHDAY.tries, left: m.tries, label: `${tr('BOLA FC')} ${m.goals} : ${awayGoals(m)} ${club}` };
}

/** The row of a solo match as it stands, or null when it has nothing to say. */
export function matchRow(g: Game): MatchRow | null {
  if (g.state === 'menu' || g.shotRule !== 'free' || g.duel.active) return null;
  const run = runPill(g);
  // A lesson teaches without the targets: the stars are for later.
  const targets = !run && g.level.index >= 0 && !g.guideDef() ? targetSegs(g) : null;
  const { touches, touchesLeft } = g.chance;
  const kicks = touches > 1 && g.state !== 'goal' && g.state !== 'replay' ? { total: touches, left: touchesLeft } : null;
  return run || targets || kicks ? { targets, run, kicks } : null;
}
