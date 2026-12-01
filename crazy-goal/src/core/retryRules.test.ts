import { describe, expect, it } from 'vitest';
import { endCardUp, retryAction } from './retryRules';

describe('retryAction: what R, a tap after a miss and pause RESTART do', () => {
  it('does nothing on the title card', () => {
    expect(retryAction('menu', 'campaign', true)).toBe('ignore');
    expect(retryAction('menu', 'matchday', true)).toBe('ignore');
  });

  it('always starts the chance again in the career', () => {
    for (const state of ['ready', 'aiming', 'flight', 'received', 'goal', 'missed'] as const) {
      expect(retryAction(state, 'campaign', false)).toBe('reset');
    }
  });

  it('moves a run or a match on after a miss, since that try is already spent', () => {
    expect(retryAction('missed', 'rush', false)).toBe('advance');
    expect(retryAction('missed', 'matchday', false)).toBe('advance');
  });

  it('never replays a chance from its goal card: that would count the same goal again', () => {
    expect(retryAction('goal', 'rush', false)).toBe('ignore');
    expect(retryAction('goal', 'matchday', false)).toBe('ignore');
  });

  it('counts a kick already struck as a try lost, instead of replaying it for free', () => {
    expect(retryAction('flight', 'matchday', false)).toBe('forfeit');
    expect(retryAction('received', 'matchday', false)).toBe('forfeit');
    expect(retryAction('flight', 'rush', false)).toBe('forfeit');
  });

  it('starts a fresh chance again at no cost, but a chance already begun costs its try', () => {
    expect(retryAction('ready', 'matchday', true)).toBe('reset');
    expect(retryAction('aiming', 'matchday', true)).toBe('reset');
    expect(retryAction('ready', 'matchday', false)).toBe('forfeit');
    expect(retryAction('aiming', 'rush', false)).toBe('forfeit');
  });
});

describe('endCardUp: the pause key cannot cover an end card', () => {
  it('is up for a run or a match that is over', () => {
    expect(endCardUp({ over: true }, null)).toBe(true);
    expect(endCardUp(null, { over: true })).toBe(true);
  });

  it('is not up while a run or a match goes on, or in the career', () => {
    expect(endCardUp({ over: false }, null)).toBe(false);
    expect(endCardUp(null, { over: false })).toBe(false);
    expect(endCardUp(null, null)).toBe(false);
  });
});
