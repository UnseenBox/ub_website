import { describe, expect, it } from 'vitest';
import { roadFill } from './road';

const stops = (...states: string[]) => states.map((state) => ({ state: state as 'done' | 'current' | 'next' | 'locked' }));

describe('the line of the career road', () => {
  it('is full behind the stages already won, and fills with the chances done in the current one', () => {
    // One value per stretch of line, from stop 1 to stop 5.
    expect(roadFill(stops('done', 'done', 'current', 'locked', 'locked'), { done: 4, total: 10 })).toEqual([100, 100, 40, 0]);
  });

  it('starts empty for a new player', () => {
    expect(roadFill(stops('current', 'locked', 'locked', 'locked', 'locked'), { done: 0, total: 12 })).toEqual([0, 0, 0, 0]);
  });

  it('is full all the way for a champion, and never goes past the end of a stretch', () => {
    expect(roadFill(stops('done', 'done', 'done', 'done', 'done'), { done: 10, total: 10 })).toEqual([100, 100, 100, 100]);
    expect(roadFill(stops('current', 'locked'), { done: 99, total: 10 })).toEqual([100]);
    expect(roadFill(stops('current', 'locked'), { done: 1, total: 0 })).toEqual([0]);
  });
});
