import type { PassFact } from '../core/Chance';
import type { ShotResult } from './ShotAnalyzer';

/** A plain scoring shot: a straight ground shot, no bounces, no passes, no tricks. Override what the test needs. */
export const shot = (p: Partial<ShotResult> = {}): ShotResult => ({
  goal: true,
  bounces: 0,
  touched: {},
  did: new Set(),
  keeper: false,
  distance: 500,
  time: 1,
  power: 0.7,
  entrySpeed: 300,
  entryOffset: 0.5,
  boomerang: false,
  minGoalDist: 0,
  maxHeight: 0,
  turned: 0,
  passes: [],
  matesTotal: 0,
  firstKick: true,
  overKeeper: false,
  rivalTouches: 0,
  mimi: true,
  spotted: false,
  ...p,
});

/** One pass from mate `from` to mate `to`; a short ground pass unless told otherwise. */
export const pass = (from: number, to: number, o: Partial<Omit<PassFact, 'from' | 'to'>> = {}): PassFact => ({
  from,
  to,
  air: false,
  distance: 200,
  bounces: 0,
  runner: false,
  ...o,
});
