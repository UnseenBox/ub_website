import { describe, expect, it } from 'vitest';
import { shot } from '../scoring/shot.fixture';
import { classifyMiss, MISS_LABEL } from './GoalDetector';

describe('naming a save', () => {
  it('Mimi says no, a man makes a great save', () => {
    const saved = { goal: false, keeper: true, did: new Set(['save'] as const) };
    expect(classifyMiss(shot(saved))).toBe('saved');
    expect(classifyMiss(shot({ ...saved, mimi: false }))).toBe('stopped');
    expect(MISS_LABEL.saved).toBe('MIMI SAYS NO');
    expect(MISS_LABEL.stopped).toBe('GREAT SAVE!');
  });
});
