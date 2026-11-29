import { describe, expect, it } from 'vitest';
import { pass, shot } from './shot.fixture';
import type { ShotResult } from './ShotAnalyzer';
import { recognizeStyles } from './StyleRecognizer';

const points = (r: ShotResult, label: string): number | undefined => recognizeStyles(r).find((l) => l.label === label)?.points;
const NEW = ['PASS ×1', 'LONG BALL', 'THROUGH BALL', 'ONE-TWO', 'TIKI-TAKA', 'OFF THE DEFENDER', 'LOB THE KEEPER', 'BANK PASS'];

describe('passing labels', () => {
  it('a goal without passes or defenders earns none of them', () => {
    for (const label of NEW) expect(points(shot(), label), label).toBeUndefined();
  });

  it('each pass is worth 150', () => {
    expect(points(shot({ passes: [pass(0, 1)] }), 'PASS ×1')).toBe(150);
    expect(points(shot({ passes: [pass(0, 1), pass(1, 2)] }), 'PASS ×2')).toBe(300);
  });

  it('a long ball is a lofted pass of 480 units or more', () => {
    expect(points(shot({ passes: [pass(0, 1, { air: true, distance: 480 })] }), 'LONG BALL')).toBe(400);
    expect(points(shot({ passes: [pass(0, 1, { air: true, distance: 479 })] }), 'LONG BALL')).toBeUndefined();
    expect(points(shot({ passes: [pass(0, 1, { air: false, distance: 900 })] }), 'LONG BALL')).toBeUndefined();
  });

  it('a through ball finds a runner', () => {
    expect(points(shot({ passes: [pass(0, 1, { runner: true })] }), 'THROUGH BALL')).toBe(500);
  });

  it('a one-two comes straight back', () => {
    expect(points(shot({ passes: [pass(0, 1), pass(1, 0)] }), 'ONE-TWO')).toBe(600);
    expect(points(shot({ passes: [pass(0, 1), pass(1, 2), pass(2, 0)] }), 'ONE-TWO')).toBeUndefined();
  });

  it('three passes are tiki-taka', () => {
    expect(points(shot({ passes: [pass(0, 1), pass(1, 2), pass(2, 3)] }), 'TIKI-TAKA')).toBe(800);
    expect(points(shot({ passes: [pass(0, 1), pass(1, 2)] }), 'TIKI-TAKA')).toBeUndefined();
  });

  it('a pass off a board is a bank pass', () => {
    expect(points(shot({ passes: [pass(0, 1, { bounces: 1 })] }), 'BANK PASS')).toBe(300);
  });

  it('going in off a defender, or over the keeper, is named', () => {
    expect(points(shot({ bounces: 1, touched: { rival: 1 } }), 'OFF THE DEFENDER')).toBe(600);
    expect(points(shot({ keeper: true, mimi: false, overKeeper: true }), 'LOB THE KEEPER')).toBe(700);
  });
});

describe('the keeper is a man or Mimi', () => {
  it('past a human keeper is not past Mimi', () => {
    const r = shot({ keeper: true, mimi: false });
    expect(points(r, 'PAST THE KEEPER')).toBe(400);
    expect(points(r, 'PAST MIMI')).toBeUndefined();
  });

  it('off a human keeper is not off the cat', () => {
    const r = shot({ keeper: true, mimi: false, did: new Set(['save']) });
    expect(points(r, 'OFF THE KEEPER')).toBe(900);
    expect(points(r, 'OFF THE CAT')).toBeUndefined();
  });

  it('Mimi keeps her labels', () => {
    expect(points(shot({ keeper: true }), 'PAST MIMI')).toBe(400);
    expect(points(shot({ keeper: true, did: new Set(['save']) }), 'OFF THE CAT')).toBe(900);
  });
});
