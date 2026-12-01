import type { RoadState } from '../../progression/Career';

/**
 * How full each stretch of the career road's line is, in percent: one value per stretch between two stops. A stretch
 * leaving a stage already won is full; the one leaving the current stage fills with the chances done in it.
 */
export function roadFill(road: readonly { state: RoadState }[], progress: { done: number; total: number }): number[] {
  const part = progress.total > 0 ? Math.round(Math.min(1, progress.done / progress.total) * 100) : 0;
  return road.slice(0, -1).map((stop) => (stop.state === 'done' ? 100 : stop.state === 'current' ? part : 0));
}
