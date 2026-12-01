import { describe, expect, it } from 'vitest';
import { parseSave } from '../save/SaveManager';
import { abilityPrice, aimScale, curlScale, gearNeedsStage, nextPrice, powerScale, UPGRADE_MAX, UPGRADES } from './Upgrades';

describe('gear', () => {
  it('has five levels each, and prices each level in turn', () => {
    expect(UPGRADE_MAX).toBe(5);
    expect(UPGRADES.map((u) => u.prices)).toEqual([
      [80, 200, 400, 700, 1100],
      [80, 200, 400, 700, 1100],
      [60, 160, 320, 560, 900],
    ]);
    expect(nextPrice('power', 0)).toBe(80);
    expect(nextPrice('aim', 0)).toBe(60);
    expect(nextPrice('aim', 5)).toBeNull();
  });

  it('keeps the old effects for levels 1 to 3', () => {
    for (const n of [0, 1, 2, 3]) {
      expect(powerScale(n)).toBeCloseTo(1 + 0.04 * n);
      expect(curlScale(n)).toBeCloseTo(1 + 0.15 * n);
      expect(aimScale(n)).toBeCloseTo(1 + 0.35 * n);
    }
  });

  it('adds two levels on top', () => {
    expect([powerScale(4), powerScale(5), curlScale(4), curlScale(5), aimScale(3), aimScale(4), aimScale(5)]).toEqual([1.14, 1.16, 1.55, 1.65, 2.05, 2.15, 2.3]);
  });

  it('names every level and sells level k from stage k', () => {
    expect(UPGRADES[0].levels).toEqual(['OLD TRAINERS', 'STREET STUDS', 'MOULDED BOOTS', 'PRO BOOTS', 'ELITE BOOTS', 'GOLDEN BOOTS']);
    expect([1, 2, 3, 4, 5].map(gearNeedsStage)).toEqual([1, 2, 3, 4, 5]);
  });

  it('sells abilities singly at the shop price, and five for the price of four', () => {
    expect(abilityPrice('fire', 1)).toBe(15);
    expect(abilityPrice('magnet', 5)).toBe(80);
  });

  it('are saved, capped at the top level, and a broken save reads as no gear', () => {
    expect(parseSave(null).upgrades).toEqual({ power: 0, curl: 0, aim: 0 });
    const raw = JSON.stringify({ version: 4, upgrades: { power: 5, curl: 9, aim: 'x' } });
    expect(parseSave(raw).upgrades).toEqual({ power: 5, curl: UPGRADE_MAX, aim: 0 });
  });
});
