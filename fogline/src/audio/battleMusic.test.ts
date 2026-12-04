import { describe, expect, it } from 'vitest';
import { battleSequence, battleStarts, nextIndex } from './battleMusic';
import { defaultProfile as newProfile } from '../systems/Profile';

describe('battle music', () => {
  it('a battle plays bgm 1 then bgm 2, and the battle after starts on bgm 2', () => {
    expect(battleSequence(0)).toEqual(['bgm_1', 'bgm_2']);
    expect(battleSequence(1)).toEqual(['bgm_2', 'bgm_1']);
    expect(battleSequence(2)).toEqual(['bgm_1', 'bgm_2']);
  });

  it('the sequence loops: after the last track comes the first again', () => {
    const seq = battleSequence(0);
    const played = [0, 1, 2, 3, 4].map((i) => seq[i % seq.length]);
    expect(played).toEqual(['bgm_1', 'bgm_2', 'bgm_1', 'bgm_2', 'bgm_1']);
    expect([0, 1, 2].map((i) => nextIndex(i, seq.length))).toEqual([1, 0, 1]);
  });

  it('counts every battle started across all missions', () => {
    const p = newProfile();
    p.meta.play = {
      a1m1: { starts: 2, wins: 2, fails: 0, seconds: 0, streak: 0 },
      a1m2: { starts: 1, wins: 0, fails: 1, seconds: 0, streak: 0 },
    };
    expect(battleStarts(p)).toBe(3);
    expect(battleSequence(battleStarts(p))[0]).toBe('bgm_2');
  });

  it('a new save starts its first battle on bgm 1', () => {
    expect(battleSequence(battleStarts(newProfile()))[0]).toBe('bgm_1');
  });
});
