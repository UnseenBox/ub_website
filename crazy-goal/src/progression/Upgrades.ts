import { BOOST_COSTS, type Boost } from '../abilities/Cards';
import type { Stage } from '../levels/LevelDefinition';

/**
 * GEAR, THE DREAM: what a player buys to play better. BOOTS make the shot faster, TRAINING bends it further, the COACH
 * lengthens the aim line. Each has five levels, and level k is sold only once the career reaches stage k, so there is
 * always a reason to play on. Levels 1 to 3 keep the effects they always had. They apply to the player's own shots in
 * the career, GOAL RUSH and MATCHDAY; the duels and the level tests use plain shots.
 */
export type UpgradeId = 'power' | 'curl' | 'aim';

export const UPGRADE_MAX = 5;

export interface UpgradeDef {
  id: UpgradeId;
  /** The gear's name: BOOTS, TRAINING or COACH. */
  name: string;
  /** The name of each level, from level 0 (the start) to level 5. */
  levels: readonly [string, string, string, string, string, string];
  /** What one level does, in a few words. */
  hint: string;
  /** Price of levels 1 to 5. */
  prices: readonly [number, number, number, number, number];
  /** The effect at level 0 to 5: a multiplier. */
  scales: readonly [number, number, number, number, number, number];
}

export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: 'power',
    name: 'BOOTS',
    levels: ['OLD TRAINERS', 'STREET STUDS', 'MOULDED BOOTS', 'PRO BOOTS', 'ELITE BOOTS', 'GOLDEN BOOTS'],
    hint: 'SHOTS FLY FASTER',
    prices: [80, 200, 400, 700, 1100],
    scales: [1, 1.04, 1.08, 1.12, 1.14, 1.16],
  },
  {
    id: 'curl',
    name: 'TRAINING',
    levels: ['NO TRAINING', 'WALL PRACTICE', 'CONE DRILLS', 'FREE-KICK SESSIONS', 'PRO CAMP', 'MASTER CLASS'],
    hint: 'BEND IT FURTHER',
    prices: [80, 200, 400, 700, 1100],
    scales: [1, 1.15, 1.3, 1.45, 1.55, 1.65],
  },
  {
    id: 'aim',
    name: 'COACH',
    levels: ['NO COACH', 'BIG BROTHER', 'STREET COACH', 'CLUB COACH', 'PRO COACH', 'NATIONAL COACH'],
    hint: 'A LONGER AIM LINE',
    prices: [60, 160, 320, 560, 900],
    scales: [1, 1.35, 1.7, 2.05, 2.15, 2.3],
  },
];

export type UpgradeLevels = Record<UpgradeId, number>;

export const noUpgrades = (): UpgradeLevels => ({ power: 0, curl: 0, aim: 0 });

const level = (n: number): number => Math.max(0, Math.min(UPGRADE_MAX, Math.floor(n)));

const scaleOf = (id: UpgradeId, n: number): number => UPGRADES.find((u) => u.id === id)!.scales[level(n)];

/** Shot speed multiplier at a level of BOOTS. */
export const powerScale = (n: number): number => scaleOf('power', n);
/** Bend strength multiplier at a level of TRAINING. */
export const curlScale = (n: number): number => scaleOf('curl', n);
/** How much further the aim line reaches at a level of COACH. */
export const aimScale = (n: number): number => scaleOf('aim', n);

/** The price of the next level, or null once it is maxed. */
export function nextPrice(id: UpgradeId, current: number): number | null {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def || current >= UPGRADE_MAX) return null;
  return def.prices[level(current)];
}

/** The stage a level is sold from: level k needs stage k. */
export const gearNeedsStage = (nextLevel: number): Stage => Math.min(5, Math.max(1, Math.floor(nextLevel))) as Stage;

/** Abilities come singly at the shop price, or in a pack of five for the price of four. */
export const PACK_SIZE = 5;
export const abilityPrice = (id: Boost, count: number): number => (count >= PACK_SIZE ? BOOST_COSTS[id] * (PACK_SIZE - 1) : BOOST_COSTS[id] * count);
